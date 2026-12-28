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

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#1c1917').replace('#', '');
  if (clean.length !== 6) return [28, 25, 23];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [28, 25, 23];
  return [r, g, b];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = clamp(Math.round(r), 0, 255);
  const cg = clamp(Math.round(g), 0, 255);
  const cb = clamp(Math.round(b), 0, 255);
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

/** Builds a metallic lacquer linear gradient (金漆 / 銀漆 / 銅漆) oriented across the brush */
function createMetallicFill(
  ctx: CanvasRenderingContext2D,
  hex: string,
  radius: number,
  distanceAcc: number
): CanvasGradient {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  // Subtle shimmer shift along stroke length so light appears to catch the liquid metal
  const phase = Math.sin(distanceAcc * 0.045) * 0.16;
  const grad = ctx.createLinearGradient(-radius, -radius, radius, radius);

  if (lum < 0.22) {
    // Dark ink with metallic gold sheen (玄金閃墨)
    grad.addColorStop(0, rgbStr(r * 0.7, g * 0.7, b * 0.7));
    grad.addColorStop(clamp(0.42 + phase, 0.2, 0.75), rgbStr(r + 65, g + 52, b + 18));
    grad.addColorStop(clamp(0.55 + phase, 0.3, 0.85), rgbStr(r + 22, g + 18, b + 12));
    grad.addColorStop(1, rgbStr(r * 0.8, g * 0.8, b * 0.8));
  } else {
    // Gold, silver, copper, rose-gold metallic lacquer
    const hiR = lerp(r, 255, 0.72);
    const hiG = lerp(g, 253, 0.72);
    const hiB = lerp(b, 238, 0.65);
    const shR = r * 0.56;
    const shG = g * 0.54;
    const shB = b * 0.52;

    grad.addColorStop(0, rgbStr(shR, shG, shB));
    grad.addColorStop(clamp(0.32 + phase, 0.12, 0.55), rgbStr(r, g, b));
    grad.addColorStop(clamp(0.5 + phase, 0.25, 0.78), rgbStr(hiR, hiG, hiB));
    grad.addColorStop(clamp(0.72 + phase, 0.5, 0.92), rgbStr(r * 0.92, g * 0.9, b * 0.88));
    grad.addColorStop(1, rgbStr(shR * 1.1, shG * 1.1, shB * 1.1));
  }
  return grad;
}

/** Draws a delicate 4-point specular star glint (閃亮點) for glitter pigments */
function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  // Soft tiny halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.35);
  halo.addColorStop(0, color);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 4-point star cross
  ctx.fillStyle = color;
  ctx.beginPath();
  const arm = size;
  const waist = Math.max(0.35, size * 0.22);
  ctx.moveTo(0, -arm);
  ctx.quadraticCurveTo(waist * 0.5, -waist * 0.5, arm, 0);
  ctx.quadraticCurveTo(waist * 0.5, waist * 0.5, 0, arm);
  ctx.quadraticCurveTo(-waist * 0.5, waist * 0.5, -arm, 0);
  ctx.quadraticCurveTo(-waist * 0.5, -waist * 0.5, 0, -arm);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Adds metallic powder micro-shimmer & glitter sparkles (金蔥/銀蔥) on top of a stamp */
function renderPigmentFinishAccents(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  brush: BrushSettings,
  state: RenderState
): void {
  const finish = brush.finish ?? 'standard';
  if (finish === 'standard' || radius < 0.8) return;

  const [r, g, b] = parseHexRgb(brush.color);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const sparkleColor =
    lum < 0.22
      ? '#fae084' // warm gold glints for dark玄金閃墨
      : r > b + 20
        ? '#fffbe0' // warm champagne white-gold highlight
        : '#ffffff'; // crisp silver-white highlight
  const midFlakeColor =
    lum < 0.22
      ? '#d4a238'
      : rgbStr(lerp(r, 255, 0.52), lerp(g, 252, 0.52), lerp(b, 236, 0.45));

  ctx.save();
  if (finish === 'metallic') {
    // Subtle metallic powder luster specks
    if (nextRand(state) < 0.42) {
      const a = nextRand(state) * Math.PI * 2;
      const d = Math.sqrt(nextRand(state)) * radius * 0.76;
      ctx.fillStyle = sparkleColor;
      ctx.globalAlpha = brush.opacity * (0.28 + nextRand(state) * 0.35);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.55 + nextRand(state) * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Glitter (金蔥 / 銀蔥 / 玫金蔥): micro foil flakes + crisp specular glints
  const flakeChance = clamp(0.45 + radius * 0.04, 0.45, 0.92);
  if (nextRand(state) < flakeChance) {
    const count = Math.min(3, 1 + Math.floor(radius / 7));
    for (let i = 0; i < count; i++) {
      const a = nextRand(state) * Math.PI * 2;
      const d = Math.sqrt(nextRand(state)) * radius * 0.84;
      const fx = x + Math.cos(a) * d;
      const fy = y + Math.sin(a) * d;
      const fSize = clamp(0.65 + nextRand(state) * Math.min(1.5, radius * 0.22), 0.6, 2.2);

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(nextRand(state) * Math.PI);
      ctx.fillStyle = nextRand(state) > 0.38 ? sparkleColor : midFlakeColor;
      ctx.globalAlpha = brush.opacity * (0.55 + nextRand(state) * 0.42);
      // Diamond micro-glitter facet
      ctx.beginPath();
      ctx.moveTo(0, -fSize);
      ctx.lineTo(fSize * 0.72, 0);
      ctx.lineTo(0, fSize);
      ctx.lineTo(-fSize * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Occasional crisp 4-point star sparkle (閃亮點)
  const starChance = clamp(0.085 + radius * 0.006, 0.085, 0.22);
  if (nextRand(state) < starChance) {
    const a = nextRand(state) * Math.PI * 2;
    const d = Math.sqrt(nextRand(state)) * radius * 0.72;
    const starSize = clamp(1.7 + nextRand(state) * Math.min(2.6, radius * 0.32), 1.6, 4.4);
    drawSparkleStar(
      ctx,
      x + Math.cos(a) * d,
      y + Math.sin(a) * d,
      starSize,
      sparkleColor,
      brush.opacity * (0.78 + nextRand(state) * 0.22)
    );
  }
  ctx.restore();
}

function isCalligraphyHairBrush(type: BrushSettings['type']): boolean {
  return (
    type === 'xiaoKai' ||
    type === 'zhongKai' ||
    type === 'daKai' ||
    type === 'fude' ||
    type === 'jianhao'
  );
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
      if (isCalligraphyHairBrush(brush.type) || brush.type === 'watercolor') {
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
  const isMetallicOrGlitter =
    brush.finish === 'metallic' || brush.finish === 'glitter';

  if (isCalligraphyHairBrush(brush.type)) {
    // Authentic calligraphy brush hair simulation (小楷 / 中楷 / 大楷 / 兼毫)
    const profile =
      brush.type === 'xiaoKai'
        ? {
            bristles: 9,
            spread: 0.88,
            dryThreshold: 1.5,
            dryGain: 0.34,
            maxDry: 0.56,
            tipElong: 1.24,
            haloAlpha: 0.05,
            splitEdge: 0.24,
          }
        : brush.type === 'daKai'
          ? {
              bristles: 20,
              spread: 1.08,
              dryThreshold: 0.82,
              dryGain: 0.48,
              maxDry: 0.78,
              tipElong: 1.32,
              haloAlpha: 0.09,
              splitEdge: 0.46,
            }
          : brush.type === 'jianhao'
            ? {
                bristles: 12,
                spread: 0.93,
                dryThreshold: 1.35,
                dryGain: 0.36,
                maxDry: 0.58,
                tipElong: 1.26,
                haloAlpha: 0.06,
                splitEdge: 0.3,
              }
            : {
                // zhongKai / legacy fude
                bristles: 15,
                spread: 1.0,
                dryThreshold: 1.05,
                dryGain: 0.44,
                maxDry: 0.72,
                tipElong: 1.28,
                haloAlpha: 0.075,
                splitEdge: 0.38,
              };

    const strokeAngle = tiltMag > 8 ? tiltAngle : angle;
    const dryFactor = clamp(
      (velocity - profile.dryThreshold) * profile.dryGain * (1.15 - pressure * 0.72) +
        (1 - pressure) * 0.14 * (1 - brush.hardness),
      0,
      profile.maxDry
    );
    const elongation =
      profile.tipElong + tiltRatio * 0.62 + (1 - brush.hardness) * 0.16;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(strokeAngle);

    const fillStyle: string | CanvasGradient = isMetallicOrGlitter
      ? createMetallicFill(ctx, brush.color, r, state.distanceAcc)
      : brush.color;

    // 1. Subtle wet ink edge absorption halo at slow speed / heavy press
    if (!isMetallicOrGlitter && dryFactor < 0.18 && velocity < 0.7 && r > 3) {
      ctx.fillStyle = brush.color;
      ctx.globalAlpha = brush.opacity * profile.haloAlpha * pressure;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (elongation + 0.14), r * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Core pointed brush belly (teardrop/flame tip silhouette)
    if (dryFactor < 0.58) {
      const coreScale = clamp(1 - dryFactor * 0.82, 0.32, 0.96);
      ctx.fillStyle = fillStyle;
      ctx.globalAlpha =
        brush.opacity * clamp((0.82 + pressure * 0.18) * (1 - dryFactor * 0.45), 0.28, 1);

      const rx = r * elongation * coreScale;
      const ry = r * 0.86 * coreScale;
      ctx.beginPath();
      // Pointed brush tip at +rx, full rounded belly at -rx
      ctx.moveTo(rx * 1.08, 0);
      ctx.bezierCurveTo(rx * 0.45, -ry * 0.98, -rx * 0.65, -ry * 1.02, -rx * 0.92, 0);
      ctx.bezierCurveTo(-rx * 0.65, ry * 1.02, rx * 0.45, ry * 0.98, rx * 1.08, 0);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Individual layered bristle filaments (筆毫分絲與飛白)
    const count = Math.max(5, Math.min(profile.bristles, Math.floor(r * 1.15) + 4));
    ctx.fillStyle = fillStyle;
    for (let b = 0; b < count; b++) {
      const norm = count === 1 ? 0 : (b / (count - 1)) * 2 - 1; // -1 .. +1
      const absNorm = Math.abs(norm);

      // Outer bristles lift off first as speed increases (realistic 飛白!)
      const edgeDryChance =
        dryFactor * (0.35 + absNorm * 0.95) +
        (absNorm > 0.72 ? profile.splitEdge * (1 - pressure * 0.6) * 0.35 : 0);
      if (nextRand(state) < edgeDryChance) continue;

      // Subtle organic bristle wave along stroke distance
      const wave =
        Math.sin(state.distanceAcc * 0.06 + b * 1.9) * r * 0.06 * (0.4 + absNorm);
      const offsetY = norm * r * profile.spread * 0.96 + wave;
      const offsetX = (nextRand(state) - 0.5) * r * 0.22 - absNorm * r * 0.16;

      // Bristle thickness tapers toward outer edges
      const edgeTaper = 1 - absNorm * 0.38;
      const br = Math.max(
        0.45,
        (r / Math.max(4, count * 0.46)) * edgeTaper * (0.72 + nextRand(state) * 0.55)
      );
      const bLen = br * (elongation * 1.18 + dryFactor * 0.65);

      ctx.globalAlpha =
        brush.opacity *
        clamp(
          (0.62 + (1 - absNorm) * 0.34) * (1 - dryFactor * 0.42),
          0.18,
          0.96
        );
      ctx.beginPath();
      ctx.ellipse(offsetX, offsetY, bLen, br * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (isMetallicOrGlitter) {
      renderPigmentFinishAccents(ctx, x, y, r, brush, state);
    }
    return;
  }

  const standardFill: string | CanvasGradient = isMetallicOrGlitter
    ? createMetallicFill(ctx, brush.color, r, state.distanceAcc)
    : brush.color;

  if (brush.type === 'fountain') {
    ctx.save();
    ctx.translate(x, y);
    const nibAngle = -Math.PI / 4 + (pt.tiltX * Math.PI) / 360;
    ctx.rotate(nibAngle);
    ctx.fillStyle = standardFill;
    ctx.globalAlpha = brush.opacity * clamp(0.76 + pressure * 0.24, 0.5, 1);
    const nibWidth = r * 1.32;
    const nibThickness = Math.max(0.5, r * 0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, nibWidth, nibThickness, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (isMetallicOrGlitter) renderPigmentFinishAccents(ctx, x, y, r, brush, state);
    return;
  }

  if (brush.type === 'flatPen') {
    // Broad calligraphy / gothic chisel ribbon nib
    ctx.save();
    ctx.translate(x, y);
    const nibAngle = -Math.PI / 5 + (pt.tiltX * Math.PI) / 320;
    ctx.rotate(nibAngle);
    ctx.fillStyle = standardFill;
    ctx.globalAlpha = brush.opacity;
    const w = r * 2.1;
    const h = Math.max(0.7, r * 0.26);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    if (isMetallicOrGlitter) renderPigmentFinishAccents(ctx, x, y, r, brush, state);
    return;
  }

  if (brush.type === 'marker') {
    // Translucent chisel marker
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = standardFill;
    ctx.globalAlpha = clamp(brush.opacity * 0.28, 0.06, 0.42);
    const w = r * 1.85;
    const h = Math.max(1.2, r * 0.65);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(2, h * 0.3));
    ctx.fill();
    ctx.restore();
    if (isMetallicOrGlitter) renderPigmentFinishAccents(ctx, x, y, r, brush, state);
    return;
  }

  if (brush.type === 'brushPen' || brush.type === 'gelPen') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = standardFill;
    ctx.globalAlpha = brush.opacity;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (isMetallicOrGlitter) renderPigmentFinishAccents(ctx, x, y, r, brush, state);
    return;
  }

  if (brush.type === 'ballpoint') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = standardFill;
    ctx.globalAlpha = brush.opacity * clamp(0.55 + pressure * 0.45, 0.42, 0.96);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (isMetallicOrGlitter) renderPigmentFinishAccents(ctx, x, y, r, brush, state);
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
      case 'xiaoKai':
        return Math.max(0.5, base * lerp(0.16, 1.12, pressure));
      case 'zhongKai':
      case 'fude':
        return Math.max(0.6, base * lerp(0.18, 1.18, pressure));
      case 'daKai':
        return Math.max(0.8, base * lerp(0.2, 1.24, pressure));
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
