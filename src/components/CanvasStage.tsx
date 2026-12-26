import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  extractPointerPoints,
  replayStrokes,
  StrokeDrawer,
} from '../engine/inkEngine';
import { renderPaperComposite } from '../engine/paperRenderer';
import type {
  BrushSettings,
  PaperSettings,
  StrokePoint,
  StrokeRecord,
  TraceSettings,
} from '../types';

interface CanvasStageProps {
  brush: BrushSettings;
  paper: PaperSettings;
  trace: TraceSettings;
  displayText: string;
  strokes: StrokeRecord[];
  onCommitStroke: (stroke: StrokeRecord) => void;
  onSizeChange?: (size: { width: number; height: number }) => void;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  brush,
  paper,
  trace,
  displayText,
  strokes,
  onCommitStroke,
  onSizeChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [stylusBadge, setStylusBadge] = useState<{
    active: boolean;
    pressure: number;
    tilt: number;
  } | null>(null);

  // Active stroke mutable refs for zero-React-overhead 120Hz+ rendering
  const activePointerId = useRef<number | null>(null);
  const activeDrawer = useRef<StrokeDrawer | null>(null);
  const activePoints = useRef<StrokePoint[]>([]);
  const activeBrush = useRef<BrushSettings>(brush);
  const lastStrokeCountRef = useRef<number>(0);

  // Observe container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      onSizeChange?.({ width: w, height: h });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onSizeChange]);

  // Render Background Layer (Paper + Grid + Trace) whenever settings, text, size, or fonts load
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
    renderPaperComposite(ctx, size.width, size.height, paper, trace, displayText);
    ctx.restore();
  }, [size.width, size.height, paper, trace, displayText]);

  useEffect(() => {
    redrawBackground();
  }, [redrawBackground]);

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

  // Setup & Replay Ink Layer on resize or undo/redo/clear
  const redrawInkLayer = useCallback(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const targetW = Math.round(size.width * dpr);
    const targetH = Math.round(size.height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d', { desynchronized: true });
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    replayStrokes(ctx, strokes, size.width, size.height);
    ctx.restore();
    lastStrokeCountRef.current = strokes.length;
  }, [size.width, size.height, strokes]);

  // Only do a full replay if size changed or strokes shrank / jumped (undo/redo/clear)
  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const resized =
      canvas.width !== Math.round(size.width * dpr) ||
      canvas.height !== Math.round(size.height * dpr);

    if (resized || strokes.length !== lastStrokeCountRef.current) {
      redrawInkLayer();
    }
  }, [size.width, size.height, strokes, redrawInkLayer]);

  // Native Pointer Events for ultra-low-latency stylus support
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Palm rejection: ignore finger touch when enabled
    if (brush.palmRejection && e.pointerType === 'touch') return;

    const canvas = inkCanvasRef.current;
    if (!canvas) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const pts = extractPointerPoints(e.nativeEvent, rect);
    if (pts.length === 0) return;

    activePointerId.current = e.pointerId;
    activeBrush.current = { ...brush };
    activePoints.current = [...pts];

    const seed = 1337 + strokes.length * 97;
    const drawer = new StrokeDrawer(activeBrush.current, seed);
    activeDrawer.current = drawer;

    const ctx = canvas.getContext('2d', { desynchronized: true });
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
      setStylusBadge({
        active: true,
        pressure: pts[pts.length - 1].pressure,
        tilt: Math.round(Math.hypot(pts[pts.length - 1].tiltX, pts[pts.length - 1].tiltY)),
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerId.current !== e.pointerId || !activeDrawer.current) return;
    const canvas = inkCanvasRef.current;
    if (!canvas) return;

    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const pts = extractPointerPoints(e.nativeEvent, rect);
    if (pts.length === 0) return;

    const ctx = canvas.getContext('2d', { desynchronized: true });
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
      const last = pts[pts.length - 1];
      setStylusBadge({
        active: true,
        pressure: last.pressure,
        tilt: Math.round(Math.hypot(last.tiltX, last.tiltY)),
      });
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    const canvas = inkCanvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const committedPoints = activePoints.current;
    const committedBrush = activeBrush.current;

    activePointerId.current = null;
    activeDrawer.current = null;
    activePoints.current = [];

    if (committedPoints.length > 0) {
      // Increment expected count before notifying parent so we skip unnecessary full replay
      lastStrokeCountRef.current = strokes.length + 1;
      onCommitStroke({
        id: crypto.randomUUID(),
        points: committedPoints,
        brush: committedBrush,
      });
    }

    if (stylusBadge?.active) {
      setStylusBadge((prev) => (prev ? { ...prev, active: false } : null));
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 w-full h-full overflow-hidden select-none shadow-inner"
    >
      <canvas
        ref={bgCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
      <canvas
        ref={inkCanvasRef}
        className="ink-canvas absolute inset-0 w-full h-full"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />

      {/* Subtle live stylus telemetry indicator (appears only when a pen/stylus is used) */}
      {stylusBadge && (
        <div
          className={`pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-mono backdrop-blur-md border transition-opacity duration-300 ${
            stylusBadge.active
              ? 'opacity-95 bg-stone-900/75 text-amber-100 border-amber-400/30'
              : 'opacity-45 bg-stone-900/45 text-stone-200 border-white/10'
          }`}
        >
          Stylus · 壓感 {Math.round(stylusBadge.pressure * 100)}% · 傾角 {stylusBadge.tilt}°
        </div>
      )}
    </div>
  );
};
