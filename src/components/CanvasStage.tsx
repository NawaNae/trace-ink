import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  doesLassoHitStroke,
  doesSegmentHitStroke,
  extractPointerPoints,
  replayStrokes,
  StrokeDrawer,
} from '../engine/inkEngine';
import { renderPaperComposite } from '../engine/paperRenderer';
import type {
  BrushSettings,
  EraserMode,
  PaperSettings,
  StrokePoint,
  StrokeRecord,
  StylusButtonAction,
  TraceSettings,
  WheelBehavior,
} from '../types';

export interface ViewportState {
  zoom: number;
  panX: number;
  panY: number;
}

interface CanvasStageProps {
  brush: BrushSettings;
  paper: PaperSettings;
  trace: TraceSettings;
  displayText: string;
  pageIndex: number;
  totalPages: number;
  strokes: StrokeRecord[];
  viewport: ViewportState;
  viewportUnlocked: boolean;
  allowStylusWriteInPanMode: boolean;
  stylusButtonAction: StylusButtonAction;
  wheelBehavior: WheelBehavior;
  bgRevision?: number;
  onViewportChange: (next: ViewportState) => void;
  onPageStep: (delta: -1 | 1) => void;
  onCommitStroke: (stroke: StrokeRecord) => void;
  onDeleteStrokes: (ids: string[]) => void;
  onUndo: () => void;
  onSizeChange?: (size: { width: number; height: number }) => void;
}

type ActiveToolKind =
  | 'draw'
  | 'strokeEraser'
  | 'lassoEraser'
  | 'pan';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  brush,
  paper,
  trace,
  displayText,
  pageIndex,
  totalPages,
  strokes,
  viewport,
  viewportUnlocked,
  allowStylusWriteInPanMode,
  stylusButtonAction,
  wheelBehavior,
  bgRevision = 0,
  onViewportChange,
  onPageStep,
  onCommitStroke,
  onDeleteStrokes,
  onUndo,
  onSizeChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [stylusBadge, setStylusBadge] = useState<{
    active: boolean;
    pressure: number;
    tilt: number;
    modeLabel?: string;
  } | null>(null);

  // Mutable refs for 120Hz+ zero-React-overhead drawing & gestures
  const activePointerId = useRef<number | null>(null);
  const activeTool = useRef<ActiveToolKind>('draw');
  const activeDrawer = useRef<StrokeDrawer | null>(null);
  const activePoints = useRef<StrokePoint[]>([]);
  const activeBrush = useRef<BrushSettings>(brush);
  const lastStrokeCountRef = useRef<number>(0);
  const lastStrokeIdsKeyRef = useRef<string>('');

  // Stroke-eraser & Lasso refs
  const pendingDeleteIds = useRef<Set<string>>(new Set());
  const lastEraserPos = useRef<{ x: number; y: number } | null>(null);
  const lassoPoints = useRef<Array<{ x: number; y: number }>>([]);

  // Pan & 2-finger pinch refs
  const activePointersMap = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    midX: number;
    midY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const lastWheelPageTime = useRef<number>(0);

  // Keep fresh viewport ref for event handlers
  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  // Observe container resize + tablet/mobile initial layout settle & orientation changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w <= 0 || h <= 0) return;
      setSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
      onSizeChange?.({ width: w, height: h });
    };

    update();
    // Re-measure after first paint frames (fixes iPad/Android tablet initial 0x0 or dvh settle)
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      update();
      raf2 = requestAnimationFrame(update);
    });
    const timer = window.setTimeout(update, 180);

    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [onSizeChange]);

  // Render Background Layer (Paper + Grid + Trace for current page)
  const redrawBackground = useCallback(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    renderPaperComposite(ctx, size.width, size.height, paper, trace, displayText, {
      pageIndex,
    });
    ctx.restore();
  }, [size.width, size.height, paper, trace, displayText, pageIndex]);

  useEffect(() => {
    void bgRevision;
    redrawBackground();
  }, [redrawBackground, bgRevision]);

  // Re-render trace text once web fonts finish loading
  useEffect(() => {
    if (document.fonts && document.fonts.ready) {
      let cancelled = false;
      document.fonts.ready.then(() => {
        if (!cancelled) redrawBackground();
      });
      const onLoadingDone = () => {
        if (!cancelled) redrawBackground();
      };
      document.fonts.addEventListener?.('loadingdone', onLoadingDone);
      return () => {
        cancelled = true;
        document.fonts.removeEventListener?.('loadingdone', onLoadingDone);
      };
    }
  }, [redrawBackground]);

  // Sync overlay canvas dimensions
  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    overlay.width = Math.round(size.width * dpr);
    overlay.height = Math.round(size.height * dpr);
  }, [size.width, size.height]);

  const clearOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  // Setup & Replay Ink Layer (optionally hiding pending-deleted strokes)
  const redrawInkLayer = useCallback(
    (excludeIds?: Set<string>) => {
      const canvas = inkCanvasRef.current;
      if (!canvas || size.width === 0 || size.height === 0) return;
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const targetW = Math.round(size.width * dpr);
      const targetH = Math.round(size.height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const list =
        excludeIds && excludeIds.size > 0
          ? strokes.filter((s) => !excludeIds.has(s.id))
          : strokes;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      replayStrokes(ctx, list, size.width, size.height);
      ctx.restore();

      if (!excludeIds || excludeIds.size === 0) {
        lastStrokeCountRef.current = strokes.length;
        lastStrokeIdsKeyRef.current =
          strokes.length > 0
            ? `${strokes[0].id}:${strokes[strokes.length - 1].id}:${strokes.length}`
            : '';
      }
    },
    [size.width, size.height, strokes]
  );

  // Replay if size changed or strokes array changed (undo/redo/delete/page switch)
  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const resized =
      canvas.width !== Math.round(size.width * dpr) ||
      canvas.height !== Math.round(size.height * dpr);
    const idsKey =
      strokes.length > 0
        ? `${strokes[0].id}:${strokes[strokes.length - 1].id}:${strokes.length}`
        : '';

    if (
      resized ||
      strokes.length !== lastStrokeCountRef.current ||
      idsKey !== lastStrokeIdsKeyRef.current
    ) {
      redrawInkLayer();
    }
  }, [size.width, size.height, strokes, redrawInkLayer]);

  // Repaint canvases when returning from background / bfcache on tablets (iPadOS / Android)
  useEffect(() => {
    const repaintAll = () => {
      if (document.visibilityState === 'hidden') return;
      requestAnimationFrame(() => {
        redrawBackground();
        redrawInkLayer();
      });
    };
    window.addEventListener('pageshow', repaintAll);
    document.addEventListener('visibilitychange', repaintAll);
    return () => {
      window.removeEventListener('pageshow', repaintAll);
      document.removeEventListener('visibilitychange', repaintAll);
    };
  }, [redrawBackground, redrawInkLayer]);

  // Draw lasso overlay
  const drawLassoOverlay = useCallback((pts: Array<{ x: number; y: number }>) => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    if (pts.length < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
    ctx.fill();
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
    ctx.stroke();
    ctx.restore();
  }, [size.width, size.height]);

  // Draw stroke-eraser cursor circle
  const drawEraserRing = useCallback((x: number, y: number, radius: number) => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
    ctx.stroke();
    ctx.restore();
  }, [size.width, size.height]);

  // Clamp pan within reasonable bounds around the sheet
  const clampPan = useCallback(
    (panX: number, panY: number, zoom: number) => {
      const maxX = Math.max(80, size.width * zoom * 0.65);
      const maxY = Math.max(80, size.height * zoom * 0.65);
      return {
        panX: clamp(panX, -maxX, maxX),
        panY: clamp(panY, -maxY, maxY),
      };
    },
    [size.width, size.height]
  );

  // Wheel handler: Ctrl+wheel zooms; normal wheel scrolls along writing direction or flips pages
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const vp = viewportRef.current;

      // Pinch-zoom on trackpad or Ctrl+Wheel always zooms
      if (e.ctrlKey || e.metaKey || wheelBehavior === 'zoom') {
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextZoom = clamp(vp.zoom * factor, 0.6, 3.5);
        const clamped = clampPan(vp.panX, vp.panY, nextZoom);
        onViewportChange({ zoom: nextZoom, ...clamped });
        return;
      }

      const now = performance.now();
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      const primaryDelta = absY >= absX ? e.deltaY : e.deltaX;

      if (wheelBehavior === 'page') {
        if (Math.abs(primaryDelta) > 12 && now - lastWheelPageTime.current > 260) {
          lastWheelPageTime.current = now;
          onPageStep(primaryDelta > 0 ? 1 : -1);
        }
        return;
      }

      // wheelBehavior === 'scroll' (default): scroll along current writing direction, or flip page at 100% zoom
      if (vp.zoom <= 1.02 && Math.abs(vp.panX) < 4 && Math.abs(vp.panY) < 4 && totalPages > 1) {
        if (Math.abs(primaryDelta) > 14 && now - lastWheelPageTime.current > 260) {
          lastWheelPageTime.current = now;
          onPageStep(primaryDelta > 0 ? 1 : -1);
        }
        return;
      }

      let nextPanX = vp.panX;
      let nextPanY = vp.panY;

      if (absX > 0 && absY > 0) {
        // 2D trackpad / tilt-wheel: scroll both axes smoothly
        nextPanX -= clamp(e.deltaX, -120, 120) * 0.85;
        nextPanY -= clamp(e.deltaY, -120, 120) * 0.85;
      } else {
        const step = clamp(primaryDelta, -120, 120) * 0.85;
        if (paper.direction === 'vertical') {
          // Vertical right-to-left: scrolling down advances to columns on the left (shift sheet right)
          if (e.shiftKey) {
            nextPanY -= step;
          } else {
            nextPanX += step;
          }
        } else {
          // Horizontal left-to-right: scrolling down advances to lower rows (shift sheet up)
          if (e.shiftKey) {
            nextPanX -= step;
          } else {
            nextPanY -= step;
          }
        }
      }

      const clamped = clampPan(nextPanX, nextPanY, vp.zoom);
      onViewportChange({ zoom: vp.zoom, ...clamped });
    },
    [wheelBehavior, paper.direction, totalPages, clampPan, onViewportChange, onPageStep]
  );

  // Interactive 2D Scrollbar drag handler (X and Y axes)
  const handleScrollbarPointerDown = (
    axis: 'x' | 'y',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);

    const startClient = axis === 'x' ? e.clientX : e.clientY;
    const startPan = axis === 'x' ? viewportRef.current.panX : viewportRef.current.panY;
    const maxPan =
      axis === 'x'
        ? Math.max(80, size.width * viewportRef.current.zoom * 0.65)
        : Math.max(80, size.height * viewportRef.current.zoom * 0.65);
    const trackLen = Math.max(80, (axis === 'x' ? size.width : size.height) - 48);

    const onMove = (ev: PointerEvent) => {
      const delta = (axis === 'x' ? ev.clientX : ev.clientY) - startClient;
      // Moving scrollbar thumb right/down shifts sheet left/up (negative pan)
      const nextPan = clamp(startPan - (delta / trackLen) * (maxPan * 2), -maxPan, maxPan);
      const vp = viewportRef.current;
      onViewportChange(
        axis === 'x' ? { ...vp, panX: nextPan } : { ...vp, panY: nextPan }
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Resolve effective tool for a PointerDown event (handles stylus barrel/tail buttons & pan lock)
  const resolveToolForPointerDown = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { tool: ActiveToolKind; effectiveBrush: BrushSettings; badgeLabel?: string } | null => {
    const isPen = e.pointerType === 'pen';
    const isMiddleClick = e.button === 1;

    // 1. Viewport unlocked -> pan/zoom gesture for touch/mouse,
    //    while allowing stylus (pen) to keep writing when allowStylusWriteInPanMode is enabled
    const stylusCanWrite = isPen && allowStylusWriteInPanMode;
    if ((viewportUnlocked && !stylusCanWrite) || isMiddleClick) {
      return { tool: 'pan', effectiveBrush: brush };
    }

    // 2. Stylus tail eraser (button 5 / buttons & 32) or side barrel button (button 2 / buttons & 2)
    const isStylusTail = isPen && (e.button === 5 || (e.buttons & 32) !== 0);
    const isStylusBarrel = isPen && (e.button === 2 || (e.buttons & 2) !== 0);

    if (isStylusTail || isStylusBarrel) {
      const action: StylusButtonAction = isStylusTail
        ? 'strokeEraser'
        : stylusButtonAction;

      if (action === 'none') return null;
      if (action === 'undo') {
        onUndo();
        return null;
      }
      if (action === 'pan') {
        return { tool: 'pan', effectiveBrush: brush, badgeLabel: '筆鍵 · 移動' };
      }
      if (action === 'strokeEraser') {
        return {
          tool: 'strokeEraser',
          effectiveBrush: { ...brush, type: 'eraser', eraserMode: 'stroke' },
          badgeLabel: '筆鍵 · 筆畫擦',
        };
      }
      if (action === 'lassoEraser') {
        return {
          tool: 'lassoEraser',
          effectiveBrush: { ...brush, type: 'eraser', eraserMode: 'lasso' },
          badgeLabel: '筆鍵 · 圈選刪',
        };
      }
      if (action === 'pixelEraser') {
        return {
          tool: 'draw',
          effectiveBrush: {
            ...brush,
            type: 'eraser',
            eraserMode: 'pixel',
            size: Math.max(18, brush.size),
          },
          badgeLabel: '筆鍵 · 區域擦',
        };
      }
    }

    // Ignore non-primary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return null;

    // Palm rejection: ignore finger touch when enabled (unless viewport is unlocked)
    if (brush.palmRejection && e.pointerType === 'touch') return null;

    // 3. Normal active brush / eraser tool
    if (brush.type === 'eraser') {
      const mode: EraserMode = brush.eraserMode || 'stroke';
      if (mode === 'stroke') {
        return { tool: 'strokeEraser', effectiveBrush: brush };
      }
      if (mode === 'lasso') {
        return { tool: 'lassoEraser', effectiveBrush: brush };
      }
      return { tool: 'draw', effectiveBrush: brush };
    }

    return { tool: 'draw', effectiveBrush: brush };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;

    // Track multi-touch pointers when viewport is unlocked for 2-finger pinch-zoom
    if (viewportUnlocked && e.pointerType === 'touch') {
      activePointersMap.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();

      if (activePointersMap.current.size === 2) {
        const pts = Array.from(activePointersMap.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        pinchStartRef.current = {
          dist: Math.max(10, dist),
          zoom: viewportRef.current.zoom,
          midX,
          midY,
          panX: viewportRef.current.panX,
          panY: viewportRef.current.panY,
        };
        panStartRef.current = null;
        return;
      }
    }

    const resolved = resolveToolForPointerDown(e);
    if (!resolved) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);

    activePointerId.current = e.pointerId;
    activeTool.current = resolved.tool;
    activeBrush.current = { ...resolved.effectiveBrush };

    if (resolved.tool === 'pan') {
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: viewportRef.current.panX,
        panY: viewportRef.current.panY,
      };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const pts = extractPointerPoints(e.nativeEvent, rect, viewportRef.current.zoom);
    if (pts.length === 0) return;

    const firstPt = pts[0];

    if (resolved.tool === 'strokeEraser') {
      pendingDeleteIds.current = new Set();
      lastEraserPos.current = { x: firstPt.x, y: firstPt.y };
      const eraserRadius = Math.max(10, activeBrush.current.size * 0.55);
      drawEraserRing(firstPt.x, firstPt.y, eraserRadius);

      let hitNew = false;
      for (const s of strokes) {
        if (
          !pendingDeleteIds.current.has(s.id) &&
          doesSegmentHitStroke(firstPt.x, firstPt.y, firstPt.x, firstPt.y, s, eraserRadius)
        ) {
          pendingDeleteIds.current.add(s.id);
          hitNew = true;
        }
      }
      if (hitNew) redrawInkLayer(pendingDeleteIds.current);
      if (e.pointerType === 'pen') {
        setStylusBadge({
          active: true,
          pressure: firstPt.pressure,
          tilt: Math.round(Math.hypot(firstPt.tiltX, firstPt.tiltY)),
          modeLabel: resolved.badgeLabel || '筆畫擦',
        });
      }
      return;
    }

    if (resolved.tool === 'lassoEraser') {
      lassoPoints.current = [{ x: firstPt.x, y: firstPt.y }];
      drawLassoOverlay(lassoPoints.current);
      if (e.pointerType === 'pen') {
        setStylusBadge({
          active: true,
          pressure: firstPt.pressure,
          tilt: Math.round(Math.hypot(firstPt.tiltX, firstPt.tiltY)),
          modeLabel: resolved.badgeLabel || '圈選刪',
        });
      }
      return;
    }

    // Normal ink / pixel-eraser stroke
    activePoints.current = [...pts];
    const seed = 1337 + strokes.length * 97;
    const drawer = new StrokeDrawer(activeBrush.current, seed);
    activeDrawer.current = drawer;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawer.begin(ctx, pts[0]);
    for (let i = 1; i < pts.length; i++) {
      drawer.move(ctx, pts[i]);
    }
    ctx.restore();

    if (e.pointerType === 'pen') {
      const last = pts[pts.length - 1];
      setStylusBadge({
        active: true,
        pressure: last.pressure,
        tilt: Math.round(Math.hypot(last.tiltX, last.tiltY)),
        modeLabel: resolved.badgeLabel,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;

    // 2-finger pinch zoom when unlocked
    if (viewportUnlocked && activePointersMap.current.has(e.pointerId)) {
      activePointersMap.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersMap.current.size === 2 && pinchStartRef.current) {
        e.preventDefault();
        const pts = Array.from(activePointersMap.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const start = pinchStartRef.current;
        const nextZoom = clamp(start.zoom * (dist / start.dist), 0.6, 3.5);
        const dx = midX - start.midX;
        const dy = midY - start.midY;
        const clamped = clampPan(start.panX + dx, start.panY + dy, nextZoom);
        onViewportChange({ zoom: nextZoom, ...clamped });
        return;
      }
    }

    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();

    if (activeTool.current === 'pan' && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      const clamped = clampPan(
        panStartRef.current.panX + dx,
        panStartRef.current.panY + dy,
        viewportRef.current.zoom
      );
      onViewportChange({ zoom: viewportRef.current.zoom, ...clamped });
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const pts = extractPointerPoints(e.nativeEvent, rect, viewportRef.current.zoom);
    if (pts.length === 0) return;
    const last = pts[pts.length - 1];

    if (activeTool.current === 'strokeEraser') {
      const prev = lastEraserPos.current ?? { x: last.x, y: last.y };
      const eraserRadius = Math.max(10, activeBrush.current.size * 0.55);
      drawEraserRing(last.x, last.y, eraserRadius);

      let hitNew = false;
      for (const s of strokes) {
        if (
          !pendingDeleteIds.current.has(s.id) &&
          doesSegmentHitStroke(prev.x, prev.y, last.x, last.y, s, eraserRadius)
        ) {
          pendingDeleteIds.current.add(s.id);
          hitNew = true;
        }
      }
      lastEraserPos.current = { x: last.x, y: last.y };
      if (hitNew) redrawInkLayer(pendingDeleteIds.current);
      return;
    }

    if (activeTool.current === 'lassoEraser') {
      const arr = lassoPoints.current;
      const prev = arr[arr.length - 1];
      if (!prev || Math.hypot(last.x - prev.x, last.y - prev.y) >= 3) {
        arr.push({ x: last.x, y: last.y });
        drawLassoOverlay(arr);
      }
      return;
    }

    if (!activeDrawer.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < pts.length; i++) {
      activeDrawer.current.move(ctx, pts[i]);
      activePoints.current.push(pts[i]);
    }
    ctx.restore();

    if (e.pointerType === 'pen') {
      setStylusBadge((prev) => ({
        active: true,
        pressure: last.pressure,
        tilt: Math.round(Math.hypot(last.tiltX, last.tiltY)),
        modeLabel: prev?.modeLabel,
      }));
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    if (activePointersMap.current.has(e.pointerId)) {
      activePointersMap.current.delete(e.pointerId);
      if (activePointersMap.current.size < 2) {
        pinchStartRef.current = null;
      }
    }

    if (activePointerId.current !== e.pointerId) return;

    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const tool = activeTool.current;
    activePointerId.current = null;
    panStartRef.current = null;

    if (tool === 'strokeEraser') {
      clearOverlay();
      lastEraserPos.current = null;
      const deleted = Array.from(pendingDeleteIds.current);
      pendingDeleteIds.current = new Set();
      if (deleted.length > 0) {
        onDeleteStrokes(deleted);
      }
    } else if (tool === 'lassoEraser') {
      clearOverlay();
      const poly = lassoPoints.current;
      lassoPoints.current = [];
      if (poly.length >= 3) {
        const hitIds = strokes
          .filter((s) => doesLassoHitStroke(poly, s))
          .map((s) => s.id);
        if (hitIds.length > 0) {
          onDeleteStrokes(hitIds);
        }
      }
    } else if (tool === 'draw') {
      const committedPoints = activePoints.current;
      const committedBrush = activeBrush.current;
      activeDrawer.current = null;
      activePoints.current = [];

      if (committedPoints.length > 0) {
        const nextId = crypto.randomUUID();
        lastStrokeCountRef.current = strokes.length + 1;
        lastStrokeIdsKeyRef.current =
          strokes.length > 0
            ? `${strokes[0].id}:${nextId}:${strokes.length + 1}`
            : `${nextId}:${nextId}:1`;
        onCommitStroke({
          id: nextId,
          points: committedPoints,
          brush: committedBrush,
        });
      }
    }

    if (stylusBadge?.active) {
      setStylusBadge((prev) => (prev ? { ...prev, active: false } : null));
    }
  };

  const cursorClass = viewportUnlocked
    ? 'cursor-grab active:cursor-grabbing'
    : brush.type === 'eraser'
      ? 'cursor-cell'
      : 'cursor-crosshair';

  const showScrollbars =
    size.width > 0 &&
    size.height > 0 &&
    (viewport.zoom > 1.01 ||
      Math.abs(viewport.panX) > 2 ||
      Math.abs(viewport.panY) > 2);

  const maxPanX = Math.max(80, size.width * viewport.zoom * 0.65);
  const maxPanY = Math.max(80, size.height * viewport.zoom * 0.65);
  const thumbRatio = clamp(1 / Math.max(1, viewport.zoom), 0.18, 0.72);
  // PanX > 0 means sheet shifted right (viewing left side), so scroll ratio goes 0..1
  const normX = clamp(0.5 - viewport.panX / (maxPanX * 2), 0, 1);
  const normY = clamp(0.5 - viewport.panY / (maxPanY * 2), 0, 1);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="relative flex-1 w-full h-full overflow-hidden select-none shadow-inner"
    >
      {/* Transformed sheet wrapper for smooth Pan & Zoom */}
      <div
        className="absolute inset-0 w-full h-full origin-center will-change-transform"
        style={{
          transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
        }}
      >
        <canvas
          ref={bgCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={inkCanvasRef}
          className={`ink-canvas absolute inset-0 w-full h-full ${cursorClass}`}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      {/* Desktop / Zoomed 2D Scrollbars (Horizontal + Vertical) */}
      {showScrollbars && (
        <>
          {/* Horizontal Scrollbar (Bottom) */}
          <div
            className="absolute bottom-1.5 left-3 right-6 h-2.5 rounded-full bg-stone-900/15 backdrop-blur-xs z-10 flex items-center"
            title="左右捲動條（可拖曳）"
          >
            <div
              onPointerDown={(e) => handleScrollbarPointerDown('x', e)}
              className="absolute h-2 rounded-full bg-stone-700/55 hover:bg-amber-600/80 active:bg-amber-600 cursor-ew-resize transition-colors"
              style={{
                width: `${thumbRatio * 100}%`,
                left: `${normX * (1 - thumbRatio) * 100}%`,
              }}
            />
          </div>

          {/* Vertical Scrollbar (Right) */}
          <div
            className="absolute top-3 bottom-6 right-1.5 w-2.5 rounded-full bg-stone-900/15 backdrop-blur-xs z-10 flex justify-center"
            title="上下捲動條（可拖曳）"
          >
            <div
              onPointerDown={(e) => handleScrollbarPointerDown('y', e)}
              className="absolute w-2 rounded-full bg-stone-700/55 hover:bg-amber-600/80 active:bg-amber-600 cursor-ns-resize transition-colors"
              style={{
                height: `${thumbRatio * 100}%`,
                top: `${normY * (1 - thumbRatio) * 100}%`,
              }}
            />
          </div>
        </>
      )}

      {/* Live stylus telemetry indicator */}
      {stylusBadge && (
        <div
          className={`pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-mono backdrop-blur-md border transition-opacity duration-300 ${
            stylusBadge.active
              ? 'opacity-95 bg-stone-900/80 text-amber-100 border-amber-400/35'
              : 'opacity-45 bg-stone-900/45 text-stone-200 border-white/10'
          }`}
        >
          {stylusBadge.modeLabel ? `${stylusBadge.modeLabel} · ` : 'Stylus · '}
          壓感 {Math.round(stylusBadge.pressure * 100)}% · 傾角 {stylusBadge.tilt}°
        </div>
      )}
    </div>
  );
};
