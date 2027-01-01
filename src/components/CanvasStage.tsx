import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import {
  applyPigmentFinishPass,
  cacheStrokeBitmapFromCanvas,
  doesLassoHitStroke,
  doesSegmentHitStroke,
  extractPointerPoints,
  extractSphericalTilt,
  getStrokeAABB,
  getStrokeCompositeAlpha,
  hashStrokeId,
  replayStrokes,
  StrokeDrawer,
} from '../engine/inkEngine';
import { renderCardComposite } from '../engine/cardRenderer';
import {
  computeScrollTraceExtent,
  getPaperGrainField,
  renderCoupletComposite,
  renderPaperComposite,
} from '../engine/paperRenderer';
import { TraceBlocksOverlay } from './TraceBlocksOverlay';
import type { RectBox } from '../utils/gridFit';
import type {
  BrushSettings,
  CardSettings,
  CoupletSettings,
  EraserMode,
  PaperSettings,
  StrokePoint,
  StrokeRecord,
  StylusButtonAction,
  TraceSettings,
  WheelBehavior,
  WorkspaceMode,
} from '../types';

export interface ViewportState {
  zoom: number;
  panX: number;
  panY: number;
}

interface CanvasStageProps {
  workspaceMode?: WorkspaceMode;
  couplet?: CoupletSettings;
  card?: CardSettings;
  brush: BrushSettings;
  paper: PaperSettings;
  trace: TraceSettings;
  displayText: string;
  pageIndex: number;
  totalPages: number;
  scrollPos: { x: number; y: number };
  strokes: StrokeRecord[];
  viewport: ViewportState;
  viewportUnlocked: boolean;
  allowStylusWriteInPanMode: boolean;
  stylusButtonAction: StylusButtonAction;
  wheelBehavior: WheelBehavior;
  bgRevision?: number;
  traceLayoutMode?: boolean;
  selectedTraceBlockId?: string | null;
  gridFitFrameRect?: RectBox;
  onViewportChange: (next: ViewportState) => void;
  onScrollPosChange: (next: { x: number; y: number }) => void;
  onPageStep: (delta: -1 | 1) => void;
  onCommitStroke: (stroke: StrokeRecord) => void;
  onDeleteStrokes: (ids: string[]) => void;
  onUndo: () => void;
  onSizeChange?: (size: { width: number; height: number }) => void;
  onSelectTraceBlock?: (id: string) => void;
  onMoveTraceBlock?: (id: string, x: number, y: number) => void;
}

type ActiveToolKind =
  | 'draw'
  | 'strokeEraser'
  | 'lassoEraser'
  | 'pan';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Maximum pan distance from center along one axis so the user stays within
 * the writable canvas frame (with a small 28px breathing margin when zoomed in).
 */
function computeMaxPanForAxis(span: number, zoom: number): number {
  if (span <= 0 || zoom <= 1.01) return 0;
  return Math.max(0, (span * (zoom - 1)) * 0.5) + 28;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  workspaceMode = 'practice',
  couplet,
  card,
  brush,
  paper,
  trace,
  displayText,
  pageIndex,
  totalPages,
  scrollPos,
  strokes,
  viewport,
  viewportUnlocked,
  allowStylusWriteInPanMode,
  stylusButtonAction,
  wheelBehavior,
  bgRevision = 0,
  traceLayoutMode = false,
  selectedTraceBlockId = null,
  gridFitFrameRect,
  onViewportChange,
  onScrollPosChange,
  onPageStep,
  onCommitStroke,
  onDeleteStrokes,
  onUndo,
  onSizeChange,
  onSelectTraceBlock,
  onMoveTraceBlock,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sheetWrapperRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const traceBlocksScrollLayerRef = useRef<HTMLDivElement | null>(null);
  const xThumbRef = useRef<HTMLDivElement>(null);
  const yThumbRef = useRef<HTMLDivElement>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hasStylusSeen, setHasStylusSeen] = useState(false);
  const [isCrosshairDragging, setIsCrosshairDragging] = useState(false);
  const stylusBadgeElRef = useRef<HTMLDivElement>(null);
  const lastBadgeUpdateRef = useRef<number>(0);
  const stylusBadgeActiveRef = useRef<boolean>(false);
  const stylusBadgeModeRef = useRef<string | undefined>(undefined);
  const stylusLastTelemetryRef = useRef<{ pressure: number; tilt: number }>({
    pressure: 0,
    tilt: 0,
  });

  // Mutable refs for 120Hz+ zero-React-overhead drawing & gestures
  const activePointerId = useRef<number | null>(null);
  const activeTool = useRef<ActiveToolKind>('draw');
  const activeDrawer = useRef<StrokeDrawer | null>(null);
  const activeStrokeId = useRef<string>('');
  const activePoints = useRef<StrokePoint[]>([]);
  const activeBrush = useRef<BrushSettings>(brush);
  const lastStrokeCountRef = useRef<number>(0);
  const lastStrokeIdsKeyRef = useRef<string>('');
  const lastScrollKeyRef = useRef<string>('0:0');
  const bgPaintedScrollKeyRef = useRef<string>('');
  const lastPaperMaterialRef = useRef<string>(paper.material);

  // Live direct-DOM GPU transform & rAF-coalesced scroll interaction refs
  const isInteractingRef = useRef<boolean>(false);
  const pendingRafRef = useRef<number>(0);
  const dirtyViewportRef = useRef<boolean>(false);
  const dirtyScrollRef = useRef<boolean>(false);
  const wheelCommitTimerRef = useRef<number | null>(null);

  const isCoupletMode = workspaceMode === 'couplet' && Boolean(couplet);
  const isCardMode = workspaceMode === 'card' && Boolean(card);
  const isScroll = !isCoupletMode && !isCardMode && paper.layoutMode === 'scroll';
  const scrollAxis: 'x' | 'y' = paper.direction === 'horizontal' ? 'y' : 'x';
  const growSign: 1 | -1 =
    paper.direction === 'horizontal'
      ? 1
      : (paper.verticalOrder ?? 'rtl') === 'ltr'
        ? 1
        : -1;
  const effScrollX = isScroll && scrollAxis === 'x' ? scrollPos.x : 0;
  const effScrollY = isScroll && scrollAxis === 'y' ? scrollPos.y : 0;

  const scrollPosRef = useRef({ x: effScrollX, y: effScrollY });
  const committedScrollRef = useRef({ x: effScrollX, y: effScrollY });
  useEffect(() => {
    const externalChange =
      Math.abs(effScrollX - committedScrollRef.current.x) > 0.25 ||
      Math.abs(effScrollY - committedScrollRef.current.y) > 0.25;
    committedScrollRef.current = { x: effScrollX, y: effScrollY };
    if (externalChange && !isInteractingRef.current) {
      if (wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = null;
      }
      dirtyScrollRef.current = false;
      scrollPosRef.current = { x: effScrollX, y: effScrollY };
      const traceScrollLayer = traceBlocksScrollLayerRef.current;
      if (traceScrollLayer) {
        traceScrollLayer.style.transform = `translate3d(${-effScrollX}px, ${-effScrollY}px, 0)`;
      }
    } else if (!isInteractingRef.current && !dirtyScrollRef.current) {
      scrollPosRef.current = { x: effScrollX, y: effScrollY };
      const traceScrollLayer = traceBlocksScrollLayerRef.current;
      if (traceScrollLayer) {
        traceScrollLayer.style.transform = `translate3d(${-effScrollX}px, ${-effScrollY}px, 0)`;
      }
    }
  }, [effScrollX, effScrollY]);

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
    scrollX: number;
    scrollY: number;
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

  // Keep fresh viewport ref for event handlers (synced from props when idle or externally updated)
  const viewportRef = useRef(viewport);
  const committedViewportRef = useRef(viewport);
  useEffect(() => {
    const externalChange =
      Math.abs(viewport.zoom - committedViewportRef.current.zoom) > 1e-4 ||
      Math.abs(viewport.panX - committedViewportRef.current.panX) > 0.25 ||
      Math.abs(viewport.panY - committedViewportRef.current.panY) > 0.25;
    committedViewportRef.current = viewport;
    if ((externalChange && !isInteractingRef.current) || (!isInteractingRef.current && !dirtyViewportRef.current)) {
      if (externalChange && wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = null;
      }
      dirtyViewportRef.current = false;
      viewportRef.current = viewport;
      const wrapper = sheetWrapperRef.current;
      if (wrapper) {
        wrapper.style.transform = `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`;
      }
    }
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

  // Render Background Layer (Paper + Grid + Trace for current page or scroll window)
  // Reuses existing GPU canvas texture (no width/height reallocation unless resized) and uses opaque { alpha: false } context.
  const redrawBackgroundAt = useCallback(
    (sx: number, sy: number) => {
      const canvas = bgCanvasRef.current;
      if (!canvas || size.width === 0 || size.height === 0) return;
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const targetW = Math.round(size.width * dpr);
      const targetH = Math.round(size.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (isCoupletMode && couplet) {
        renderCoupletComposite(ctx, size.width, size.height, paper, trace, couplet);
      } else if (isCardMode && card) {
        renderCardComposite(ctx, size.width, size.height, paper, trace, card);
      } else {
        renderPaperComposite(ctx, size.width, size.height, paper, trace, displayText, {
          pageIndex,
          scrollX: sx,
          scrollY: sy,
        });
      }
      ctx.restore();
      bgPaintedScrollKeyRef.current = `${sx}:${sy}`;
    },
    [
      size.width,
      size.height,
      isCoupletMode,
      couplet,
      isCardMode,
      card,
      paper,
      trace,
      displayText,
      pageIndex,
    ]
  );

  const redrawBackground = useCallback(() => {
    const sp = scrollPosRef.current;
    redrawBackgroundAt(sp.x, sp.y);
  }, [redrawBackgroundAt]);

  // Repaint background whenever non-scroll visual props or bgRevision change
  useEffect(() => {
    void bgRevision;
    const sp = scrollPosRef.current;
    redrawBackgroundAt(sp.x, sp.y);
  }, [redrawBackgroundAt, bgRevision]);

  // Repaint background when scrollPos changes externally (skip during active/unsettled live scroll or if rAF already painted this exact offset)
  useEffect(() => {
    if (isInteractingRef.current || wheelCommitTimerRef.current !== null) return;
    const key = `${effScrollX}:${effScrollY}`;
    if (bgPaintedScrollKeyRef.current !== key) {
      redrawBackgroundAt(effScrollX, effScrollY);
    }
  }, [effScrollX, effScrollY, redrawBackgroundAt]);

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

  // Sync active stroke & overlay canvas dimensions
  useEffect(() => {
    if (size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const targetW = Math.round(size.width * dpr);
    const targetH = Math.round(size.height * dpr);

    const active = activeCanvasRef.current;
    if (active && (active.width !== targetW || active.height !== targetH)) {
      active.width = targetW;
      active.height = targetH;
    }
    const overlay = overlayCanvasRef.current;
    if (overlay && (overlay.width !== targetW || overlay.height !== targetH)) {
      overlay.width = targetW;
      overlay.height = targetH;
    }
  }, [size.width, size.height]);

  // Direct DOM-ref stylus telemetry updater (throttled ~15Hz, ZERO React re-renders during pen strokes)
  const updateStylusBadgeDom = useCallback(
    (
      active: boolean,
      pressure: number,
      tiltDeg: number,
      modeLabel?: string,
      force = false
    ) => {
      if (!hasStylusSeen) {
        setHasStylusSeen(true);
      }
      const now = performance.now();
      if (!force && active === stylusBadgeActiveRef.current && now - lastBadgeUpdateRef.current < 65) {
        return;
      }
      lastBadgeUpdateRef.current = now;
      stylusBadgeActiveRef.current = active;
      stylusBadgeModeRef.current = modeLabel;
      stylusLastTelemetryRef.current = { pressure, tilt: tiltDeg };

      const el = stylusBadgeElRef.current;
      if (!el) return;
      const prefix = modeLabel ? `${modeLabel} · ` : 'Stylus · ';
      el.textContent = `${prefix}壓感 ${Math.round(clamp(pressure, 0, 1) * 100)}% · 傾角 ${Math.round(tiltDeg)}°`;
      el.className = `pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-mono backdrop-blur-md border transition-opacity duration-300 ${
        active
          ? 'opacity-95 bg-stone-900/80 text-amber-100 border-amber-400/35'
          : 'opacity-45 bg-stone-900/45 text-stone-200 border-white/10'
      }`;
    },
    [hasStylusSeen]
  );

  // Sync badge text on first mount when hasStylusSeen flips true
  useEffect(() => {
    if (!hasStylusSeen) return;
    const { pressure, tilt } = stylusLastTelemetryRef.current;
    updateStylusBadgeDom(
      stylusBadgeActiveRef.current,
      pressure,
      tilt,
      stylusBadgeModeRef.current,
      true
    );
  }, [hasStylusSeen, updateStylusBadgeDom]);

  const clearActiveCanvas = useCallback(() => {
    const active = activeCanvasRef.current;
    if (active) {
      const ctx = active.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, active.width, active.height);
      }
      active.style.opacity = '1';
    }
    const mask = liveMaskCanvasRef.current;
    if (mask) {
      const mCtx = mask.getContext('2d');
      if (mCtx) {
        mCtx.setTransform(1, 0, 0, 1, 0, 0);
        mCtx.clearRect(0, 0, mask.width, mask.height);
      }
    }
  }, []);

  const clearOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  // Setup & Replay Ink Layer (optionally hiding pending-deleted strokes or targeting a live scroll offset)
  const redrawInkLayerAt = useCallback(
    (excludeIds: Set<string> | undefined, sx: number, sy: number) => {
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
      replayStrokes(ctx, list, size.width, size.height, sx, sy, {
        paper,
      });
      ctx.restore();

      if (!excludeIds || excludeIds.size === 0) {
        lastStrokeCountRef.current = strokes.length;
        lastStrokeIdsKeyRef.current =
          strokes.length > 0
            ? `${strokes[0].id}:${strokes[strokes.length - 1].id}:${strokes.length}`
            : '';
        lastScrollKeyRef.current = `${sx}:${sy}`;
        lastPaperMaterialRef.current = paper.material;
      }
    },
    [size.width, size.height, strokes, paper]
  );

  const redrawInkLayer = useCallback(
    (excludeIds?: Set<string>) => {
      const sp = scrollPosRef.current;
      redrawInkLayerAt(excludeIds, sp.x, sp.y);
    },
    [redrawInkLayerAt]
  );

  // Replay if size changed, scroll changed externally, paper material changed, or strokes array changed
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
    const liveScrollActive =
      isInteractingRef.current || wheelCommitTimerRef.current !== null;
    const targetScrollX = liveScrollActive ? scrollPosRef.current.x : effScrollX;
    const targetScrollY = liveScrollActive ? scrollPosRef.current.y : effScrollY;
    const scrollKey = `${targetScrollX}:${targetScrollY}`;

    if (
      resized ||
      strokes.length !== lastStrokeCountRef.current ||
      idsKey !== lastStrokeIdsKeyRef.current ||
      scrollKey !== lastScrollKeyRef.current ||
      paper.material !== lastPaperMaterialRef.current
    ) {
      redrawInkLayerAt(undefined, targetScrollX, targetScrollY);
    }
  }, [size.width, size.height, strokes, effScrollX, effScrollY, paper.material, redrawInkLayerAt]);

  // Abort any in-progress stroke/gesture cleanly if workspace mode, page, couplet slot, or card side changes mid-stroke
  useEffect(() => {
    if (wheelCommitTimerRef.current !== null) {
      window.clearTimeout(wheelCommitTimerRef.current);
      wheelCommitTimerRef.current = null;
    }
    if (pendingRafRef.current !== 0) {
      cancelAnimationFrame(pendingRafRef.current);
      pendingRafRef.current = 0;
    }
    dirtyViewportRef.current = false;
    dirtyScrollRef.current = false;
    isInteractingRef.current = false;
    if (activePointerId.current === null && !activeDrawer.current) return;
    activePointerId.current = null;
    panStartRef.current = null;
    activeDrawer.current = null;
    activePoints.current = [];
    activeStrokeId.current = '';
    pendingDeleteIds.current = new Set();
    lastEraserPos.current = null;
    lassoPoints.current = [];
    clearActiveCanvas();
    clearOverlay();
  }, [
    workspaceMode,
    pageIndex,
    couplet?.layout,
    couplet?.activePiece,
    card?.activeSide,
    card?.shape,
    clearActiveCanvas,
    clearOverlay,
  ]);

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

  // Draw lasso overlay (points in document coordinates)
  const drawLassoOverlay = useCallback((pts: Array<{ x: number; y: number }>) => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const sp = scrollPosRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    if (pts.length < 2) return;
    ctx.save();
    ctx.translate(-sp.x, -sp.y);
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

  // Draw stroke-eraser cursor circle (document coordinates)
  const drawEraserRing = useCallback((x: number, y: number, radius: number) => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const sp = scrollPosRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.save();
    ctx.translate(-sp.x, -sp.y);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
    ctx.stroke();
    ctx.restore();
  }, [size.width, size.height]);

  // Clamp pan strictly around the writable canvas area (small 28px margin when zoomed in; centered at <=100%)
  const clampPan = useCallback(
    (panX: number, panY: number, zoom: number) => {
      const maxX = computeMaxPanForAxis(size.width, zoom);
      const maxY = computeMaxPanForAxis(size.height, zoom);
      return {
        panX: clamp(panX, -maxX, maxX),
        panY: clamp(panY, -maxY, maxY),
      };
    },
    [size.width, size.height]
  );

  // Keep viewport pan clamped whenever canvas resizes or zoom drops
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    const clamped = clampPan(viewport.panX, viewport.panY, viewport.zoom);
    if (
      Math.abs(clamped.panX - viewport.panX) > 0.5 ||
      Math.abs(clamped.panY - viewport.panY) > 0.5
    ) {
      onViewportChange({ zoom: viewport.zoom, ...clamped });
    }
  }, [size.width, size.height, viewport.zoom, viewport.panX, viewport.panY, clampPan, onViewportChange]);

  // Memoized static scroll extent using O(1) cached stroke AABBs (never re-scans stroke points during drag)
  const baseScrollSpan = useMemo(() => {
    if (!isScroll || size.width <= 0 || size.height <= 0) return 0;
    const traceExtent = computeScrollTraceExtent(
      size.width,
      size.height,
      paper,
      trace,
      displayText
    );
    let strokeExtent = 0;
    for (let s = 0; s < strokes.length; s++) {
      const aabb = getStrokeAABB(strokes[s]);
      if (!aabb.valid) continue;
      const dist =
        scrollAxis === 'y'
          ? aabb.maxY
          : growSign === 1
            ? aabb.maxX
            : size.width - aabb.minX;
      if (dist > strokeExtent) strokeExtent = dist;
    }
    const viewportSpan = scrollAxis === 'y' ? size.height : size.width;
    return Math.max(
      viewportSpan * 2.2,
      traceExtent + viewportSpan * 0.5,
      strokeExtent + viewportSpan * 0.8
    );
  }, [isScroll, size.width, size.height, paper, trace, displayText, strokes, scrollAxis, growSign]);

  // O(1) dynamic infinite scroll range along the active scroll axis
  const computeMaxScrollOffsetFor = useCallback(
    (sx: number, sy: number) => {
      if (!isScroll || size.width <= 0 || size.height <= 0) return 0;
      const viewportSpan = scrollAxis === 'y' ? size.height : size.width;
      const curMag =
        scrollAxis === 'y'
          ? Math.max(0, sy)
          : growSign === 1
            ? Math.max(0, sx)
            : Math.max(0, -sx);
      const totalSpan = Math.max(baseScrollSpan, curMag + viewportSpan * 1.6);
      return Math.max(viewportSpan, totalSpan - viewportSpan);
    },
    [isScroll, size.width, size.height, scrollAxis, growSign, baseScrollSpan]
  );

  // Direct DOM scrollbar thumb sync (60/120fps without React re-renders during drag/scroll)
  const syncScrollbarThumbsDom = useCallback(
    (vp: ViewportState, sp: { x: number; y: number }) => {
      if (size.width <= 0 || size.height <= 0) return;
      const maxOffset = isScroll ? computeMaxScrollOffsetFor(sp.x, sp.y) : 1;

      const xEl = xThumbRef.current;
      if (xEl) {
        const xRatio =
          isScroll && scrollAxis === 'x'
            ? clamp(size.width / Math.max(size.width * 1.5, maxOffset + size.width), 0.14, 0.58)
            : clamp(1 / Math.max(1, vp.zoom), 0.18, 0.72);
        const maxPX = computeMaxPanForAxis(size.width, vp.zoom);
        const nx =
          isScroll && scrollAxis === 'x'
            ? growSign === 1
              ? clamp(sp.x / maxOffset, 0, 1)
              : clamp(1 + sp.x / maxOffset, 0, 1)
            : maxPX > 0
              ? clamp(0.5 - vp.panX / (maxPX * 2), 0, 1)
              : 0.5;
        xEl.style.width = `${xRatio * 100}%`;
        xEl.style.left = `${nx * (1 - xRatio) * 100}%`;
      }

      const yEl = yThumbRef.current;
      if (yEl) {
        const yRatio =
          isScroll && scrollAxis === 'y'
            ? clamp(size.height / Math.max(size.height * 1.5, maxOffset + size.height), 0.14, 0.58)
            : clamp(1 / Math.max(1, vp.zoom), 0.18, 0.72);
        const maxPY = computeMaxPanForAxis(size.height, vp.zoom);
        const ny =
          isScroll && scrollAxis === 'y'
            ? clamp(sp.y / maxOffset, 0, 1)
            : maxPY > 0
              ? clamp(0.5 - vp.panY / (maxPY * 2), 0, 1)
              : 0.5;
        yEl.style.height = `${yRatio * 100}%`;
        yEl.style.top = `${ny * (1 - yRatio) * 100}%`;
      }
    },
    [size.width, size.height, isScroll, scrollAxis, growSign, computeMaxScrollOffsetFor]
  );

  // Coalesced single-rAF GPU transform & cached-bitmap scroll painter (ZERO React re-renders per pointermove)
  const flushLiveFrame = useCallback(() => {
    pendingRafRef.current = 0;
    const vp = viewportRef.current;
    const sp = scrollPosRef.current;
    let updated = false;

    if (dirtyViewportRef.current) {
      dirtyViewportRef.current = false;
      const wrapper = sheetWrapperRef.current;
      if (wrapper) {
        wrapper.style.transform = `translate3d(${vp.panX}px, ${vp.panY}px, 0) scale(${vp.zoom})`;
      }
      updated = true;
    }

    if (dirtyScrollRef.current) {
      dirtyScrollRef.current = false;
      redrawBackgroundAt(sp.x, sp.y);
      redrawInkLayerAt(undefined, sp.x, sp.y);
      const traceScrollLayer = traceBlocksScrollLayerRef.current;
      if (traceScrollLayer) {
        traceScrollLayer.style.transform = `translate3d(${-sp.x}px, ${-sp.y}px, 0)`;
      }
      updated = true;
    }

    if (updated) {
      syncScrollbarThumbsDom(vp, sp);
    }
  }, [redrawBackgroundAt, redrawInkLayerAt, syncScrollbarThumbsDom]);

  const scheduleLiveFrame = useCallback(() => {
    if (pendingRafRef.current === 0) {
      pendingRafRef.current = requestAnimationFrame(flushLiveFrame);
    }
  }, [flushLiveFrame]);

  const applyLiveViewport = useCallback(
    (next: ViewportState) => {
      viewportRef.current = next;
      dirtyViewportRef.current = true;
      scheduleLiveFrame();
    },
    [scheduleLiveFrame]
  );

  const applyLiveScroll = useCallback(
    (next: { x: number; y: number }) => {
      scrollPosRef.current = next;
      dirtyScrollRef.current = true;
      scheduleLiveFrame();
    },
    [scheduleLiveFrame]
  );

  const commitLiveInteraction = useCallback(() => {
    if (wheelCommitTimerRef.current !== null) {
      window.clearTimeout(wheelCommitTimerRef.current);
      wheelCommitTimerRef.current = null;
    }
    if (pendingRafRef.current !== 0) {
      cancelAnimationFrame(pendingRafRef.current);
      flushLiveFrame();
    }
    isInteractingRef.current = false;

    const vp = viewportRef.current;
    const cvp = committedViewportRef.current;
    if (
      Math.abs(vp.zoom - cvp.zoom) > 1e-4 ||
      Math.abs(vp.panX - cvp.panX) > 0.25 ||
      Math.abs(vp.panY - cvp.panY) > 0.25
    ) {
      committedViewportRef.current = vp;
      onViewportChange(vp);
    }

    const sp = scrollPosRef.current;
    const csp = committedScrollRef.current;
    if (Math.abs(sp.x - csp.x) > 0.25 || Math.abs(sp.y - csp.y) > 0.25) {
      committedScrollRef.current = sp;
      onScrollPosChange(sp);
    }
  }, [flushLiveFrame, onViewportChange, onScrollPosChange]);

  const scheduleWheelCommit = useCallback(() => {
    if (wheelCommitTimerRef.current !== null) {
      window.clearTimeout(wheelCommitTimerRef.current);
    }
    wheelCommitTimerRef.current = window.setTimeout(() => {
      wheelCommitTimerRef.current = null;
      commitLiveInteraction();
    }, 110);
  }, [commitLiveInteraction]);

  // Clean up any pending rAF or wheel commit timer on unmount
  useEffect(() => {
    return () => {
      if (pendingRafRef.current !== 0) {
        cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = 0;
      }
      if (wheelCommitTimerRef.current !== null) {
        window.clearTimeout(wheelCommitTimerRef.current);
        wheelCommitTimerRef.current = null;
      }
    };
  }, []);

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
        applyLiveViewport({ zoom: nextZoom, ...clamped });
        scheduleWheelCommit();
        return;
      }

      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      const primaryDelta = absY >= absX ? e.deltaY : e.deltaX;

      // Continuous infinite scroll mode: wheel advances smoothly along scroll axis (rAF-coalesced, zero React churn)
      if (isScroll) {
        const sp = scrollPosRef.current;
        const maxOffset = computeMaxScrollOffsetFor(sp.x, sp.y);
        if (scrollAxis === 'y') {
          const step = clamp(e.deltaY || primaryDelta, -180, 180) * 0.9;
          applyLiveScroll({ x: 0, y: clamp(sp.y + step, 0, maxOffset) });
        } else if (growSign === 1) {
          // Vertical LTR (infinite right): wheel down or swipe right advances rightward
          const raw = absX > absY ? e.deltaX : e.deltaY;
          const step = clamp(raw, -180, 180) * 0.9;
          applyLiveScroll({ x: clamp(sp.x + step, 0, maxOffset), y: 0 });
        } else {
          // Vertical RTL (infinite left): wheel down or swipe left advances leftward (more negative X)
          const raw = absX > absY ? e.deltaX : -e.deltaY;
          const step = clamp(raw, -180, 180) * 0.9;
          applyLiveScroll({ x: clamp(sp.x + step, -maxOffset, 0), y: 0 });
        }
        scheduleWheelCommit();
        return;
      }

      const now = performance.now();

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
          if (e.shiftKey) {
            nextPanY -= step;
          } else {
            nextPanX += (paper.verticalOrder ?? 'rtl') === 'ltr' ? -step : step;
          }
        } else {
          if (e.shiftKey) {
            nextPanX -= step;
          } else {
            nextPanY -= step;
          }
        }
      }

      const clamped = clampPan(nextPanX, nextPanY, vp.zoom);
      applyLiveViewport({ zoom: vp.zoom, ...clamped });
      scheduleWheelCommit();
    },
    [
      wheelBehavior,
      isScroll,
      scrollAxis,
      growSign,
      paper.direction,
      paper.verticalOrder,
      totalPages,
      clampPan,
      computeMaxScrollOffsetFor,
      applyLiveViewport,
      applyLiveScroll,
      scheduleWheelCommit,
      onPageStep,
    ]
  );

  // Interactive 4-way crosshair drag handle (especially helpful while anti-touch lock is ON)
  const handleCrosshairPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer IDs
    }

    setIsCrosshairDragging(true);
    isInteractingRef.current = true;
    const startX = e.clientX;
    const startY = e.clientY;
    const startPanX = viewportRef.current.panX;
    const startPanY = viewportRef.current.panY;
    const startScrollX = scrollPosRef.current.x;
    const startScrollY = scrollPosRef.current.y;
    const maxOffset = isScroll ? computeMaxScrollOffsetFor(startScrollX, startScrollY) : 0;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const vp = viewportRef.current;
      if (isScroll) {
        const z = Math.max(0.5, vp.zoom);
        if (scrollAxis === 'y') {
          applyLiveScroll({
            x: 0,
            y: clamp(startScrollY - dy / z, 0, maxOffset),
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(startPanX + dx, vp.panY, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: clamped.panX, panY: vp.panY });
          }
        } else if (growSign === 1) {
          applyLiveScroll({
            x: clamp(startScrollX - dx / z, 0, maxOffset),
            y: 0,
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(vp.panX, startPanY + dy, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: vp.panX, panY: clamped.panY });
          }
        } else {
          applyLiveScroll({
            x: clamp(startScrollX - dx / z, -maxOffset, 0),
            y: 0,
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(vp.panX, startPanY + dy, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: vp.panX, panY: clamped.panY });
          }
        }
        return;
      }

      const clamped = clampPan(startPanX + dx, startPanY + dy, vp.zoom);
      applyLiveViewport({ zoom: vp.zoom, ...clamped });
    };

    const onUp = () => {
      setIsCrosshairDragging(false);
      commitLiveInteraction();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Interactive Scrollbar drag handler (works for both Continuous Scroll and Zoomed Pan)
  const handleScrollbarPointerDown = (
    axis: 'x' | 'y',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic or already-ended pointer IDs
    }

    const startClient = axis === 'x' ? e.clientX : e.clientY;
    const trackLen = Math.max(80, (axis === 'x' ? size.width : size.height) - 48);

    if (isScroll && axis === scrollAxis) {
      isInteractingRef.current = true;
      const startScroll = axis === 'x' ? scrollPosRef.current.x : scrollPosRef.current.y;
      const maxOffset = computeMaxScrollOffsetFor(scrollPosRef.current.x, scrollPosRef.current.y);

      const onMove = (ev: PointerEvent) => {
        const delta = (axis === 'x' ? ev.clientX : ev.clientY) - startClient;
        const deltaDoc = (delta / trackLen) * maxOffset;
        if (axis === 'y') {
          applyLiveScroll({ x: 0, y: clamp(startScroll + deltaDoc, 0, maxOffset) });
        } else if (growSign === 1) {
          applyLiveScroll({ x: clamp(startScroll + deltaDoc, 0, maxOffset), y: 0 });
        } else {
          // RTL: moving thumb left decreases scrollX (more negative)
          applyLiveScroll({ x: clamp(startScroll + deltaDoc, -maxOffset, 0), y: 0 });
        }
      };

      const onUp = () => {
        commitLiveInteraction();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return;
    }

    const startPan = axis === 'x' ? viewportRef.current.panX : viewportRef.current.panY;
    const maxPan = computeMaxPanForAxis(
      axis === 'x' ? size.width : size.height,
      viewportRef.current.zoom
    );
    if (maxPan <= 0) return;

    isInteractingRef.current = true;
    const onMove = (ev: PointerEvent) => {
      const delta = (axis === 'x' ? ev.clientX : ev.clientY) - startClient;
      const nextPan = clamp(startPan - (delta / trackLen) * (maxPan * 2), -maxPan, maxPan);
      const vp = viewportRef.current;
      applyLiveViewport(
        axis === 'x' ? { ...vp, panX: nextPan } : { ...vp, panY: nextPan }
      );
    };

    const onUp = () => {
      commitLiveInteraction();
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
        e.preventDefault();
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
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic or inactive pointer IDs
      }
      e.preventDefault();

      if (activePointersMap.current.size === 2) {
        const pts = Array.from(activePointersMap.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        isInteractingRef.current = true;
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

    // Commit any unsettled wheel scroll/zoom or flush pending rAF frame before sampling pointer coordinates
    if (wheelCommitTimerRef.current !== null) {
      commitLiveInteraction();
    } else if (pendingRafRef.current !== 0) {
      cancelAnimationFrame(pendingRafRef.current);
      flushLiveFrame();
    }

    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic or inactive pointer IDs
    }

    activePointerId.current = e.pointerId;
    activeTool.current = resolved.tool;
    activeBrush.current = { ...resolved.effectiveBrush };

    if (resolved.tool === 'pan') {
      isInteractingRef.current = true;
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: viewportRef.current.panX,
        panY: viewportRef.current.panY,
        scrollX: scrollPosRef.current.x,
        scrollY: scrollPosRef.current.y,
      };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const sp = scrollPosRef.current;
    const rawPts = extractPointerPoints(e.nativeEvent, rect, viewportRef.current.zoom);
    const pts =
      sp.x !== 0 || sp.y !== 0
        ? rawPts.map((p) => ({ ...p, x: p.x + sp.x, y: p.y + sp.y }))
        : rawPts;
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
        const tilt = extractSphericalTilt(firstPt);
        updateStylusBadgeDom(
          true,
          firstPt.pressure,
          tilt.tiltDegrees,
          resolved.badgeLabel || '筆畫擦',
          true
        );
      }
      return;
    }

    if (resolved.tool === 'lassoEraser') {
      lassoPoints.current = [{ x: firstPt.x, y: firstPt.y }];
      drawLassoOverlay(lassoPoints.current);
      if (e.pointerType === 'pen') {
        const tilt = extractSphericalTilt(firstPt);
        updateStylusBadgeDom(
          true,
          firstPt.pressure,
          tilt.tiltDegrees,
          resolved.badgeLabel || '圈選刪',
          true
        );
      }
      return;
    }

    // Normal ink / pixel-eraser stroke
    activePoints.current = [...pts];
    const strokeId = crypto.randomUUID();
    activeStrokeId.current = strokeId;
    const seed = hashStrokeId(strokeId);
    const paperField = getPaperGrainField(paper.material);
    const drawer = new StrokeDrawer(activeBrush.current, { seed, paperField });
    activeDrawer.current = drawer;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const isEraser = activeBrush.current.type === 'eraser';
    const finish = activeBrush.current.finish ?? 'standard';
    const needsFinishPass = !isEraser && (finish === 'metallic' || finish === 'glitter');

    if (isEraser) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, -sp.x * dpr, -sp.y * dpr);
      drawer.begin(ctx, pts[0]);
      for (let i = 1; i < pts.length; i++) {
        drawer.move(ctx, pts[i]);
      }
      ctx.restore();
    } else {
      const activeCanvas = activeCanvasRef.current;
      if (!activeCanvas) return;
      const targetW = Math.round(size.width * dpr);
      const targetH = Math.round(size.height * dpr);
      if (activeCanvas.width !== targetW || activeCanvas.height !== targetH) {
        activeCanvas.width = targetW;
        activeCanvas.height = targetH;
      }

      clearActiveCanvas();
      activeCanvas.style.opacity = String(getStrokeCompositeAlpha(activeBrush.current));

      let drawCanvas: HTMLCanvasElement = activeCanvas;
      if (needsFinishPass) {
        if (!liveMaskCanvasRef.current) {
          liveMaskCanvasRef.current = document.createElement('canvas');
        }
        const mask = liveMaskCanvasRef.current;
        if (mask.width !== targetW || mask.height !== targetH) {
          mask.width = targetW;
          mask.height = targetH;
        }
        drawCanvas = mask;
      }

      const drawCtx = drawCanvas.getContext('2d');
      if (!drawCtx) return;
      drawCtx.save();
      drawCtx.setTransform(dpr, 0, 0, dpr, -sp.x * dpr, -sp.y * dpr);
      drawer.begin(drawCtx, pts[0]);
      for (let i = 1; i < pts.length; i++) {
        drawer.move(drawCtx, pts[i]);
      }
      drawCtx.restore();

      if (needsFinishPass) {
        syncMetallicActiveLayer(drawer, activeBrush.current, sp.x, sp.y, dpr);
      }
    }

    if (e.pointerType === 'pen') {
      const last = pts[pts.length - 1];
      const tilt = extractSphericalTilt(last);
      updateStylusBadgeDom(
        true,
        last.pressure,
        tilt.tiltDegrees,
        resolved.badgeLabel,
        true
      );
    }
  };

  /**
   * Copies only the active stroke's tight dirty rect from liveMaskCanvas to activeCanvas
   * and applies the world-space metallic/glitter `source-atop` shader (1:1 with replayStrokes).
   */
  const syncMetallicActiveLayer = (
    drawer: StrokeDrawer,
    strokeBrush: BrushSettings,
    sx: number,
    sy: number,
    dpr: number
  ) => {
    const activeCanvas = activeCanvasRef.current;
    const mask = liveMaskCanvasRef.current;
    if (!activeCanvas || !mask) return;
    const b = drawer.getBounds();
    if (!b.valid) return;

    const rawMinX = Math.max(sx, b.minX - 2);
    const rawMinY = Math.max(sy, b.minY - 2);
    const rawMaxX = Math.min(sx + size.width, b.maxX + 2);
    const rawMaxY = Math.min(sy + size.height, b.maxY + 2);
    if (rawMaxX <= rawMinX || rawMaxY <= rawMinY) return;

    const boxMinX = Math.floor(rawMinX * dpr) / dpr;
    const boxMinY = Math.floor(rawMinY * dpr) / dpr;
    const boxMaxX = Math.ceil(rawMaxX * dpr) / dpr;
    const boxMaxY = Math.ceil(rawMaxY * dpr) / dpr;

    const vxPx = Math.max(0, Math.round((boxMinX - sx) * dpr));
    const vyPx = Math.max(0, Math.round((boxMinY - sy) * dpr));
    const vwPx = Math.min(activeCanvas.width - vxPx, Math.max(1, Math.round((boxMaxX - boxMinX) * dpr)));
    const vhPx = Math.min(activeCanvas.height - vyPx, Math.max(1, Math.round((boxMaxY - boxMinY) * dpr)));
    if (vwPx <= 0 || vhPx <= 0) return;

    const aCtx = activeCanvas.getContext('2d');
    if (!aCtx) return;

    aCtx.save();
    aCtx.setTransform(1, 0, 0, 1, 0, 0);
    aCtx.clearRect(vxPx, vyPx, vwPx, vhPx);
    aCtx.drawImage(mask, vxPx, vyPx, vwPx, vhPx, vxPx, vyPx, vwPx, vhPx);
    aCtx.setTransform(dpr, 0, 0, dpr, -sx * dpr, -sy * dpr);
    applyPigmentFinishPass(
      aCtx,
      strokeBrush,
      getPaperGrainField(paper.material),
      boxMinX,
      boxMinY,
      boxMaxX,
      boxMaxY
    );
    aCtx.restore();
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
        applyLiveViewport({ zoom: nextZoom, ...clamped });
        return;
      }
    }

    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();

    if (activeTool.current === 'pan' && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      const vp = viewportRef.current;
      if (isScroll) {
        const z = Math.max(0.5, vp.zoom);
        const sp = scrollPosRef.current;
        const maxOffset = computeMaxScrollOffsetFor(sp.x, sp.y);
        if (scrollAxis === 'y') {
          applyLiveScroll({
            x: 0,
            y: clamp(panStartRef.current.scrollY - dy / z, 0, maxOffset),
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(panStartRef.current.panX + dx, vp.panY, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: clamped.panX, panY: vp.panY });
          }
        } else if (growSign === 1) {
          applyLiveScroll({
            x: clamp(panStartRef.current.scrollX - dx / z, 0, maxOffset),
            y: 0,
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(vp.panX, panStartRef.current.panY + dy, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: vp.panX, panY: clamped.panY });
          }
        } else {
          applyLiveScroll({
            x: clamp(panStartRef.current.scrollX - dx / z, -maxOffset, 0),
            y: 0,
          });
          if (vp.zoom > 1.01) {
            const clamped = clampPan(vp.panX, panStartRef.current.panY + dy, vp.zoom);
            applyLiveViewport({ zoom: vp.zoom, panX: vp.panX, panY: clamped.panY });
          }
        }
        return;
      }
      const clamped = clampPan(
        panStartRef.current.panX + dx,
        panStartRef.current.panY + dy,
        vp.zoom
      );
      applyLiveViewport({ zoom: vp.zoom, ...clamped });
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const sp = scrollPosRef.current;
    const rawPts = extractPointerPoints(e.nativeEvent, rect, viewportRef.current.zoom);
    const pts =
      sp.x !== 0 || sp.y !== 0
        ? rawPts.map((p) => ({ ...p, x: p.x + sp.x, y: p.y + sp.y }))
        : rawPts;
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

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const isEraser = activeBrush.current.type === 'eraser';
    const finish = activeBrush.current.finish ?? 'standard';
    const needsFinishPass = !isEraser && (finish === 'metallic' || finish === 'glitter');

    const drawCanvas = isEraser
      ? canvas
      : needsFinishPass
        ? liveMaskCanvasRef.current
        : activeCanvasRef.current;
    const drawCtx = drawCanvas?.getContext('2d');
    if (!drawCtx) return;

    drawCtx.save();
    drawCtx.setTransform(dpr, 0, 0, dpr, -sp.x * dpr, -sp.y * dpr);
    for (let i = 0; i < pts.length; i++) {
      activeDrawer.current.move(drawCtx, pts[i]);
      activePoints.current.push(pts[i]);
    }
    drawCtx.restore();

    if (needsFinishPass) {
      syncMetallicActiveLayer(activeDrawer.current, activeBrush.current, sp.x, sp.y, dpr);
    }

    if (e.pointerType === 'pen') {
      const tilt = extractSphericalTilt(last);
      updateStylusBadgeDom(
        true,
        last.pressure,
        tilt.tiltDegrees,
        stylusBadgeModeRef.current,
        false
      );
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    let endedPinch = false;
    if (activePointersMap.current.has(e.pointerId)) {
      activePointersMap.current.delete(e.pointerId);
      if (activePointersMap.current.size < 2 && pinchStartRef.current) {
        pinchStartRef.current = null;
        endedPinch = true;
      }
    }

    if (activePointerId.current !== e.pointerId) {
      if (endedPinch && activePointersMap.current.size === 0) {
        commitLiveInteraction();
      }
      return;
    }

    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore already-released or synthetic pointer IDs
      }
    }

    const tool = activeTool.current;
    activePointerId.current = null;
    panStartRef.current = null;

    if (tool === 'pan' || endedPinch) {
      commitLiveInteraction();
    }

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
      const drawer = activeDrawer.current;
      const committedPoints = activePoints.current;
      const committedBrush = activeBrush.current;
      const nextId = activeStrokeId.current || crypto.randomUUID();
      activeDrawer.current = null;
      activePoints.current = [];
      activeStrokeId.current = '';

      if (drawer && canvas) {
        const dpr = Math.min(2.5, window.devicePixelRatio || 1);
        const sp = scrollPosRef.current;
        const isEraser = committedBrush.type === 'eraser';
        const finish = committedBrush.finish ?? 'standard';
        const needsFinishPass = !isEraser && (finish === 'metallic' || finish === 'glitter');

        if (isEraser) {
          const inkCtx = canvas.getContext('2d');
          if (inkCtx) {
            inkCtx.save();
            inkCtx.setTransform(dpr, 0, 0, dpr, -sp.x * dpr, -sp.y * dpr);
            drawer.end(inkCtx);
            inkCtx.restore();
          }
        } else {
          const activeCanvas = activeCanvasRef.current;
          const targetCanvas = needsFinishPass ? liveMaskCanvasRef.current : activeCanvas;
          const tCtx = targetCanvas?.getContext('2d');
          if (tCtx) {
            tCtx.save();
            tCtx.setTransform(dpr, 0, 0, dpr, -sp.x * dpr, -sp.y * dpr);
            drawer.end(tCtx);
            tCtx.restore();
          }

          if (needsFinishPass) {
            syncMetallicActiveLayer(drawer, committedBrush, sp.x, sp.y, dpr);
          }

          // Composite the completed active stroke once onto inkCanvasRef inside its dirty rect
          const inkCtx = canvas.getContext('2d');
          const b = drawer.getBounds();
          if (inkCtx && activeCanvas && b.valid) {
            const rawMinX = Math.max(sp.x, b.minX - 2);
            const rawMinY = Math.max(sp.y, b.minY - 2);
            const rawMaxX = Math.min(sp.x + size.width, b.maxX + 2);
            const rawMaxY = Math.min(sp.y + size.height, b.maxY + 2);
            if (rawMaxX > rawMinX && rawMaxY > rawMinY) {
              const vxPx = Math.max(0, Math.floor((rawMinX - sp.x) * dpr));
              const vyPx = Math.max(0, Math.floor((rawMinY - sp.y) * dpr));
              const vwPx = Math.min(
                activeCanvas.width - vxPx,
                Math.max(1, Math.ceil((rawMaxX - sp.x) * dpr) - vxPx)
              );
              const vhPx = Math.min(
                activeCanvas.height - vyPx,
                Math.max(1, Math.ceil((rawMaxY - sp.y) * dpr) - vyPx)
              );
              if (vwPx > 0 && vhPx > 0) {
                inkCtx.save();
                inkCtx.setTransform(1, 0, 0, 1, 0, 0);
                inkCtx.globalCompositeOperation = 'source-over';
                inkCtx.globalAlpha = getStrokeCompositeAlpha(committedBrush);
                inkCtx.drawImage(
                  activeCanvas,
                  vxPx,
                  vyPx,
                  vwPx,
                  vhPx,
                  vxPx,
                  vyPx,
                  vwPx,
                  vhPx
                );
                inkCtx.restore();

                // Pre-populate replay bitmap cache directly from activeCanvas (zero CPU re-rasterization on first scroll/undo!)
                const fullyInsideViewport =
                  b.minX - 2 >= sp.x &&
                  b.minY - 2 >= sp.y &&
                  b.maxX + 2 <= sp.x + size.width &&
                  b.maxY + 2 <= sp.y + size.height;
                if (fullyInsideViewport && nextId) {
                  cacheStrokeBitmapFromCanvas(
                    nextId,
                    paper.material,
                    dpr,
                    activeCanvas,
                    vxPx,
                    vyPx,
                    vwPx,
                    vhPx,
                    sp.x + vxPx / dpr,
                    sp.y + vyPx / dpr,
                    vwPx / dpr,
                    vhPx / dpr
                  );
                }
              }
            }
          }
          clearActiveCanvas();
        }
      }

      if (committedPoints.length > 0) {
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

    if (stylusBadgeActiveRef.current) {
      const { pressure, tilt } = stylusLastTelemetryRef.current;
      updateStylusBadgeDom(false, pressure, tilt, stylusBadgeModeRef.current, true);
    }
  };

  /**
   * Aborts an OS-cancelled touch/pen gesture (e.g. palm rejection or system swipe)
   * without committing stray marks or leaving partial active-canvas artifacts.
   */
  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = inkCanvasRef.current;
    let endedPinch = false;
    if (activePointersMap.current.has(e.pointerId)) {
      activePointersMap.current.delete(e.pointerId);
      if (activePointersMap.current.size < 2 && pinchStartRef.current) {
        pinchStartRef.current = null;
        endedPinch = true;
      }
    }

    if (activePointerId.current !== e.pointerId) {
      if (endedPinch && activePointersMap.current.size === 0) {
        commitLiveInteraction();
      }
      return;
    }

    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore already-released or synthetic pointer IDs
      }
    }

    const tool = activeTool.current;
    const wasPixelEraser = tool === 'draw' && activeBrush.current.type === 'eraser';
    activePointerId.current = null;
    panStartRef.current = null;
    activeDrawer.current = null;
    activePoints.current = [];
    activeStrokeId.current = '';

    if (tool === 'pan' || endedPinch) {
      commitLiveInteraction();
    }

    if (tool === 'strokeEraser') {
      clearOverlay();
      lastEraserPos.current = null;
      const hadPending = pendingDeleteIds.current.size > 0;
      pendingDeleteIds.current = new Set();
      if (hadPending) redrawInkLayer();
    } else if (tool === 'lassoEraser') {
      clearOverlay();
      lassoPoints.current = [];
    } else if (tool === 'draw') {
      clearActiveCanvas();
      if (wasPixelEraser) {
        redrawInkLayer();
      }
    }

    if (stylusBadgeActiveRef.current) {
      const { pressure, tilt } = stylusLastTelemetryRef.current;
      updateStylusBadgeDom(false, pressure, tilt, stylusBadgeModeRef.current, true);
    }
  };

  const cursorClass = viewportUnlocked
    ? 'cursor-grab active:cursor-grabbing'
    : brush.type === 'eraser'
      ? 'cursor-cell'
      : 'cursor-crosshair';

  const showZoomScrollbars =
    size.width > 0 &&
    size.height > 0 &&
    viewport.zoom > 1.01;

  const showXBar = size.width > 0 && ((isScroll && scrollAxis === 'x') || showZoomScrollbars);
  const showYBar = size.height > 0 && ((isScroll && scrollAxis === 'y') || showZoomScrollbars);
  const showCrosshairHandle = !viewportUnlocked && (showXBar || showYBar);

  const maxPanX = computeMaxPanForAxis(size.width, viewport.zoom);
  const maxPanY = computeMaxPanForAxis(size.height, viewport.zoom);
  const maxScrollOffset = isScroll ? computeMaxScrollOffsetFor(effScrollX, effScrollY) : 1;

  const xThumbRatio =
    isScroll && scrollAxis === 'x'
      ? clamp(size.width / Math.max(size.width * 1.5, maxScrollOffset + size.width), 0.14, 0.58)
      : clamp(1 / Math.max(1, viewport.zoom), 0.18, 0.72);
  const yThumbRatio =
    isScroll && scrollAxis === 'y'
      ? clamp(size.height / Math.max(size.height * 1.5, maxScrollOffset + size.height), 0.14, 0.58)
      : clamp(1 / Math.max(1, viewport.zoom), 0.18, 0.72);

  const normX =
    isScroll && scrollAxis === 'x'
      ? growSign === 1
        ? clamp(effScrollX / maxScrollOffset, 0, 1)
        : clamp(1 + effScrollX / maxScrollOffset, 0, 1)
      : maxPanX > 0
        ? clamp(0.5 - viewport.panX / (maxPanX * 2), 0, 1)
        : 0.5;

  const normY =
    isScroll && scrollAxis === 'y'
      ? clamp(effScrollY / maxScrollOffset, 0, 1)
      : maxPanY > 0
        ? clamp(0.5 - viewport.panY / (maxPanY * 2), 0, 1)
        : 0.5;

  const isLockedBar = !viewportUnlocked;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="canvas-stage-root relative flex-1 w-full h-full overflow-hidden select-none shadow-inner"
    >
      {/* Transformed sheet wrapper for GPU-composited Pan & Zoom */}
      <div
        ref={sheetWrapperRef}
        className="sheet-transform-layer absolute inset-0 w-full h-full origin-center"
        style={{
          transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
        }}
      >
        <canvas
          ref={bgCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {!isCoupletMode && (
          <TraceBlocksOverlay
            blocks={trace.blocks ?? []}
            activeScope={
              isCardMode
                ? card?.activeSide === 'front'
                  ? 'card-front'
                  : 'card-back'
                : 'practice'
            }
            showBlocks={trace.showBlocks !== false}
            editMode={Boolean(traceLayoutMode)}
            selectedBlockId={selectedTraceBlockId}
            frameRect={
              gridFitFrameRect ?? {
                x: 0,
                y: 0,
                width: Math.max(1, size.width),
                height: Math.max(1, size.height),
              }
            }
            autoWrapInMargins={paper.autoWrapInMargins !== false}
            zoom={viewport.zoom}
            scrollX={effScrollX}
            scrollY={effScrollY}
            scrollLayerRef={traceBlocksScrollLayerRef}
            defaultFontStack={trace.fontStack}
            defaultColor={trace.color}
            defaultOpacity={trace.opacity}
            conversion={trace.conversion}
            onSelectBlock={(id) => onSelectTraceBlock?.(id)}
            onMoveBlock={(id, x, y) => onMoveTraceBlock?.(id, x, y)}
          />
        )}
        <canvas
          ref={inkCanvasRef}
          className={`ink-canvas absolute inset-0 w-full h-full ${cursorClass}`}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={handlePointerCancel}
        />
        <canvas
          ref={activeCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      {/* Horizontal Scrollbar (Bottom) — enhanced visibility & grab area while touch-locked */}
      {showXBar && (
        <div
          className={`absolute bottom-1.5 left-3 z-10 rounded-full flex items-center touch-none transition-all ${
            showCrosshairHandle ? 'right-18' : 'right-7'
          } ${
            isLockedBar
              ? 'h-4 bg-stone-900/45 border border-white/25 shadow-sm'
              : 'h-2.5 bg-stone-900/20'
          }`}
          title="左右移動條（可拖曳）"
        >
          <div
            ref={xThumbRef}
            onPointerDown={(e) => handleScrollbarPointerDown('x', e)}
            className={`absolute rounded-full cursor-ew-resize transition-colors flex items-center justify-center touch-none ${
              isLockedBar
                ? 'h-3 bg-amber-500/90 hover:bg-amber-400 active:bg-amber-300 shadow-xs border border-stone-900/30'
                : 'h-2 bg-stone-700/55 hover:bg-amber-600/80 active:bg-amber-600'
            }`}
            style={{
              width: `${xThumbRatio * 100}%`,
              left: `${normX * (1 - xThumbRatio) * 100}%`,
            }}
          >
            {isLockedBar && (
              <span className="w-6 h-0.5 rounded-full bg-stone-900/45 pointer-events-none" />
            )}
          </div>
        </div>
      )}

      {/* Vertical Scrollbar (Right) — enhanced visibility & grab area while touch-locked */}
      {showYBar && (
        <div
          className={`absolute top-3 right-1.5 z-10 rounded-full flex justify-center touch-none transition-all ${
            showCrosshairHandle ? 'bottom-18' : 'bottom-7'
          } ${
            isLockedBar
              ? 'w-4 bg-stone-900/45 border border-white/25 shadow-sm'
              : 'w-2.5 bg-stone-900/20'
          }`}
          title="上下移動條（可拖曳）"
        >
          <div
            ref={yThumbRef}
            onPointerDown={(e) => handleScrollbarPointerDown('y', e)}
            className={`absolute rounded-full cursor-ns-resize transition-colors flex items-center justify-center touch-none ${
              isLockedBar
                ? 'w-3 bg-amber-500/90 hover:bg-amber-400 active:bg-amber-300 shadow-xs border border-stone-900/30'
                : 'w-2 bg-stone-700/55 hover:bg-amber-600/80 active:bg-amber-600'
            }`}
            style={{
              height: `${yThumbRatio * 100}%`,
              top: `${normY * (1 - yThumbRatio) * 100}%`,
            }}
          >
            {isLockedBar && (
              <span className="h-6 w-0.5 rounded-full bg-stone-900/45 pointer-events-none" />
            )}
          </div>
        </div>
      )}

      {/* Prominent 4-way Crosshair Drag Handle when touch-locked & pannable/scrollable */}
      {showCrosshairHandle && (
        <button
          type="button"
          onPointerDown={handleCrosshairPointerDown}
          className={`absolute bottom-3 right-3 z-20 w-12 h-12 rounded-2xl flex items-center justify-center shadow-xl border-2 backdrop-blur-md touch-none cursor-move transition-transform ${
            isCrosshairDragging
              ? 'bg-amber-500 text-stone-950 border-amber-200 scale-105'
              : 'bg-stone-900/85 text-amber-300 border-amber-400/75 hover:bg-stone-900 active:scale-95'
          }`}
          title="按住拖曳移動畫布（鎖定誤觸專用）"
          aria-label="按住拖曳移動畫布"
        >
          <Move className="w-6 h-6" />
        </button>
      )}

      {/* Live stylus telemetry indicator (updated via DOM ref to avoid 120Hz React re-renders) */}
      {hasStylusSeen && (
        <div
          ref={stylusBadgeElRef}
          className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-mono backdrop-blur-md border transition-opacity duration-300 opacity-45 bg-stone-900/45 text-stone-200 border-white/10"
        />
      )}
    </div>
  );
};
