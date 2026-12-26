import type { BrushSettings, StrokePoint, StrokeRecord } from '../types';

interface RenderState {
  lastX: number;
  lastY: number;
  lastPressure: number;
  lastRadius: number;
  lastTime: number;
  distanceAcc: number;
  seededRng: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Fast deterministic pseudo-random generator for reproducible textures on replay */
function nextRand(state: RenderState): number {
  state.seededRng = (state.seededRng * 1664525 + 1013904223) >>> 0;
  return state.seededRng / 4294967296;
}

/**
 * Extracts high-frequency coalesced PointerEvents (Apple Pencil / S-Pen / Wacom 120-240Hz).
 * Falls back gracefully when getCoalescedEvents is unsupported.
 */
export function extractPointerPoints(
  e: PointerEvent,
  canvasRect: DOMRect
): StrokePoint[] {
  const nativeEvents: PointerEvent[] =
    typeof e.getCoalescedEvents === 'function'
      ? e.getCoalescedEvents()
      : [e];

  const source = nativeEvents.length > 0 ? nativeEvents : [e];
  const points: StrokePoint[] = [];

  for (let i = 0; i < source.length; i++) {
    const ev = source[i];
    points.push({
      x: ev.clientX - canvasRect.left,
      y: ev.clientY - canvasRect.top,
      pressure: typeof ev.pressure === 'number' ? ev.pressure : 0.5,
      tiltX: typeof ev.tiltX === 'number' ? ev.tiltX : 0,
      tiltY: typeof ev.tiltY === 'number' ? ev.tiltY : 0,
      twist: typeof ev.twist === 'number' ? ev.twist : 0,
      time: ev.timeStamp || performance.now(),
      pointerType: ev.pointerType || 'mouse',
    });
  }
  return points;
}

/**
 * Computes effective pressure combining hardware stylus pressure with velocity-based
 * dynamics (for mouse/touch or soft brush responsiveness) and user pressure/hardness settings.
 */
function computeEffectivePressure(
  pt: StrokePoint,
  prevPressure: number,
  velocity: number,
  brush: BrushSettings
): number {
  const isStylus = pt.pointerType === 'pen';
  const hasRealPressure =
    isStylus && pt.pressure > 0 && pt.pressure !== 0.5;

  let raw: number;
  if (hasRealPressure) {
    // Hardware stylus pressure
    raw = pt.pressure;
    // Slight velocity modulation for soft brushes (slower = slightly more ink pooling)
    if (brush.type === 'fude' || brush.type === 'watercolor') {
      const slowBoost = clamp(1 - velocity * 0.25, 0.82, 1.12);
      raw = clamp(raw * slowBoost, 0.04, 1);
    }
  } else {
    // Velocity-simulated pressure for mouse / finger / non-pressure stylus
    const speedFactor = clamp(1 - velocity / 2.2, 0.18, 1.0);
    raw = speedFactor;
  }

  // Apply hardness curve: soft nibs respond more exponentially to light pressure
  const gamma = lerp(1.55, 0.65, clamp(brush.hardness, 0, 1));
  const curved = Math.pow(clamp(raw, 0.02, 1), gamma);

  // Blend according to user's pressureStrength (0 = flat 0.65, 1 = normal, 2 = exaggerated)
  const strength = clamp(brush.pressureStrength, 0, 2);
  let shaped: number;
  if (strength <= 1) {
    shaped = lerp(0.65, curved, strength);
  } else {
    const boosted = clamp((curved - 0.35) * (1 + (strength - 1) * 0.9) + 0.35, 0.04, 1.25);
    shaped = boosted;
  }

  // Low-pass smooth filter to eliminate jitter
  const smoothFactor = isStylus ? 0.52 : 0.32;
  return lerp(prevPressure, shaped, smoothFactor);
}

/**
 * Draws a single textured stamp at (x, y) tailored to the active brush physics.
 */
function drawBrushStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  pressure: number,
  velocity: number,
  dx: number,
  dy: number,
  pt: StrokePoint,
  brush: BrushSettings,
  state: RenderState
): void {
  const r = Math.max(0.45, radius);

  if (brush.type === 'eraser') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const tiltMag = Math.hypot(pt.tiltX, pt.tiltY); // degrees, 0..90
  const tiltRatio = clamp(tiltMag / 65, 0, 1);
  const tiltAngle =
    tiltMag > 3 ? Math.atan2(pt.tiltY, pt.tiltX) : Math.atan2(dy, dx);

  if (brush.type === 'fude') {
    // Soft Calligraphy Brush: directional oval tip + bristle dry-brush (飛白) at high speed
    ctx.save();
    ctx.translate(x, y);
    const angle = tiltMag > 5 ? tiltAngle : Math.atan2(dy, dx);
    ctx.rotate(angle);

    // Dry brush (飛白) appears when moving fast with lighter pressure
    const dryFactor = clamp((velocity - 1.1) * 0.45 * (1.15 - pressure), 0, 0.72);
    const elongation = 1 + tiltRatio * 0.75 + (1 - brush.hardness) * 0.22;

    if (dryFactor > 0.08 && r > 2.2) {
      // Render individual bristle streaks for authentic Feibai effect
      const bristles = Math.min(11, Math.max(4, Math.floor(r * 0.75)));
      ctx.fillStyle = brush.color;
      for (let b = 0; b < bristles; b++) {
        if (nextRand(state) < dryFactor * 0.65) continue;
        const offset = ((b / (bristles - 1)) - 0.5) * r * 1.7;
        const br = Math.max(0.5, (r / bristles) * (1.2 + nextRand(state) * 0.9));
        ctx.globalAlpha = brush.opacity * clamp(1 - dryFactor * 0.55, 0.25, 1);
        ctx.beginPath();
        ctx.ellipse(0, offset, br * elongation, br * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = brush.color;
      ctx.globalAlpha = brush.opacity * clamp(0.75 + pressure * 0.25, 0.35, 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * elongation, r * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (brush.type === 'fountain') {
    // Chisel / Italic Fountain Pen nib: crisp 40° calligraphic angle modulated by stylus tilt
    ctx.save();
    ctx.translate(x, y);
    const nibAngle = -Math.PI / 4 + (pt.tiltX * Math.PI) / 360;
    ctx.rotate(nibAngle);
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity * clamp(0.72 + pressure * 0.28, 0.45, 1);
    const nibWidth = r * 1.55;
    const nibThickness = Math.max(0.55, r * 0.36);
    ctx.beginPath();
    ctx.ellipse(0, 0, nibWidth, nibThickness, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'brushPen') {
    // Smooth elastic brush pen (秀麗筆)
    ctx.save();
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'gelPen') {
    // Crisp uniform fine gel pen
    ctx.save();
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'pencil') {
    // Graphite pencil with procedural tooth grain & stylus tilt shading
    ctx.save();
    const shadeWidth = r * (1 + tiltRatio * 2.2);
    const grains = Math.min(18, Math.max(5, Math.floor(shadeWidth * 2.4)));
    ctx.fillStyle = brush.color;
    const baseAlpha =
      brush.opacity * clamp(0.28 + pressure * 0.55, 0.14, 0.88) * (1 - tiltRatio * 0.38);

    for (let g = 0; g < grains; g++) {
      const a = nextRand(state) * Math.PI * 2;
      const dist = Math.sqrt(nextRand(state)) * shadeWidth;
      const gx = x + Math.cos(a) * dist;
      const gy = y + Math.sin(a) * dist * (tiltRatio > 0.25 ? 0.55 : 1);
      const gr = 0.45 + nextRand(state) * 0.85;
      ctx.globalAlpha = baseAlpha * (0.45 + nextRand(state) * 0.55);
      ctx.fillRect(gx, gy, gr, gr);
    }
    ctx.restore();
    return;
  }

  if (brush.type === 'watercolor') {
    // Translucent soft wet pigment with subtle radial falloff
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.18);
    grad.addColorStop(0, brush.color);
    grad.addColorStop(0.72, brush.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = clamp(brush.opacity * 0.22 * (0.6 + pressure * 0.5), 0.03, 0.35);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export class StrokeDrawer {
  private state: RenderState;
  private brush: BrushSettings;

  constructor(brush: BrushSettings, seed = 1337) {
    this.brush = brush;
    this.state = {
      lastX: 0,
      lastY: 0,
      lastPressure: 0.4,
      lastRadius: brush.size * 0.3,
      lastTime: 0,
      distanceAcc: 0,
      seededRng: seed,
    };
  }

  private radiusForPressure(pressure: number): number {
    const base = this.brush.size * 0.5;
    if (this.brush.type === 'gelPen') {
      return Math.max(0.6, base * lerp(0.75, 1.15, pressure));
    }
    if (this.brush.type === 'fude') {
      return Math.max(0.7, base * lerp(0.14, 1.38, pressure));
    }
    if (this.brush.type === 'brushPen') {
      return Math.max(0.6, base * lerp(0.2, 1.25, pressure));
    }
    return Math.max(0.6, base * lerp(0.32, 1.18, pressure));
  }

  public begin(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    const initP = computeEffectivePressure(pt, 0.35, 0.2, this.brush);
    const r = this.radiusForPressure(initP);
    this.state.lastX = pt.x;
    this.state.lastY = pt.y;
    this.state.lastPressure = initP;
    this.state.lastRadius = r;
    this.state.lastTime = pt.time;
    this.state.distanceAcc = 0;

    drawBrushStamp(ctx, pt.x, pt.y, r, initP, 0, 1, 0, pt, this.brush, this.state);
  }

  public move(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    const dx = pt.x - this.state.lastX;
    const dy = pt.y - this.state.lastY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.25) return;

    const dt = Math.max(1, pt.time - this.state.lastTime);
    const velocity = dist / dt; // px per ms

    const targetPressure = computeEffectivePressure(
      pt,
      this.state.lastPressure,
      velocity,
      this.brush
    );
    const targetRadius = this.radiusForPressure(targetPressure);

    // Dense adaptive spacing for silky smooth curves without stamp gaps
    const avgRadius = (this.state.lastRadius + targetRadius) * 0.5;
    const spacingFactor =
      this.brush.type === 'watercolor'
        ? 0.28
        : this.brush.type === 'pencil'
          ? 0.32
          : 0.16;
    const step = Math.max(0.65, avgRadius * spacingFactor);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = lerp(this.state.lastX, pt.x, t);
      const sy = lerp(this.state.lastY, pt.y, t);
      const sp = lerp(this.state.lastPressure, targetPressure, t);
      const sr = lerp(this.state.lastRadius, targetRadius, t);

      drawBrushStamp(ctx, sx, sy, sr, sp, velocity, dx, dy, pt, this.brush, this.state);
    }

    this.state.lastX = pt.x;
    this.state.lastY = pt.y;
    this.state.lastPressure = targetPressure;
    this.state.lastRadius = targetRadius;
    this.state.lastTime = pt.time;
  }
}

/**
 * Replays an entire list of recorded strokes onto a canvas context (for undo/redo, resize, export).
 */
export function replayStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);
  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s];
    if (stroke.points.length === 0) continue;
    const drawer = new StrokeDrawer(stroke.brush, 1337 + s * 97);
    drawer.begin(ctx, stroke.points[0]);
    for (let i = 1; i < stroke.points.length; i++) {
      drawer.move(ctx, stroke.points[i]);
    }
  }
}
