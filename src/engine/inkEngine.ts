import type { BrushSettings, StrokePoint, StrokeRecord } from '../types';

interface RenderState {
  lastX: number;
  lastY: number;
  lastMidX: number;
  lastMidY: number;
  hasMid: boolean;
  lastPressure: number;
  lastRadius: number;
  lastTime: number;
  smoothedVelocity: number;
  smoothedAngle: number;
  hasAngle: boolean;
  distanceAcc: number;
  seededRng: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/** Fast deterministic pseudo-random generator for reproducible textures on replay */
function nextRand(state: RenderState): number {
  state.seededRng = (state.seededRng * 1664525 + 1013904223) >>> 0;
  return state.seededRng / 4294967296;
}

/**
 * Extracts high-frequency coalesced PointerEvents (Apple Pencil / S-Pen / Wacom 120-240Hz).
 * Converts client coordinates into canvas-local logical coordinates accounting for zoom.
 */
export function extractPointerPoints(
  e: PointerEvent,
  canvasRect: DOMRect,
  zoom = 1
): StrokePoint[] {
  const nativeEvents: PointerEvent[] =
    typeof e.getCoalescedEvents === 'function'
      ? e.getCoalescedEvents()
      : [e];

  const source = nativeEvents.length > 0 ? nativeEvents : [e];
  const points: StrokePoint[] = [];
  const safeZoom = zoom > 0 ? zoom : 1;

  for (let i = 0; i < source.length; i++) {
    const ev = source[i];
    points.push({
      x: (ev.clientX - canvasRect.left) / safeZoom,
      y: (ev.clientY - canvasRect.top) / safeZoom,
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
 * Computes effective pressure combining hardware stylus pressure (with gentle landing)
 * or smooth velocity-based dynamics for mouse/touch without blobs or bumpy ripples.
 */
function computeEffectivePressure(
  pt: StrokePoint,
  prevPressure: number,
  smoothedVelocity: number,
  distanceAcc: number,
  isInitial: boolean,
  brush: BrushSettings
): number {
  const isStylus = pt.pointerType === 'pen';
  // On pointerdown, many styluses report default 0.5 or 0 before the first real pressure packet
  const hasRealStylusPressure =
    isStylus && pt.pressure > 0 && !(isInitial && pt.pressure === 0.5);

  let raw: number;
  if (isStylus) {
    if (hasRealStylusPressure) {
      raw = pt.pressure;
      // Gentle landing ramp over the first ~14px so initial pen contact doesn't splat a blob
      if (distanceAcc < 14) {
        const landingCap = lerp(0.45, 1.0, distanceAcc / 14);
        raw = Math.min(raw, Math.max(pt.pressure * 0.65, landingCap));
      }
      // Subtle velocity modulation for soft brushes
      if (brush.type === 'fude' || brush.type === 'jianhao' || brush.type === 'watercolor') {
        const slowBoost = clamp(1 - smoothedVelocity * 0.14, 0.88, 1.06);
        raw = clamp(raw * slowBoost, 0.03, 1);
      }
    } else {
      // Stylus touchdown with default 0.5 -> start light and wait for real pressure
      raw = isInitial ? 0.22 : prevPressure;
    }
  } else {
    // Mouse / touch: smooth, controlled velocity curve (avoids start/end blobs & sausage bumps)
    const normalizedSpeed = clamp((smoothedVelocity - 0.12) / 2.2, 0, 1);
    raw = lerp(0.62, 0.36, normalizedSpeed);
    if (isInitial) {
      raw = 0.46;
    }
  }

  // Apply hardness curve: soft nibs respond more exponentially to light pressure
  const gamma = lerp(1.45, 0.72, clamp(brush.hardness, 0, 1));
  const curved = Math.pow(clamp(raw, 0.02, 1), gamma);

  // Blend according to user's pressureStrength (0 = flat 0.58, 1 = normal, 2 = expressive)
  const strength = clamp(brush.pressureStrength, 0, 2);
  let shaped: number;
  if (strength <= 1) {
    shaped = lerp(0.58, curved, strength);
  } else {
    shaped = clamp(
      (curved - 0.38) * (1 + (strength - 1) * 0.75) + 0.38,
      0.04,
      1.18
    );
  }

  if (isInitial) {
    return shaped;
  }

  const smoothFactor = isStylus ? 0.44 : 0.2;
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
  angle: number,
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
  const tiltAngle = tiltMag > 4 ? Math.atan2(pt.tiltY, pt.tiltX) : angle;

  if (brush.type === 'fude' || brush.type === 'jianhao') {
    const isJianhao = brush.type === 'jianhao';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tiltMag > 6 ? tiltAngle : angle);

    const dryThreshold = isJianhao ? 1.55 : 1.15;
    const dryFactor = clamp(
      (velocity - dryThreshold) * (isJianhao ? 0.32 : 0.42) * (1.1 - pressure),
      0,
      isJianhao ? 0.48 : 0.68
    );
    const elongation =
      1 + tiltRatio * 0.65 + (1 - brush.hardness) * (isJianhao ? 0.12 : 0.18);

    if (dryFactor > 0.1 && r > 2.2) {
      const bristles = Math.min(11, Math.max(4, Math.floor(r * 0.72)));
      ctx.fillStyle = brush.color;
      for (let b = 0; b < bristles; b++) {
        if (nextRand(state) < dryFactor * 0.6) continue;
        const offset = (b / (bristles - 1) - 0.5) * r * 1.65;
        const br = Math.max(0.5, (r / bristles) * (1.2 + nextRand(state) * 0.8));
        ctx.globalAlpha = brush.opacity * clamp(1 - dryFactor * 0.5, 0.28, 1);
        ctx.beginPath();
        ctx.ellipse(0, offset, br * elongation, br * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = brush.color;
      ctx.globalAlpha = brush.opacity * clamp(0.78 + pressure * 0.22, 0.4, 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * elongation, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (brush.type === 'fountain') {
    ctx.save();
    ctx.translate(x, y);
    const nibAngle = -Math.PI / 4 + (pt.tiltX * Math.PI) / 360;
    ctx.rotate(nibAngle);
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity * clamp(0.76 + pressure * 0.24, 0.5, 1);
    const nibWidth = r * 1.32;
    const nibThickness = Math.max(0.5, r * 0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, nibWidth, nibThickness, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'flatPen') {
    // Broad calligraphy / gothic chisel ribbon nib
    ctx.save();
    ctx.translate(x, y);
    const nibAngle = -Math.PI / 5 + (pt.tiltX * Math.PI) / 320;
    ctx.rotate(nibAngle);
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity;
    const w = r * 2.1;
    const h = Math.max(0.7, r * 0.26);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    return;
  }

  if (brush.type === 'marker') {
    // Translucent chisel marker
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = clamp(brush.opacity * 0.28, 0.06, 0.42);
    const w = r * 1.85;
    const h = Math.max(1.2, r * 0.65);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(2, h * 0.3));
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'brushPen' || brush.type === 'gelPen') {
    ctx.save();
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'ballpoint') {
    ctx.save();
    ctx.fillStyle = brush.color;
    ctx.globalAlpha = brush.opacity * clamp(0.55 + pressure * 0.45, 0.42, 0.96);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (brush.type === 'pencil') {
    ctx.save();
    const shadeWidth = r * (1 + tiltRatio * 2.1);
    const grains = Math.min(18, Math.max(5, Math.floor(shadeWidth * 2.3)));
    ctx.fillStyle = brush.color;
    const baseAlpha =
      brush.opacity *
      clamp(0.28 + pressure * 0.52, 0.14, 0.86) *
      (1 - tiltRatio * 0.36);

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

  if (brush.type === 'chalk') {
    // Dusty textured chalk / charcoal
    ctx.save();
    const width = r * (1.05 + tiltRatio * 1.1);
    const specks = Math.min(26, Math.max(8, Math.floor(width * 2.1)));
    ctx.fillStyle = brush.color;
    const baseAlpha = brush.opacity * clamp(0.32 + pressure * 0.55, 0.18, 0.9);
    for (let s = 0; s < specks; s++) {
      const a = nextRand(state) * Math.PI * 2;
      const dist = Math.pow(nextRand(state), 0.6) * width;
      const gx = x + Math.cos(a) * dist;
      const gy = y + Math.sin(a) * dist;
      const gr = 0.7 + nextRand(state) * 1.6;
      ctx.globalAlpha = baseAlpha * (0.3 + nextRand(state) * 0.7);
      ctx.fillRect(gx, gy, gr, gr);
    }
    ctx.restore();
    return;
  }

  if (brush.type === 'watercolor') {
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.18);
    grad.addColorStop(0, brush.color);
    grad.addColorStop(0.72, brush.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = clamp(
      brush.opacity * 0.22 * (0.6 + pressure * 0.5),
      0.03,
      0.35
    );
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
      lastMidX: 0,
      lastMidY: 0,
      hasMid: false,
      lastPressure: 0.35,
      lastRadius: brush.size * 0.28,
      lastTime: 0,
      smoothedVelocity: 0.65,
      smoothedAngle: 0,
      hasAngle: false,
      distanceAcc: 0,
      seededRng: seed,
    };
  }

  private radiusForPressure(pressure: number): number {
    const base = this.brush.size * 0.5;
    switch (this.brush.type) {
      case 'gelPen':
      case 'ballpoint':
        return Math.max(0.5, base * lerp(0.76, 1.08, pressure));
      case 'marker':
        return Math.max(1.0, base * lerp(0.84, 1.06, pressure));
      case 'fude':
        return Math.max(0.6, base * lerp(0.18, 1.18, pressure));
      case 'jianhao':
        return Math.max(0.6, base * lerp(0.24, 1.14, pressure));
      case 'brushPen':
        return Math.max(0.55, base * lerp(0.22, 1.12, pressure));
      case 'flatPen':
        return Math.max(0.75, base * lerp(0.6, 1.08, pressure));
      default:
        return Math.max(0.55, base * lerp(0.36, 1.1, pressure));
    }
  }

  public begin(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    const initP = computeEffectivePressure(
      pt,
      0.3,
      this.state.smoothedVelocity,
      0,
      true,
      this.brush
    );
    const r = this.radiusForPressure(initP);
    this.state.lastX = pt.x;
    this.state.lastY = pt.y;
    this.state.lastMidX = pt.x;
    this.state.lastMidY = pt.y;
    this.state.hasMid = false;
    this.state.lastPressure = initP;
    this.state.lastRadius = r;
    this.state.lastTime = pt.time;
    this.state.distanceAcc = 0;

    // Gentle initial dot so touchdown never creates an oversized blob
    const initialStampRadius =
      pt.pointerType === 'pen' ? Math.max(0.6, r * 0.78) : r;
    drawBrushStamp(
      ctx,
      pt.x,
      pt.y,
      initialStampRadius,
      initP,
      0.5,
      0,
      pt,
      this.brush,
      this.state
    );
  }

  public move(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    const dx = pt.x - this.state.lastX;
    const dy = pt.y - this.state.lastY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.3) return;

    this.state.distanceAcc += dist;
    const rawDt = pt.time - this.state.lastTime;
    const dt = clamp(rawDt > 0 ? rawDt : 8, 6, 48);
    const instVel = dist / dt;

    const isStylus = pt.pointerType === 'pen';
    const velAlpha = isStylus ? 0.28 : 0.14;
    this.state.smoothedVelocity = lerp(
      this.state.smoothedVelocity,
      instVel,
      velAlpha
    );

    if (dist >= 1.2) {
      const targetAngle = Math.atan2(dy, dx);
      this.state.smoothedAngle = this.state.hasAngle
        ? lerpAngle(this.state.smoothedAngle, targetAngle, isStylus ? 0.35 : 0.22)
        : targetAngle;
      this.state.hasAngle = true;
    }

    const targetPressure = computeEffectivePressure(
      pt,
      this.state.lastPressure,
      this.state.smoothedVelocity,
      this.state.distanceAcc,
      false,
      this.brush
    );
    const rawTargetRadius = this.radiusForPressure(targetPressure);
    const targetRadius = lerp(
      this.state.lastRadius,
      rawTargetRadius,
      isStylus ? 0.55 : 0.28
    );

    // Quadratic midpoint smoothing: trace from lastMid -> (lastX, lastY) -> newMid
    const midX = (this.state.lastX + pt.x) * 0.5;
    const midY = (this.state.lastY + pt.y) * 0.5;

    const startX = this.state.hasMid ? this.state.lastMidX : this.state.lastX;
    const startY = this.state.hasMid ? this.state.lastMidY : this.state.lastY;
    const ctrlX = this.state.lastX;
    const ctrlY = this.state.lastY;

    const approxLen =
      Math.hypot(ctrlX - startX, ctrlY - startY) +
      Math.hypot(midX - ctrlX, midY - ctrlY);
    const avgRadius = (this.state.lastRadius + targetRadius) * 0.5;
    const spacingFactor =
      this.brush.type === 'watercolor'
        ? 0.28
        : this.brush.type === 'pencil' || this.brush.type === 'chalk'
          ? 0.32
          : 0.15;
    const step = Math.max(0.65, avgRadius * spacingFactor);
    const steps = Math.max(1, Math.ceil(approxLen / step));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const sx = omt * omt * startX + 2 * omt * t * ctrlX + t * t * midX;
      const sy = omt * omt * startY + 2 * omt * t * ctrlY + t * t * midY;
      const sp = lerp(this.state.lastPressure, targetPressure, t);
      const sr = lerp(this.state.lastRadius, targetRadius, t);

      drawBrushStamp(
        ctx,
        sx,
        sy,
        sr,
        sp,
        this.state.smoothedVelocity,
        this.state.smoothedAngle,
        pt,
        this.brush,
        this.state
      );
    }

    this.state.lastMidX = midX;
    this.state.lastMidY = midY;
    this.state.hasMid = true;
    this.state.lastX = pt.x;
    this.state.lastY = pt.y;
    this.state.lastPressure = targetPressure;
    this.state.lastRadius = targetRadius;
    this.state.lastTime = pt.time;
  }
}

/**
 * Replays an entire list of recorded strokes onto a canvas context (for undo/redo, resize, scroll, export).
 * Supports optional virtual scroll offset (scrollX, scrollY) with fast AABB viewport culling.
 */
export function replayStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  width: number,
  height: number,
  scrollX = 0,
  scrollY = 0
): void {
  ctx.clearRect(0, 0, width, height);
  if (strokes.length === 0) return;

  const hasScroll = scrollX !== 0 || scrollY !== 0;
  ctx.save();
  if (hasScroll) {
    ctx.translate(-scrollX, -scrollY);
  }

  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s];
    const pts = stroke.points;
    if (pts.length === 0) continue;

    // Fast AABB culling when scrolled
    if (hasScroll) {
      const margin = Math.max(24, stroke.brush.size * 2);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      if (
        maxX < scrollX - margin ||
        minX > scrollX + width + margin ||
        maxY < scrollY - margin ||
        minY > scrollY + height + margin
      ) {
        continue;
      }
    }

    const drawer = new StrokeDrawer(stroke.brush, 1337 + s * 97);
    drawer.begin(ctx, pts[0]);
    for (let i = 1; i < pts.length; i++) {
      drawer.move(ctx, pts[i]);
    }
  }

  ctx.restore();
}

/* ---------------- Stroke Eraser & Lasso Geometry Helpers ---------------- */

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

/**
 * Checks whether an eraser sweep segment (ax,ay)->(bx,by) touches a stroke.
 */
export function doesSegmentHitStroke(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  stroke: StrokeRecord,
  eraserRadius: number
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  const hitR = eraserRadius + Math.max(3, stroke.brush.size * 0.45);
  const hitRSq = hitR * hitR;

  if (pts.length === 1) {
    return distToSegmentSq(pts[0].x, pts[0].y, ax, ay, bx, by) <= hitRSq;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (segmentsIntersect(ax, ay, bx, by, p1.x, p1.y, p2.x, p2.y)) {
      return true;
    }
    if (
      distToSegmentSq(p1.x, p1.y, ax, ay, bx, by) <= hitRSq ||
      distToSegmentSq(p2.x, p2.y, ax, ay, bx, by) <= hitRSq ||
      distToSegmentSq(ax, ay, p1.x, p1.y, p2.x, p2.y) <= hitRSq ||
      distToSegmentSq(bx, by, p1.x, p1.y, p2.x, p2.y) <= hitRSq
    ) {
      return true;
    }
  }
  return false;
}

function pointInPolygon(
  x: number,
  y: number,
  polygon: Array<{ x: number; y: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks whether a lasso polygon encloses or intersects a stroke.
 */
export function doesLassoHitStroke(
  polygon: Array<{ x: number; y: number }>,
  stroke: StrokeRecord
): boolean {
  if (polygon.length < 3 || stroke.points.length === 0) return false;

  // Quick bounding-box reject
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  let sMinX = Infinity;
  let sMinY = Infinity;
  let sMaxX = -Infinity;
  let sMaxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < sMinX) sMinX = p.x;
    if (p.y < sMinY) sMinY = p.y;
    if (p.x > sMaxX) sMaxX = p.x;
    if (p.y > sMaxY) sMaxY = p.y;
  }

  if (sMaxX < minX || sMinX > maxX || sMaxY < minY || sMinY > maxY) {
    return false;
  }

  // Check if any stroke point lies inside the lasso polygon
  for (let i = 0; i < stroke.points.length; i++) {
    if (pointInPolygon(stroke.points[i].x, stroke.points[i].y, polygon)) {
      return true;
    }
  }

  return false;
}
