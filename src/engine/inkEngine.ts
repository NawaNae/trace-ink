import type {
  BrushSettings,
  PaperMaterial,
  PaperSettings,
  StrokePoint,
  StrokeRecord,
} from '../types';
import {
  getPaperGrainField,
  samplePaperHeight,
  samplePaperHeightFast,
  type PaperGrainField,
} from './paperGrain';

export interface StrokeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  valid: boolean;
}

export interface StrokeAABB {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  valid: boolean;
}

export interface StrokeDrawerOptions {
  seed?: number;
  paperMaterial?: PaperMaterial;
  paperField?: PaperGrainField;
}

export interface ReplayOptions {
  paper?: PaperSettings;
  paperMaterial?: PaperMaterial;
}

/* ==================== Math & Filter Utilities ==================== */

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic FNV-1a 32-bit hash for stroke.id -> reproducible RNG seed */
export function hashStrokeId(id: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 1337 : h;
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

/**
 * Lightweight One-Euro adaptive low-pass filter (Casiez et al.).
 * Smooths low-speed jitter while remaining lag-free on fast calligraphic flicks.
 */
class OneEuroFilter {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xPrev = 0;
  private dxPrev = 0;
  private initialized = false;

  constructor(minCutoff: number, beta: number, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  public reset(value: number): void {
    this.xPrev = value;
    this.dxPrev = 0;
    this.initialized = true;
  }

  public filter(value: number, dtSec: number): number {
    if (!this.initialized) {
      this.reset(value);
      return value;
    }
    const dt = clamp(dtSec, 0.0008, 0.15);
    const alphaD = this.smoothingFactor(dt, this.dCutoff);
    const dx = (value - this.xPrev) / dt;
    const dxHat = this.dxPrev + alphaD * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const alpha = this.smoothingFactor(dt, cutoff);
    const xHat = this.xPrev + alpha * (value - this.xPrev);
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }

  private smoothingFactor(dt: number, cutoff: number): number {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }
}

/* ==================== Spherical Tilt Extraction ==================== */

export interface SphericalTilt {
  /** Altitude in radians: pi/2 = upright, 0 = flat on paper */
  altitude: number;
  /** Azimuth in radians: [0, 2*pi) */
  azimuth: number;
  /** Normalized tilt amount = cos(altitude) in [0, 1] (0 = upright, 1 = flat) */
  tiltAmount: number;
  /** Tilt angle from vertical in degrees (0 = upright, 90 = flat) for HUD display */
  tiltDegrees: number;
}

/**
 * Extracts exact spherical tilt using W3C PointerEvents Level 3 altitudeAngle/azimuthAngle
 * with exact tan-projection fallback from tiltX/tiltY (W3C tilt2spherical spec).
 */
export function extractSphericalTilt(pt: StrokePoint): SphericalTilt {
  const hasNativeAlt =
    typeof pt.altitudeAngle === 'number' &&
    Number.isFinite(pt.altitudeAngle) &&
    pt.altitudeAngle >= 0 &&
    pt.altitudeAngle <= Math.PI * 0.5 + 1e-3;
  const hasNativeAz =
    typeof pt.azimuthAngle === 'number' && Number.isFinite(pt.azimuthAngle);

  // Use native spherical angles when they report a genuine tilt
  if (hasNativeAlt && pt.altitudeAngle! < Math.PI * 0.5 - 1e-3) {
    const alt = clamp(pt.altitudeAngle!, 0, Math.PI * 0.5);
    let az = hasNativeAz ? pt.azimuthAngle! : 0;
    az = ((az % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const tiltAmount = Math.cos(alt);
    return {
      altitude: alt,
      azimuth: az,
      tiltAmount,
      tiltDegrees: Math.round(((Math.PI * 0.5 - alt) * 180) / Math.PI),
    };
  }

  // Exact W3C tilt2spherical conversion from tiltX / tiltY (degrees)
  const tx = Number.isFinite(pt.tiltX) ? pt.tiltX : 0;
  const ty = Number.isFinite(pt.tiltY) ? pt.tiltY : 0;
  if (Math.abs(tx) < 0.05 && Math.abs(ty) < 0.05) {
    return {
      altitude: Math.PI * 0.5,
      azimuth: 0,
      tiltAmount: 0,
      tiltDegrees: 0,
    };
  }

  const txRad = (clamp(tx, -89.5, 89.5) * Math.PI) / 180;
  const tyRad = (clamp(ty, -89.5, 89.5) * Math.PI) / 180;
  const tanX = Math.tan(txRad);
  const tanY = Math.tan(tyRad);
  const alt = Math.atan2(1, Math.hypot(tanX, tanY));
  let az = Math.atan2(tanY, tanX);
  if (az < 0) az += Math.PI * 2;
  const tiltAmount = Math.cos(alt);

  return {
    altitude: alt,
    azimuth: az,
    tiltAmount,
    tiltDegrees: Math.round(((Math.PI * 0.5 - alt) * 180) / Math.PI),
  };
}

/* ==================== Pointer Event Extraction ==================== */

type PointerEventL3 = PointerEvent & {
  altitudeAngle?: number;
  azimuthAngle?: number;
};

/**
 * Extracts high-frequency coalesced PointerEvents (Apple Pencil / S-Pen / Wacom 120-240Hz)
 * with Safari 18.2+ empty-array guard and optional W3C Level 3 spherical tilt fields.
 */
export function extractPointerPoints(
  e: PointerEvent,
  canvasRect: DOMRect,
  zoom = 1
): StrokePoint[] {
  const coalesced =
    typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
  const source: PointerEvent[] =
    coalesced && coalesced.length > 0 ? coalesced : [e];

  const points: StrokePoint[] = [];
  const safeZoom = zoom > 0 ? zoom : 1;

  for (let i = 0; i < source.length; i++) {
    const ev = source[i] as PointerEventL3;
    const pt: StrokePoint = {
      x: (ev.clientX - canvasRect.left) / safeZoom,
      y: (ev.clientY - canvasRect.top) / safeZoom,
      pressure: typeof ev.pressure === 'number' ? ev.pressure : 0.5,
      tiltX: typeof ev.tiltX === 'number' ? ev.tiltX : 0,
      tiltY: typeof ev.tiltY === 'number' ? ev.tiltY : 0,
      twist: typeof ev.twist === 'number' ? ev.twist : 0,
      time: ev.timeStamp || performance.now(),
      pointerType: ev.pointerType || 'mouse',
    };
    if (typeof ev.altitudeAngle === 'number' && Number.isFinite(ev.altitudeAngle)) {
      pt.altitudeAngle = ev.altitudeAngle;
    }
    if (typeof ev.azimuthAngle === 'number' && Number.isFinite(ev.azimuthAngle)) {
      pt.azimuthAngle = ev.azimuthAngle;
    }
    points.push(pt);
  }
  return points;
}

/* ==================== Brush Profiles & Compositing ==================== */

export function isCalligraphyHairBrush(type: BrushSettings['type']): boolean {
  return (
    type === 'xiaoKai' ||
    type === 'zhongKai' ||
    type === 'daKai' ||
    type === 'fude' ||
    type === 'jianhao'
  );
}

/**
 * Single-pass compositing alpha for offscreen stroke layer -> main ink canvas.
 * Prevents 13x self-overdraw alpha compounding and honors the user's opacity slider accurately.
 */
export function getStrokeCompositeAlpha(brush: BrushSettings): number {
  if (brush.type === 'eraser') return 1;
  if (brush.type === 'watercolor') {
    return clamp(brush.opacity * 0.82, 0.08, 0.94);
  }
  if (brush.type === 'marker') {
    return clamp(brush.opacity * 0.7, 0.08, 0.9);
  }
  return clamp(brush.opacity, 0.05, 1);
}

interface CalligraphyProfile {
  bristleCount: number;
  spread: number;
  drySpeedStart: number;
  drySpeedGain: number;
  depletionRate: number;
  maxDry: number;
  baseElong: number;
  haloStrength: number;
  splitStrength: number;
  tuftLengthFactor: number;
  tuftSpring: number;
}

function getCalligraphyProfile(type: BrushSettings['type']): CalligraphyProfile {
  switch (type) {
    case 'xiaoKai':
      return {
        bristleCount: 12,
        spread: 0.88,
        drySpeedStart: 1.45,
        drySpeedGain: 0.34,
        depletionRate: 0.00022,
        maxDry: 0.62,
        baseElong: 1.08,
        haloStrength: 0.06,
        splitStrength: 0.24,
        tuftLengthFactor: 0.62,
        tuftSpring: 0.38,
      };
    case 'daKai':
      return {
        bristleCount: 18,
        spread: 1.06,
        drySpeedStart: 0.82,
        drySpeedGain: 0.46,
        depletionRate: 0.00038,
        maxDry: 0.84,
        baseElong: 1.14,
        haloStrength: 0.12,
        splitStrength: 0.5,
        tuftLengthFactor: 1.02,
        tuftSpring: 0.2,
      };
    case 'jianhao':
      return {
        bristleCount: 14,
        spread: 0.94,
        drySpeedStart: 1.25,
        drySpeedGain: 0.38,
        depletionRate: 0.00026,
        maxDry: 0.66,
        baseElong: 1.1,
        haloStrength: 0.075,
        splitStrength: 0.32,
        tuftLengthFactor: 0.74,
        tuftSpring: 0.32,
      };
    case 'zhongKai':
    case 'fude':
    default:
      return {
        bristleCount: 16,
        spread: 1.0,
        drySpeedStart: 1.02,
        drySpeedGain: 0.42,
        depletionRate: 0.00032,
        maxDry: 0.78,
        baseElong: 1.12,
        haloStrength: 0.095,
        splitStrength: 0.4,
        tuftLengthFactor: 0.86,
        tuftSpring: 0.25,
      };
  }
}

/* ==================== World-Space Pigment Finish Pass ==================== */

function hashWorldChunk(cx: number, cy: number, salt: number): () => number {
  let s = ((cx * 374761393) ^ (cy * 668265263) ^ (salt * 1442695041)) >>> 0;
  s = Math.imul(s ^ (s >>> 13), 1274126177) >>> 0;
  s = (s ^ (s >>> 16)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Applies world-space coherent metallic sheen and tasteful micro-mica / glitter glints
 * via `source-atop` onto a stroke scratch canvas.
 *
 * Completely deterministic in document coordinates (x, y), so:
 * - Zero zebra bands or stamp-boundary seams
 * - Glints are never overwritten by subsequent stamps
 * - Works identically on light, dark, and red couplet papers
 * - Pixel-for-pixel identical between live drawing and replay/export
 */
export function applyPigmentFinishPass(
  ctx: CanvasRenderingContext2D,
  brush: BrushSettings,
  paperField: PaperGrainField,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): void {
  const finish = brush.finish ?? 'standard';
  if (finish === 'standard' || brush.type === 'eraser') return;
  const w = maxX - minX;
  const h = maxY - minY;
  if (w <= 0.5 || h <= 0.5) return;

  const [r, g, b] = parseHexRgb(brush.color);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const isDarkBase = lum < 0.22;

  const hiR = isDarkBase ? Math.min(255, r + 145) : lerp(r, 255, 0.68);
  const hiG = isDarkBase ? Math.min(255, g + 114) : lerp(g, 252, 0.68);
  const hiB = isDarkBase ? Math.min(255, b + 46) : lerp(b, 232, 0.56);
  const shR = isDarkBase ? r * 0.78 : r * 0.62;
  const shG = isDarkBase ? g * 0.78 : g * 0.6;
  const shB = isDarkBase ? b * 0.8 : b * 0.56;

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';

  // 1. World-space anchored anisotropic studio-light metallic sheen
  //    Snaps gradient endpoints and stops strictly to world-space multiples of
  //    `sheenStep` (26px along diagonal unit vector) so any bounding box produces
  //    the mathematically identical pixel color (0 live-vs-replay diff!).
  const sheenPeriod = 260;
  const sheenStep = 26;
  const nx = 0.72;
  const ny = Math.sqrt(1 - nx * nx);
  const p00 = minX * nx + minY * ny;
  const p10 = maxX * nx + minY * ny;
  const p01 = minX * nx + maxY * ny;
  const p11 = maxX * nx + maxY * ny;
  const minProj = Math.floor(Math.min(p00, p10, p01, p11) / sheenStep) * sheenStep;
  const maxProj = Math.max(
    minProj + sheenStep,
    Math.ceil(Math.max(p00, p10, p01, p11) / sheenStep) * sheenStep
  );
  const steps = Math.max(1, Math.round((maxProj - minProj) / sheenStep));
  const sheenGrad = ctx.createLinearGradient(
    minProj * nx,
    minProj * ny,
    maxProj * nx,
    maxProj * ny
  );

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const proj = minProj + i * sheenStep;
    // Smooth dual-harmonic metallic reflection wave
    const wave =
      0.5 +
      0.34 * Math.sin((proj / sheenPeriod) * Math.PI * 2) +
      0.16 * Math.sin((proj / (sheenPeriod * 0.47)) * Math.PI * 2 + 1.1);
    const spec = Math.pow(clamp(wave, 0, 1), 1.65);

    if (isDarkBase) {
      // Dark obsidian ink with subtle warm burnished-gold luster (玄金閃墨)
      sheenGrad.addColorStop(
        t,
        rgbStr(lerp(r, hiR, spec * 0.42), lerp(g, hiG, spec * 0.42), lerp(b, hiB, spec * 0.36), 0.48)
      );
    } else {
      // Liquid gold / silver / bronze / rose-gold metallic lacquer
      const mixR = spec > 0.52 ? lerp(r, hiR, (spec - 0.52) / 0.48) : lerp(shR, r, spec / 0.52);
      const mixG = spec > 0.52 ? lerp(g, hiG, (spec - 0.52) / 0.48) : lerp(shG, g, spec / 0.52);
      const mixB = spec > 0.52 ? lerp(b, hiB, (spec - 0.52) / 0.48) : lerp(shB, b, spec / 0.52);
      sheenGrad.addColorStop(t, rgbStr(mixR, mixG, mixB, 0.76));
    }
  }
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(minX, minY, w, h);

  // 2. World-space deterministic micro-mica & refined glitter particles
  const sparkleColor = isDarkBase
    ? '#f6d878'
    : r > b + 20
      ? '#fff9de'
      : '#ffffff';
  const warmFacetColor = isDarkBase
    ? '#cfa03c'
    : rgbStr(lerp(r, 255, 0.45), lerp(g, 250, 0.45), lerp(b, 228, 0.38));

  const chunkSize = 48;
  const startCx = Math.floor(minX / chunkSize);
  const endCx = Math.floor(maxX / chunkSize);
  const startCy = Math.floor(minY / chunkSize);
  const endCy = Math.floor(maxY / chunkSize);
  const salt = (r * 73 + g * 151 + b * 283 + (finish === 'glitter' ? 997 : 409)) >>> 0;

  for (let cyIdx = startCy; cyIdx <= endCy; cyIdx++) {
    for (let cxIdx = startCx; cxIdx <= endCx; cxIdx++) {
      const rand = hashWorldChunk(cxIdx, cyIdx, salt);
      const baseX = cxIdx * chunkSize;
      const baseY = cyIdx * chunkSize;

      if (finish === 'metallic') {
        // Subtle metallic powder grain catching paper peaks (restrained, authentic 泥金質感)
        const dustCount = 10;
        for (let i = 0; i < dustCount; i++) {
          const px = baseX + rand() * chunkSize;
          const py = baseY + rand() * chunkSize;
          const pr = 0.4 + rand() * 0.65;
          const peak = samplePaperHeightFast(paperField, px, py);
          const alpha = (0.14 + peak * 0.24) * (0.6 + rand() * 0.5);
          ctx.fillStyle = i % 3 === 0 ? sparkleColor : warmFacetColor;
          ctx.globalAlpha = clamp(alpha, 0.08, 0.44);
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Refined glitter (金蔥 / 銀蔥): delicate micro-foil facets + sparse crisp specular pinpoints
        const flakeCount = 14;
        for (let i = 0; i < flakeCount; i++) {
          const px = baseX + rand() * chunkSize;
          const py = baseY + rand() * chunkSize;
          const angle = rand() * Math.PI;
          const fSize = 0.65 + rand() * 0.85;
          const peak = samplePaperHeightFast(paperField, px, py);
          const isBright = rand() > 0.45;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);
          ctx.fillStyle = isBright ? sparkleColor : warmFacetColor;
          ctx.globalAlpha = clamp((0.28 + peak * 0.42) * (0.65 + rand() * 0.45), 0.16, 0.78);
          ctx.beginPath();
          ctx.moveTo(0, -fSize);
          ctx.lineTo(fSize * 0.68, 0);
          ctx.lineTo(0, fSize);
          ctx.lineTo(-fSize * 0.68, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Restrained specular shimmer glint (1-2 tiny tasteful glints per 48x48 area)
        const glintCount = rand() < 0.62 ? 1 : 2;
        for (let gIdx = 0; gIdx < glintCount; gIdx++) {
          const px = baseX + rand() * chunkSize;
          const py = baseY + rand() * chunkSize;
          const arm = 1.25 + rand() * 1.1;
          const waist = Math.max(0.28, arm * 0.2);
          const rot = rand() * Math.PI * 0.5;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.globalAlpha = 0.55 + rand() * 0.35;
          ctx.fillStyle = sparkleColor;
          ctx.beginPath();
          ctx.moveTo(0, -arm);
          ctx.quadraticCurveTo(waist * 0.45, -waist * 0.45, arm, 0);
          ctx.quadraticCurveTo(waist * 0.45, waist * 0.45, 0, arm);
          ctx.quadraticCurveTo(-waist * 0.45, waist * 0.45, -arm, 0);
          ctx.quadraticCurveTo(-waist * 0.45, -waist * 0.45, 0, -arm);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  ctx.restore();
}

/* ==================== Stateful Bristle & Spline Engine ==================== */

interface BristleFilament {
  /** Normalized lateral slot across brush width [-1, +1] */
  slot: number;
  /** Persistent ink reservoir [0..1.1], depletes with arc length & speed */
  reservoir: number;
  /** Persistent width multiplier */
  thickness: number;
  /** Organic wave phase along stroke distance */
  phase: number;
  /** Longitudinal offset along bristle belly */
  longBias: number;
  /** Previous world position of this filament for continuous tracks */
  prevX: number;
  prevY: number;
  hasPrev: boolean;
}

interface ControlNode {
  x: number;
  y: number;
  pressure: number;
  radius: number;
  velocity: number;
  tiltAmount: number;
  azCos: number;
  azSin: number;
  twistCos: number;
  twistSin: number;
  time: number;
}

interface VelSample {
  x: number;
  y: number;
  time: number;
}

/**
 * Centripetal Catmull-Rom spline evaluator (alpha = 0.5, Yuksel et al.).
 * Mathematically guarantees zero cusps and zero self-intersecting loops on sharp turns.
 */
function evalCentripetalCatmullRom(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  u: number
): [number, number] {
  const d01 = Math.max(1e-4, Math.hypot(p1x - p0x, p1y - p0y));
  const d12 = Math.max(1e-4, Math.hypot(p2x - p1x, p2y - p1y));
  const d23 = Math.max(1e-4, Math.hypot(p3x - p2x, p3y - p2y));

  const t0 = 0;
  const t1 = t0 + Math.sqrt(d01);
  const t2 = t1 + Math.sqrt(d12);
  const t3 = t2 + Math.sqrt(d23);

  const t = t1 + (t2 - t1) * u;

  const a1x = ((t1 - t) / (t1 - t0)) * p0x + ((t - t0) / (t1 - t0)) * p1x;
  const a1y = ((t1 - t) / (t1 - t0)) * p0y + ((t - t0) / (t1 - t0)) * p1y;

  const a2x = ((t2 - t) / (t2 - t1)) * p1x + ((t - t1) / (t2 - t1)) * p2x;
  const a2y = ((t2 - t) / (t2 - t1)) * p1y + ((t - t1) / (t2 - t1)) * p2y;

  const a3x = ((t3 - t) / (t3 - t2)) * p2x + ((t - t2) / (t3 - t2)) * p3x;
  const a3y = ((t3 - t) / (t3 - t2)) * p2y + ((t - t2) / (t3 - t2)) * p3y;

  const b1x = ((t2 - t) / (t2 - t0)) * a1x + ((t - t0) / (t2 - t0)) * a2x;
  const b1y = ((t2 - t) / (t2 - t0)) * a1y + ((t - t0) / (t2 - t0)) * a2y;

  const b2x = ((t3 - t) / (t3 - t1)) * a2x + ((t - t1) / (t3 - t1)) * a3x;
  const b2y = ((t3 - t) / (t3 - t1)) * a2y + ((t - t1) / (t3 - t1)) * a3y;

  const cx = ((t2 - t) / (t2 - t1)) * b1x + ((t - t1) / (t2 - t1)) * b2x;
  const cy = ((t2 - t) / (t2 - t1)) * b1y + ((t - t1) / (t2 - t1)) * b2y;
  return [cx, cy];
}

const COMMIT_DIST = 2.6; // CSS px before committing deferred initial stroke
const DWELL_COMMIT_MS = 75; // ms dwell before committing intentional 頓筆

export class StrokeDrawer {
  private readonly brush: BrushSettings;
  private readonly paperField: PaperGrainField;
  private readonly baseRgb: [number, number, number];
  private readonly baseLum: number;
  private readonly isCalligraphy: boolean;
  private readonly calligraphyProfile: CalligraphyProfile | null;

  private rngState: number;
  private committed = false;
  private isDwellEntry = false;
  private pendingPoints: StrokePoint[] = [];

  // Input & signal filters
  private xFilter: OneEuroFilter;
  private yFilter: OneEuroFilter;
  private pressureFilter: OneEuroFilter;
  private tiltFilter: OneEuroFilter;
  private azCosFilter: OneEuroFilter;
  private azSinFilter: OneEuroFilter;
  private twistCosFilter: OneEuroFilter;
  private twistSinFilter: OneEuroFilter;

  // Sliding velocity window & pressure dynamics
  private velWindow: VelSample[] = [];
  private smoothedVelocity = 0.45;
  private lastSampleTime = 0;
  private lastEffectivePressure = 0.35;
  private hasVariableStylusPressure = false;
  private seenStylusPressure: number | null = null;
  private isStylus = false;

  // Catmull-Rom 4-node sliding control buffer & carry-over arc-length remainder
  private nodes: ControlNode[] = [];
  private distanceAcc = 0;
  private distanceRemainder = 0;

  // 2D Virtual Bristle Spring-Lag State (MoXi / Inkscape tuft physics)
  private tipX = 0;
  private tipY = 0;
  private tipInitialized = false;
  private smoothTanCos = 1;
  private smoothTanSin = 0;
  private hasTangent = false;

  // Persistent multi-bristle filament bundle
  private bristles: BristleFilament[] = [];

  // Expanding document-space bounding box for dirty-rect compositing
  private bounds: StrokeBounds = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    valid: false,
  };

  constructor(brush: BrushSettings, seedOrOptions?: number | StrokeDrawerOptions) {
    this.brush = brush;
    const opts: StrokeDrawerOptions =
      typeof seedOrOptions === 'number' ? { seed: seedOrOptions } : (seedOrOptions ?? {});
    this.rngState = (opts.seed ?? 1337) >>> 0 || 1337;
    this.paperField =
      opts.paperField ?? getPaperGrainField(opts.paperMaterial ?? 'xuan');

    this.baseRgb = parseHexRgb(brush.color);
    this.baseLum =
      (0.2126 * this.baseRgb[0] + 0.7152 * this.baseRgb[1] + 0.0722 * this.baseRgb[2]) / 255;
    this.isCalligraphy = isCalligraphyHairBrush(brush.type);
    this.calligraphyProfile = this.isCalligraphy
      ? getCalligraphyProfile(brush.type)
      : null;

    // One-Euro filters tuned for responsive calligraphy without micro-jitter
    this.xFilter = new OneEuroFilter(2.6, 0.035, 1.0);
    this.yFilter = new OneEuroFilter(2.6, 0.035, 1.0);
    this.pressureFilter = new OneEuroFilter(1.4, 0.01, 1.0);
    this.tiltFilter = new OneEuroFilter(1.6, 0.012, 1.0);
    this.azCosFilter = new OneEuroFilter(1.5, 0.01, 1.0);
    this.azSinFilter = new OneEuroFilter(1.5, 0.01, 1.0);
    this.twistCosFilter = new OneEuroFilter(1.8, 0.01, 1.0);
    this.twistSinFilter = new OneEuroFilter(1.8, 0.01, 1.0);

    if (this.calligraphyProfile) {
      this.initBristles(this.calligraphyProfile);
    }
  }

  public getBounds(): StrokeBounds {
    return this.bounds;
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private expandBounds(x: number, y: number, pad: number): void {
    const p = Math.max(2, pad);
    if (x - p < this.bounds.minX) this.bounds.minX = x - p;
    if (y - p < this.bounds.minY) this.bounds.minY = y - p;
    if (x + p > this.bounds.maxX) this.bounds.maxX = x + p;
    if (y + p > this.bounds.maxY) this.bounds.maxY = y + p;
    this.bounds.valid = true;
  }

  private initBristles(profile: CalligraphyProfile): void {
    const count = profile.bristleCount;
    this.bristles = [];
    for (let i = 0; i < count; i++) {
      const baseSlot = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const jitter = (this.nextRand() - 0.5) * (1.2 / Math.max(4, count));
      const slot = clamp(baseSlot + jitter, -1, 1);
      const absSlot = Math.abs(slot);
      // Outer hairs naturally carry slightly less ink than the core reservoir ("short-changing")
      const initReservoir =
        clamp(1.06 - absSlot * 0.22 + (this.nextRand() - 0.5) * 0.16, 0.62, 1.12);
      const thickness = (1 - absSlot * 0.34) * (0.78 + this.nextRand() * 0.44);
      this.bristles.push({
        slot,
        reservoir: initReservoir,
        thickness,
        phase: this.nextRand() * Math.PI * 2,
        longBias: (this.nextRand() - 0.5) * 0.28 - absSlot * 0.2,
        prevX: 0,
        prevY: 0,
        hasPrev: false,
      });
    }
  }

  /**
   * Decoupled conical-tuft pressure -> contact radius mapping.
   * Sub-linear p^0.65 matches real conical hair-brush flattening physics.
   */
  private radiusForPressure(pressure: number): number {
    const base = this.brush.size * 0.5;
    const p = clamp(pressure, 0.02, 1.25);
    const coneP = Math.pow(p, 0.65);

    switch (this.brush.type) {
      case 'gelPen':
      case 'ballpoint':
        return Math.max(0.45, base * lerp(0.76, 1.08, p));
      case 'marker':
        return Math.max(1.0, base * lerp(0.86, 1.06, p));
      case 'xiaoKai':
        return Math.max(0.45, base * lerp(0.14, 1.14, coneP));
      case 'zhongKai':
      case 'fude':
        return Math.max(0.55, base * lerp(0.15, 1.2, coneP));
      case 'daKai':
        return Math.max(0.75, base * lerp(0.17, 1.26, coneP));
      case 'jianhao':
        return Math.max(0.55, base * lerp(0.2, 1.16, coneP));
      case 'brushPen':
        return Math.max(0.5, base * lerp(0.16, 1.15, coneP));
      case 'flatPen':
        return Math.max(0.75, base * lerp(0.64, 1.08, p));
      case 'fountain':
        return Math.max(0.5, base * lerp(0.54, 1.12, p));
      case 'watercolor':
        return Math.max(1.0, base * lerp(0.42, 1.18, coneP));
      case 'eraser':
        return Math.max(1.0, base * lerp(0.72, 1.08, p));
      default:
        return Math.max(0.55, base * lerp(0.38, 1.12, p));
    }
  }

  /**
   * Sliding time/distance velocity estimator (immune to coalesced 0-2ms packet dt glitches
   * and immune to micro-move dropping).
   */
  private pushVelocitySample(x: number, y: number, time: number): number {
    const safeTime =
      this.velWindow.length > 0 && time <= this.velWindow[this.velWindow.length - 1].time
        ? this.velWindow[this.velWindow.length - 1].time + 0.5
        : time;

    this.velWindow.push({ x, y, time: safeTime });

    // Keep samples within ~28ms sliding window (always preserving at least 2 samples)
    const windowMs = 28;
    while (
      this.velWindow.length > 2 &&
      safeTime - this.velWindow[1].time > windowMs
    ) {
      this.velWindow.shift();
    }
    if (this.velWindow.length > 18) {
      this.velWindow.shift();
    }

    if (this.velWindow.length < 2) {
      return this.smoothedVelocity;
    }

    let totalDist = 0;
    for (let i = 1; i < this.velWindow.length; i++) {
      totalDist += Math.hypot(
        this.velWindow[i].x - this.velWindow[i - 1].x,
        this.velWindow[i].y - this.velWindow[i - 1].y
      );
    }
    const spanMs = Math.max(
      4,
      this.velWindow[this.velWindow.length - 1].time - this.velWindow[0].time
    );
    const instVel = clamp(totalDist / spanMs, 0, 8.5);

    // Framerate-independent exponential smoothing (tau ~ 24ms stylus, 42ms mouse)
    const dt = Math.max(1, safeTime - (this.lastSampleTime || safeTime - 8));
    const tau = this.isStylus ? 24 : 42;
    const alpha = 1 - Math.exp(-dt / tau);
    this.smoothedVelocity = lerp(this.smoothedVelocity, instVel, alpha);
    return this.smoothedVelocity;
  }

  private trackStylusPressureCapability(pt: StrokePoint): void {
    if (pt.pointerType !== 'pen') return;
    const p = pt.pressure;
    if (p > 0.001 && Math.abs(p - 0.5) > 0.002 && Math.abs(p - 1) > 0.002) {
      this.hasVariableStylusPressure = true;
    } else if (
      this.seenStylusPressure !== null &&
      Math.abs(p - this.seenStylusPressure) > 0.005 &&
      p > 0.001
    ) {
      this.hasVariableStylusPressure = true;
    }
    if (p > 0.001) {
      this.seenStylusPressure = p;
    }
  }

  /**
   * Computes shaped pressure with dead-zone removal, hardness gamma curve,
   * One-Euro smoothing, and velocity+acceleration fallback for mouse/touch.
   */
  private computePressure(
    pt: StrokePoint,
    velocity: number,
    dtSec: number,
    isInitial: boolean,
    initialOverrideRaw?: number
  ): number {
    this.trackStylusPressureCapability(pt);

    const useRealStylus =
      pt.pointerType === 'pen' &&
      (this.hasVariableStylusPressure ||
        (pt.pressure > 0.001 && !(isInitial && Math.abs(pt.pressure - 0.5) < 0.002)));

    let raw: number;
    if (initialOverrideRaw !== undefined) {
      raw = initialOverrideRaw;
    } else if (useRealStylus) {
      // Strip hardware activation dead-zone (~0.015) and renormalize
      const deadZone = 0.015;
      const norm = clamp((pt.pressure - deadZone) / (1 - deadZone), 0.02, 1);
      // Soft initial contact spike damping over first ~12px on fast starts
      if (!this.isDwellEntry && this.distanceAcc < 12) {
        const cap = lerp(0.52, 1.0, smoothstep(0, 12, this.distanceAcc));
        raw = Math.min(norm, Math.max(norm * 0.68, cap));
      } else {
        raw = norm;
      }
      // Subtle organic slow-dwell ink weight for soft brushes
      if (this.isCalligraphy || this.brush.type === 'watercolor') {
        const slowWeight = lerp(1.06, 0.92, smoothstep(0.15, 2.2, velocity));
        raw = clamp(raw * slowWeight, 0.02, 1);
      }
    } else {
      // Upgraded velocity + acceleration-limited simulated pressure for mouse / touch
      // Wide speed curve keeps fast calligraphy strokes expressive without starving to blank hairlines
      const speedNorm = smoothstep(0.12, 2.8, velocity);
      const targetSim = lerp(0.78, 0.32, speedNorm);
      if (isInitial) {
        raw = this.isDwellEntry ? 0.58 : 0.44;
      } else {
        // Acceleration limiter prevents sudden corner blobs when speed drops instantaneously
        const maxDelta = clamp(dtSec * 2.8, 0.012, 0.09);
        const diff = targetSim - this.lastEffectivePressure;
        raw = this.lastEffectivePressure + clamp(diff, -maxDelta, maxDelta);
      }
    }

    // Smooth raw signal through One-Euro filter
    const filteredRaw = isInitial
      ? (this.pressureFilter.reset(raw), raw)
      : clamp(this.pressureFilter.filter(raw, dtSec), 0.02, 1);

    // Hardness curve: soft brushes use higher gamma (~1.48) for fine light-touch control
    const gamma = lerp(1.48, 0.78, clamp(this.brush.hardness, 0, 1));
    const curved = Math.pow(filteredRaw, gamma);

    // Blend according to user's pressureStrength (0 = flat, 1 = standard, 2 = expressive)
    const strength = clamp(this.brush.pressureStrength, 0, 2);
    let shaped: number;
    if (strength <= 1) {
      shaped = lerp(0.6, curved, strength);
    } else {
      shaped = clamp(
        (curved - 0.36) * (1 + (strength - 1) * 0.72) + 0.36,
        0.03,
        1.18
      );
    }

    this.lastEffectivePressure = shaped;
    return shaped;
  }

  /* ==================== Public Lifecycle: begin -> move -> end ==================== */

  public begin(_ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    this.isStylus = pt.pointerType === 'pen';
    // Tune position One-Euro cutoff slightly crisper for stylus vs mouse
    if (this.isStylus) {
      this.xFilter = new OneEuroFilter(3.0, 0.045, 1.0);
      this.yFilter = new OneEuroFilter(3.0, 0.045, 1.0);
    } else {
      this.xFilter = new OneEuroFilter(2.2, 0.028, 1.0);
      this.yFilter = new OneEuroFilter(2.2, 0.028, 1.0);
    }

    this.committed = false;
    this.isDwellEntry = false;
    this.pendingPoints = [pt];
    this.velWindow = [{ x: pt.x, y: pt.y, time: pt.time }];
    this.lastSampleTime = pt.time;
    this.smoothedVelocity = 0.45;
    this.distanceAcc = 0;
    this.distanceRemainder = 0;
    this.nodes = [];
    this.tipInitialized = false;
    this.hasTangent = false;
    this.trackStylusPressureCapability(pt);
    // Defer all drawing until movement establishes direction OR dwell >= 75ms OR end()
  }

  public move(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    if (!this.committed) {
      this.pendingPoints.push(pt);
      this.trackStylusPressureCapability(pt);
      this.pushVelocitySample(pt.x, pt.y, pt.time);
      this.lastSampleTime = pt.time;

      const p0 = this.pendingPoints[0];
      const disp = Math.hypot(pt.x - p0.x, pt.y - p0.y);
      const elapsed = Math.max(0, pt.time - p0.time);

      if (disp >= COMMIT_DIST || elapsed >= DWELL_COMMIT_MS) {
        this.commitPending(ctx, false);
      }
      return;
    }

    this.processCommittedPoint(ctx, pt);
  }

  public end(ctx: CanvasRenderingContext2D): void {
    if (!this.committed) {
      if (this.pendingPoints.length > 0) {
        this.commitPending(ctx, true);
      }
      return;
    }

    // Flush the final segment P1 -> P2 of the Catmull-Rom buffer so strokes NEVER truncate early!
    if (this.nodes.length >= 2) {
      const n = this.nodes.length;
      const p1 = this.nodes[n - 2];
      const p2 = this.nodes[n - 1];
      const p0 = n >= 3 ? this.nodes[n - 3] : this.mirrorNode(p1, p2);
      const p3 = this.mirrorNode(p2, p1);

      const shouldFlickTaper =
        (this.isCalligraphy || this.brush.type === 'brushPen') &&
        p2.velocity > 0.34 &&
        this.distanceAcc > Math.max(6, this.brush.size * 0.65);

      if (shouldFlickTaper) {
        // Gentle release taper into the true last point
        const taperedP2: ControlNode = {
          ...p2,
          pressure: p2.pressure * 0.72,
          radius: Math.max(0.4, p2.radius * 0.72),
        };
        this.renderCatmullSegment(ctx, p0, p1, taperedP2, p3);

        // Short velocity-coupled calligraphic flick tail (出鋒 / 鉤 / 挑)
        const tailLen = clamp(
          (p2.velocity - 0.32) * this.brush.size * 0.32,
          1.2,
          Math.min(this.brush.size * 0.68, 11.5)
        );
        const dirCos = this.hasTangent ? this.smoothTanCos : Math.cos(Math.atan2(p2.y - p1.y, p2.x - p1.x));
        const dirSin = this.hasTangent ? this.smoothTanSin : Math.sin(Math.atan2(p2.y - p1.y, p2.x - p1.x));
        const tailEnd: ControlNode = {
          ...taperedP2,
          x: taperedP2.x + dirCos * tailLen,
          y: taperedP2.y + dirSin * tailLen,
          pressure: Math.max(0.04, taperedP2.pressure * 0.14),
          radius: Math.max(0.32, taperedP2.radius * 0.14),
          velocity: p2.velocity * 1.15,
        };
        const tailP3 = this.mirrorNode(tailEnd, taperedP2);
        this.renderCatmullSegment(ctx, p1, taperedP2, tailEnd, tailP3);
      } else {
        // Clean deliberate finish (回鋒 / 頓收 or hard pen stop)
        this.renderCatmullSegment(ctx, p0, p1, p2, p3);
      }
    }
  }

  private mirrorNode(anchor: ControlNode, other: ControlNode): ControlNode {
    return {
      ...anchor,
      x: anchor.x * 2 - other.x,
      y: anchor.y * 2 - other.y,
    };
  }

  /**
   * Retroactively computes true entry tangent t0, seeds virtual brush tip & filters,
   * and smoothly renders P0 -> Pk in one coherent pass (eliminating start bulges & beaks).
   */
  private commitPending(ctx: CanvasRenderingContext2D, isEndOfStroke: boolean): void {
    const pts = this.pendingPoints;
    if (pts.length === 0) return;

    const p0 = pts[0];
    let anchor = pts[pts.length - 1];
    let maxDisp = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - p0.x, pts[i].y - p0.y);
      if (d > maxDisp) {
        maxDisp = d;
        anchor = pts[i];
      }
    }

    const elapsed = Math.max(0, pts[pts.length - 1].time - p0.time);
    this.isDwellEntry = isEndOfStroke || (elapsed >= 65 && maxDisp < 4.5);

    // Extract initial spherical tilt from the most informative pending sample
    let tilt = extractSphericalTilt(anchor);
    if (tilt.tiltAmount < 0.02) {
      tilt = extractSphericalTilt(p0);
    }

    // Compute true entry tangent t0 (NEVER hardcoded angle=0!)
    let entryAngle: number;
    if (maxDisp >= 1.0) {
      entryAngle = Math.atan2(anchor.y - p0.y, anchor.x - p0.x);
    } else if (tilt.tiltAmount > 0.14) {
      entryAngle = tilt.azimuth;
    } else {
      // Authentic 45° calligraphy entry head (頓筆 / 點)
      entryAngle = Math.PI * 0.25;
    }

    this.smoothTanCos = Math.cos(entryAngle);
    this.smoothTanSin = Math.sin(entryAngle);
    this.hasTangent = true;

    // Resolve initial raw pressure cleanly (handles iPadOS Safari pressure=0 on pointerdown!)
    let seedRawPressure: number | undefined;
    if (this.isStylus) {
      let validP = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i].pressure;
        if (p > 0.005 && (this.hasVariableStylusPressure || Math.abs(p - 0.5) > 0.002)) {
          validP = p;
          break;
        }
      }
      if (validP > 0) {
        // Gentle impact-spike debounce on fast starts; full press allowed on slow dwell
        seedRawPressure = this.isDwellEntry
          ? clamp(validP, 0.12, 0.92)
          : clamp(Math.min(validP, 0.34 + validP * 0.42), 0.08, 0.68);
      } else {
        // Safari pressure=0 quick tap or non-pressure stylus
        seedRawPressure = this.isDwellEntry ? 0.34 : 0.26;
      }
    } else {
      seedRawPressure = this.isDwellEntry ? 0.56 : 0.4;
    }

    // Reset all filters cleanly at P0
    this.xFilter.reset(p0.x);
    this.yFilter.reset(p0.y);
    this.tiltFilter.reset(tilt.tiltAmount);
    const azC = tilt.tiltAmount > 0.02 ? Math.cos(tilt.azimuth) : this.smoothTanCos;
    const azS = tilt.tiltAmount > 0.02 ? Math.sin(tilt.azimuth) : this.smoothTanSin;
    this.azCosFilter.reset(azC);
    this.azSinFilter.reset(azS);
    const twRad = ((p0.twist || 0) * Math.PI) / 180;
    this.twistCosFilter.reset(Math.cos(twRad));
    this.twistSinFilter.reset(Math.sin(twRad));

    // Seed initial velocity from pending displacement / time and reset velWindow
    // before replaying pendingPoints[1..k] so timestamps stay strictly monotonic
    const initVel =
      maxDisp >= 1.0 && elapsed > 0
        ? clamp(maxDisp / Math.max(6, elapsed), 0.15, 3.0)
        : 0.22;
    this.smoothedVelocity = initVel;
    this.velWindow = [{ x: p0.x, y: p0.y, time: p0.time }];
    this.lastSampleTime = p0.time;

    const initP = this.computePressure(p0, initVel, 0.008, true, seedRawPressure);
    const initR = this.radiusForPressure(initP);

    // Seed 2D virtual bristle tip trailing cleanly behind P0 along -t0 (zero fishhook!)
    const initLag = Math.min(initR * 0.32, 3.0);
    this.tipX = p0.x - this.smoothTanCos * initLag;
    this.tipY = p0.y - this.smoothTanSin * initLag;
    this.tipInitialized = true;

    this.committed = true;

    // Pure tap dot (點) with negligible motion -> render clean rounded/calligraphic dot
    if (isEndOfStroke && maxDisp < 1.1) {
      const dotR = this.brush.type === 'eraser' ? initR : Math.max(0.55, initR * 0.88);
      this.stampAt(
        ctx,
        p0.x,
        p0.y,
        dotR,
        initP,
        0.18,
        tilt.tiltAmount,
        azC,
        azS,
        Math.cos(twRad),
        Math.sin(twRad),
        0,
        true
      );
      this.pendingPoints = [];
      return;
    }

    // Seed first Catmull-Rom node at P0 and stamp entry start smoothly
    const node0: ControlNode = {
      x: p0.x,
      y: p0.y,
      pressure: initP,
      radius: initR,
      velocity: initVel,
      tiltAmount: tilt.tiltAmount,
      azCos: azC,
      azSin: azS,
      twistCos: Math.cos(twRad),
      twistSin: Math.sin(twRad),
      time: p0.time,
    };
    this.nodes.push(node0);

    // Stamp the clean entry head at P0 (tapered on fast entry, fuller on dwell 頓筆)
    const entryScale = this.computeEntryTaperScale(0);
    this.stampAt(
      ctx,
      node0.x,
      node0.y,
      Math.max(0.4, node0.radius * entryScale),
      node0.pressure,
      node0.velocity,
      node0.tiltAmount,
      node0.azCos,
      node0.azSin,
      node0.twistCos,
      node0.twistSin,
      0,
      false
    );

    // Retroactively replay buffered points P1..Pk through the smooth spline pipeline
    for (let i = 1; i < pts.length; i++) {
      this.processCommittedPoint(ctx, pts[i]);
    }
    this.pendingPoints = [];

    if (isEndOfStroke) {
      this.end(ctx);
    }
  }

  private processCommittedPoint(ctx: CanvasRenderingContext2D, pt: StrokePoint): void {
    const dtMs = Math.max(0.5, pt.time - this.lastSampleTime);
    const dtSec = dtMs * 0.001;
    const velocity = this.pushVelocitySample(pt.x, pt.y, pt.time);
    this.lastSampleTime = pt.time;

    const fx = this.xFilter.filter(pt.x, dtSec);
    const fy = this.yFilter.filter(pt.y, dtSec);

    const lastNode = this.nodes[this.nodes.length - 1];
    const dist = Math.hypot(fx - lastNode.x, fy - lastNode.y);

    // Ignore exact duplicate coordinates after updating velocity window (no dt corruption!)
    if (dist < 0.25) return;

    const pressure = this.computePressure(pt, velocity, dtSec, false);
    const radius = this.radiusForPressure(pressure);

    // Smooth spherical tilt + unit-vector azimuth (zero 0 <-> 2pi wrap snap!)
    const tilt = extractSphericalTilt(pt);
    const smoothTilt = clamp(this.tiltFilter.filter(tilt.tiltAmount, dtSec), 0, 1);

    let azC = lastNode.azCos;
    let azS = lastNode.azSin;
    if (tilt.tiltAmount > 0.04) {
      const rawC = Math.cos(tilt.azimuth);
      const rawS = Math.sin(tilt.azimuth);
      azC = this.azCosFilter.filter(rawC, dtSec);
      azS = this.azSinFilter.filter(rawS, dtSec);
      const len = Math.hypot(azC, azS);
      if (len > 1e-4) {
        azC /= len;
        azS /= len;
      } else {
        azC = lastNode.azCos;
        azS = lastNode.azSin;
      }
    }

    const twRad = ((pt.twist || 0) * Math.PI) / 180;
    let twC = this.twistCosFilter.filter(Math.cos(twRad), dtSec);
    let twS = this.twistSinFilter.filter(Math.sin(twRad), dtSec);
    const twLen = Math.hypot(twC, twS);
    if (twLen > 1e-4) {
      twC /= twLen;
      twS /= twLen;
    } else {
      twC = lastNode.twistCos;
      twS = lastNode.twistSin;
    }

    const nextNode: ControlNode = {
      x: fx,
      y: fy,
      pressure,
      radius,
      velocity,
      tiltAmount: smoothTilt,
      azCos: azC,
      azSin: azS,
      twistCos: twC,
      twistSin: twS,
      time: pt.time,
    };

    this.nodes.push(nextNode);

    // Once we have 3+ nodes, render the smooth segment P1 -> P2 using [P0, P1, P2, P3]
    if (this.nodes.length === 3) {
      const p1 = this.nodes[0];
      const p2 = this.nodes[1];
      const p3 = this.nodes[2];
      const p0 = this.mirrorNode(p1, p2);
      this.renderCatmullSegment(ctx, p0, p1, p2, p3);
    } else if (this.nodes.length >= 4) {
      const n = this.nodes.length;
      this.renderCatmullSegment(
        ctx,
        this.nodes[n - 4],
        this.nodes[n - 3],
        this.nodes[n - 2],
        this.nodes[n - 1]
      );
      // Keep only the trailing 4 control nodes
      if (this.nodes.length > 4) {
        this.nodes.shift();
      }
    }
  }

  private computeEntryTaperScale(dist: number): number {
    if (this.isDwellEntry || this.brush.type === 'eraser') return 1;
    const isSoft = this.isCalligraphy || this.brush.type === 'brushPen';
    const dRamp = clamp(this.brush.size * (isSoft ? 0.62 : 0.35), 3.0, 15.0);
    if (dist >= dRamp) return 1;
    const minScale = isSoft ? 0.44 : 0.74;
    return lerp(minScale, 1.0, smoothstep(0, dRamp, dist));
  }

  private spacingForRadius(r: number): number {
    if (this.brush.type === 'pencil' || this.brush.type === 'chalk') {
      return Math.max(0.55, Math.min(r * 0.2, 3.0));
    }
    if (this.brush.type === 'watercolor') {
      return Math.max(0.55, Math.min(r * 0.14, 2.8));
    }
    // <= 11% of radius -> silky smooth continuous strokes with zero beads or scallops
    return Math.max(0.45, Math.min(r * 0.105, 2.1));
  }

  /**
   * Arc-length parameterized Centripetal Catmull-Rom stepping with persistent carry-over
   * `distanceRemainder` and continuous per-step interpolation of all brush physics state.
   */
  private renderCatmullSegment(
    ctx: CanvasRenderingContext2D,
    p0: ControlNode,
    p1: ControlNode,
    p2: ControlNode,
    p3: ControlNode
  ): void {
    const chordLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (chordLen < 0.05) return;

    const subSteps = clamp(Math.ceil(chordLen / 1.4), 4, 36);
    let prevX = p1.x;
    let prevY = p1.y;
    let prevU = 0;

    for (let s = 1; s <= subSteps; s++) {
      const u = s / subSteps;
      const [cx, cy] = evalCentripetalCatmullRom(
        p0.x,
        p0.y,
        p1.x,
        p1.y,
        p2.x,
        p2.y,
        p3.x,
        p3.y,
        u
      );
      const segDx = cx - prevX;
      const segDy = cy - prevY;
      const segLen = Math.hypot(segDx, segDy);
      if (segLen < 1e-5) {
        prevU = u;
        continue;
      }

      let traveled = 0;
      while (true) {
        // Estimate local radius for adaptive spacing
        const estU = lerp(prevU, u, clamp(traveled / segLen, 0, 1));
        const estR = lerp(p1.radius, p2.radius, estU) * this.computeEntryTaperScale(this.distanceAcc);
        const step = this.spacingForRadius(estR);
        const needed = step - this.distanceRemainder;

        if (traveled + needed > segLen) {
          this.distanceRemainder += segLen - traveled;
          break;
        }

        traveled += needed;
        this.distanceRemainder = 0;
        this.distanceAcc += step;

        const frac = traveled / segLen;
        const sx = prevX + segDx * frac;
        const sy = prevY + segDy * frac;
        const su = lerp(prevU, u, frac);

        // Smooth tangent update from curve sub-chord
        const tanC = segDx / segLen;
        const tanS = segDy / segLen;
        if (!this.hasTangent) {
          this.smoothTanCos = tanC;
          this.smoothTanSin = tanS;
          this.hasTangent = true;
        } else {
          const blend = clamp(step / Math.max(2.5, estR * 0.9), 0.12, 0.55);
          let nc = lerp(this.smoothTanCos, tanC, blend);
          let ns = lerp(this.smoothTanSin, tanS, blend);
          const nLen = Math.hypot(nc, ns);
          if (nLen > 1e-4) {
            nc /= nLen;
            ns /= nLen;
          } else {
            nc = tanC;
            ns = tanS;
          }
          this.smoothTanCos = nc;
          this.smoothTanSin = ns;
        }

        // Per-step interpolation of EVERY physical variable
        const sp = lerp(p1.pressure, p2.pressure, su);
        const sr = lerp(p1.radius, p2.radius, su) * this.computeEntryTaperScale(this.distanceAcc);
        const sv = lerp(p1.velocity, p2.velocity, su);
        const stilt = lerp(p1.tiltAmount, p2.tiltAmount, su);

        let azC = lerp(p1.azCos, p2.azCos, su);
        let azS = lerp(p1.azSin, p2.azSin, su);
        const azLen = Math.hypot(azC, azS);
        if (azLen > 1e-4) {
          azC /= azLen;
          azS /= azLen;
        } else {
          azC = p2.azCos;
          azS = p2.azSin;
        }

        let twC = lerp(p1.twistCos, p2.twistCos, su);
        let twS = lerp(p1.twistSin, p2.twistSin, su);
        const twLen = Math.hypot(twC, twS);
        if (twLen > 1e-4) {
          twC /= twLen;
          twS /= twLen;
        } else {
          twC = p2.twistCos;
          twS = p2.twistSin;
        }

        this.stampAt(
          ctx,
          sx,
          sy,
          Math.max(0.35, sr),
          sp,
          sv,
          stilt,
          azC,
          azS,
          twC,
          twS,
          step,
          false
        );
      }

      prevX = cx;
      prevY = cy;
      prevU = u;
    }
  }

  /**
   * Advances 2D virtual bristle spring-lag physics & stamps one brush imprint
   * onto the active scratch canvas (normalized internal density; opacity applied once on composite).
   */
  private stampAt(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    velocity: number,
    tiltAmount: number,
    azCos: number,
    azSin: number,
    twistCos: number,
    twistSin: number,
    stepDist: number,
    isTapDot: boolean
  ): void {
    const safeR = Math.max(0.35, r);

    // 1. Eraser: direct destination-out
    if (this.brush.type === 'eraser') {
      this.expandBounds(x, y, safeR + 2);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(x, y, safeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 2. Step 2D Virtual Bristle Spring-Lag Physics (works on BOTH stylus AND mouse/touch!)
    if (!this.tipInitialized) {
      this.tipX = x;
      this.tipY = y;
      this.tipInitialized = true;
    }

    const softness = 1 - clamp(this.brush.hardness, 0, 1);
    const tuftFactor = this.calligraphyProfile
      ? this.calligraphyProfile.tuftLengthFactor
      : this.brush.type === 'brushPen'
        ? 0.58
        : 0.3;
    const tuftLen = Math.max(
      0.8,
      safeR * tuftFactor * (0.65 + softness * 0.55) * (0.45 + clamp(pressure, 0.05, 1) * 0.55)
    );
    const dxTip = x - this.tipX;
    const dyTip = y - this.tipY;
    const distTip = Math.hypot(dxTip, dyTip);

    if (distTip > 1e-4) {
      const pull = Math.max(0, distTip - tuftLen);
      const restoreRate = this.calligraphyProfile
        ? this.calligraphyProfile.tuftSpring
        : 0.35;
      const spring = clamp((stepDist / Math.max(2, tuftLen)) * restoreRate * (0.6 + this.brush.hardness * 0.7), 0, 0.65);
      const moveAmt = pull + (distTip - pull) * spring;
      this.tipX += (dxTip / distTip) * moveAmt;
      this.tipY += (dyTip / distTip) * moveAmt;
    }

    const lagDx = x - this.tipX;
    const lagDy = y - this.tipY;
    const lagDist = Math.hypot(lagDx, lagDy);
    const bendRatio = clamp(lagDist / Math.max(1, tuftLen), 0, 1);

    // Drag vector (from trailing tip toward handle) blended smoothly with motion tangent
    let dragCos = this.smoothTanCos;
    let dragSin = this.smoothTanSin;
    if (lagDist > 0.35) {
      const lagWeight = smoothstep(0.35, Math.max(1.5, tuftLen * 0.6), lagDist) * 0.78;
      dragCos = lerp(this.smoothTanCos, lagDx / lagDist, lagWeight);
      dragSin = lerp(this.smoothTanSin, lagDy / lagDist, lagWeight);
      const dLen = Math.hypot(dragCos, dragSin);
      if (dLen > 1e-4) {
        dragCos /= dLen;
        dragSin /= dLen;
      } else {
        dragCos = this.smoothTanCos;
        dragSin = this.smoothTanSin;
      }
    }
    const dragAngle = Math.atan2(dragSin, dragCos);
    const azAngle = Math.atan2(azSin, azCos);
    const twistAngle = Math.atan2(twistSin, twistCos);

    // 3. Dispatch to specialized brush renderer
    if (this.isCalligraphy && this.calligraphyProfile) {
      this.renderCalligraphyStamp(
        ctx,
        x,
        y,
        safeR,
        pressure,
        velocity,
        tiltAmount,
        dragCos,
        dragSin,
        azCos,
        azSin,
        bendRatio,
        stepDist,
        isTapDot,
        this.calligraphyProfile
      );
      return;
    }

    if (this.brush.type === 'fountain') {
      this.renderFountainStamp(ctx, x, y, safeR, pressure, velocity, tiltAmount, azAngle, twistAngle);
      return;
    }

    if (this.brush.type === 'flatPen') {
      this.renderFlatPenStamp(ctx, x, y, safeR, pressure, tiltAmount, azAngle, twistAngle);
      return;
    }

    if (this.brush.type === 'marker') {
      this.renderMarkerStamp(ctx, x, y, safeR, tiltAmount, azAngle, twistAngle);
      return;
    }

    if (this.brush.type === 'brushPen') {
      this.renderBrushPenStamp(ctx, x, y, safeR, pressure, tiltAmount, dragAngle, azAngle, bendRatio, isTapDot);
      return;
    }

    if (this.brush.type === 'gelPen' || this.brush.type === 'ballpoint') {
      this.renderHardPenStamp(ctx, x, y, safeR, pressure, velocity);
      return;
    }

    if (this.brush.type === 'pencil') {
      this.renderPencilStamp(ctx, x, y, safeR, pressure, tiltAmount, azAngle, dragAngle);
      return;
    }

    if (this.brush.type === 'chalk') {
      this.renderChalkStamp(ctx, x, y, safeR, pressure, tiltAmount, azAngle, dragAngle);
      return;
    }

    if (this.brush.type === 'watercolor') {
      this.renderWatercolorStamp(ctx, x, y, safeR, pressure, velocity, dragAngle);
    }
  }

  /* ==================== Calligraphy Hair Brush (毛筆: 中鋒 / 側鋒 / 飛白 / 滲化) ==================== */

  private renderCalligraphyStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    velocity: number,
    tiltAmount: number,
    dragCos: number,
    dragSin: number,
    azCos: number,
    azSin: number,
    bendRatio: number,
    stepDist: number,
    isTapDot: boolean,
    profile: CalligraphyProfile
  ): void {
    const softness = 1 - clamp(this.brush.hardness, 0, 1);

    // Smooth continuous transition between 中鋒 (upright) and 側鋒 (tilted side-belly)
    const sideBlend = smoothstep(0.12, 0.72, tiltAmount);
    let orientCos = lerp(dragCos, azCos, sideBlend * 0.86);
    let orientSin = lerp(dragSin, azSin, sideBlend * 0.86);
    const oLen = Math.hypot(orientCos, orientSin);
    if (oLen > 1e-4) {
      orientCos /= oLen;
      orientSin /= oLen;
    } else {
      orientCos = dragCos;
      orientSin = dragSin;
    }
    const orientAngle = Math.atan2(orientSin, orientCos);

    // Subtle organic heel offset: brush belly trails slightly behind contact tip (NEVER pokes forward!)
    const heelOffset = isTapDot
      ? 0
      : r * (0.14 * bendRatio + 0.34 * sideBlend);
    const bellyX = x - orientCos * heelOffset;
    const bellyY = y - orientSin * heelOffset;

    // Footprint elongation: rounded/teardrop on tap dot, smoothly elongated on 側鋒 tilt
    const elongation = isTapDot
      ? lerp(1.04, 1.18, sideBlend)
      : profile.baseElong + sideBlend * 0.88 + bendRatio * 0.14 * softness;
    const splayBoost = 1 + smoothstep(0.32, 1.0, pressure) * 0.18 * softness;

    // Continuous dryness factor (zero hard threshold pops!)
    const speedDry = smoothstep(
      profile.drySpeedStart * 0.65,
      profile.drySpeedStart + 1.8,
      velocity
    );
    const lightDry = smoothstep(0.45, 0.08, pressure) * (0.28 + softness * 0.2);
    const distanceDry = smoothstep(
      140,
      1400 / Math.max(0.5, this.paperField.absorbency + 0.35),
      this.distanceAcc
    ) * 0.36;
    const dryFactor = clamp(
      (speedDry * profile.drySpeedGain * 1.45 * (1.18 - pressure * 0.65) +
        lightDry +
        distanceDry) *
        (0.7 + this.paperField.roughness * 0.55),
      0,
      profile.maxDry
    );

    const maxExtent = r * (elongation + 0.35) * splayBoost + heelOffset + 4;
    this.expandBounds(x, y, maxExtent);

    const [cr, cg, cb] = this.baseRgb;
    const paperH = samplePaperHeight(this.paperField, x, y);
    const isDarkInk = this.baseLum < 0.28;
    const isStandard = (this.brush.finish ?? 'standard') === 'standard';

    // Subtle organic ink tonal richness for standard dark/vermilion inks
    let coreColor = this.brush.color;
    if (isStandard && isDarkInk) {
      // Slight warm-deep charcoal variation in dense core
      const depth = smoothstep(0.25, 0.9, pressure) * (1 - dryFactor * 0.7);
      coreColor = rgbStr(
        cr * (1 - depth * 0.12),
        cg * (1 - depth * 0.12),
        cb * (1 - depth * 0.09)
      );
    }

    // 1. Subtle Dwell Capillary Bleed / Absorption (積墨 / 滲化) on slow wet strokes
    //    Anisotropically stretched along horizontal Xuan laid lines (簾紋)
    const dwellWetness =
      smoothstep(0.58, 0.06, velocity) *
      smoothstep(0.38, 0.04, dryFactor) *
      smoothstep(1.8, 5.5, r) *
      this.paperField.absorbency;

    if (isStandard && dwellWetness > 0.02) {
      const bleedScale = 1 + (0.09 + 0.12 * dwellWetness) * (0.7 + paperH * 0.5);
      const laidStretchX = 1 + this.paperField.laidBias * 0.18 * dwellWetness;
      ctx.save();
      ctx.translate(bellyX, bellyY);
      ctx.fillStyle = this.brush.color;
      ctx.globalAlpha = clamp(
        profile.haloStrength * dwellWetness * (0.45 + pressure * 0.55) * (0.65 + (1 - paperH) * 0.5),
        0.01,
        0.16
      );
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        r * elongation * bleedScale * laidStretchX,
        r * splayBoost * bleedScale,
        orientAngle,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }

    // 2. Smooth Core Brush Belly (continuous fade via smoothstep — NEVER pops at 0.58!)
    //    Oriented smoothly with rounded leading edge and gently tapered trailing belly
    //    (NO forward-pointing cartoon teardrop beak!)
    const corePresence = 1 - smoothstep(0.3, 0.82, dryFactor);
    if (corePresence > 0.015) {
      const coreScale = lerp(0.56, 0.94, corePresence);
      // Fast opacity ramp on low pressure keeps hairline strokes crisp dark ink
      const densityRamp = lerp(0.68, 1.0, smoothstep(0.0, 0.28, pressure));
      const grainEdgeMod = lerp(1, 0.78 + paperH * 0.34, dryFactor * 0.7);
      const coreAlpha = clamp(corePresence * densityRamp * grainEdgeMod, 0.02, 0.98);

      const rx = r * elongation * coreScale;
      const ry = r * 0.88 * splayBoost * coreScale;

      ctx.save();
      ctx.translate(bellyX, bellyY);
      ctx.rotate(orientAngle);
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = coreAlpha;

      // Authentic organic brush belly silhouette:
      // Smooth full leading contact at +rx, subtly elongated trailing hair belly at -rx
      ctx.beginPath();
      ctx.moveTo(rx * 0.94, 0);
      ctx.bezierCurveTo(rx * 0.94, -ry * 0.86, -rx * 0.18, -ry * 1.04, -rx * 1.02, -ry * 0.28);
      ctx.quadraticCurveTo(-rx * 1.12, 0, -rx * 1.02, ry * 0.28);
      ctx.bezierCurveTo(-rx * 0.18, ry * 1.04, rx * 0.94, ry * 0.86, rx * 0.94, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Persistent Stateful Multi-Bristle Bundle (連續筆毫分絲與真實紙紋飛白)
    //    Each bristle tracks its own ink reservoir & previous position so dry-brush
    //    creates genuine continuous longitudinal hair streaks coupled to paper grain!
    const perpCos = -orientSin;
    const perpSin = orientCos;
    const spreadWidth = r * profile.spread * splayBoost * (0.94 + sideBlend * 0.16);
    const bristles = this.bristles;
    const count = bristles.length;
    const baseBristleR = Math.max(
      0.22,
      Math.min(r * 0.65, (r * 1.32) / Math.max(6, count * 0.58))
    );

    ctx.save();
    ctx.strokeStyle = coreColor;
    ctx.fillStyle = coreColor;
    ctx.lineCap = 'round';

    for (let i = 0; i < count; i++) {
      const b = bristles[i];
      const absSlot = Math.abs(b.slot);

      // Update persistent ink reservoir: outer hairs deplete faster; slow heavy press re-wets inner hairs
      if (stepDist > 0) {
        const outerPenalty = 0.65 + absSlot * 1.25;
        const speedFactor = 0.55 + velocity * 0.72;
        const deplete =
          stepDist *
          profile.depletionRate *
          outerPenalty *
          speedFactor *
          (0.6 + this.paperField.absorbency * 0.7);
        // Slow heavy pressing replenishes inner bristles slightly from the belly core
        const replenish =
          smoothstep(0.45, 0.08, velocity) *
          smoothstep(0.45, 0.95, pressure) *
          (1 - absSlot * 0.85) *
          stepDist *
          0.00055;
        b.reservoir = clamp(b.reservoir - deplete + replenish, 0.06, 1.08);
      }

      // Asymmetric 側鋒 (side-belly): leading edge (slot < 0) stays denser & crisper,
      // trailing side-belly (slot > 0) feathers out softly into paper grain
      const sideAsym = sideBlend > 0.05 ? (b.slot > 0 ? sideBlend * 0.24 : -sideBlend * 0.14) : 0;

      // Subtle continuous organic wave along stroke length (zero per-stamp random jitter!)
      const wave =
        Math.sin(this.distanceAcc * 0.045 + b.phase) * r * 0.055 * (0.35 + absSlot);
      const latOffset = b.slot * spreadWidth + wave;
      const longOffset = b.longBias * r * elongation;

      const bx = bellyX + perpCos * latOffset + orientCos * longOffset;
      const by = bellyY + perpSin * latOffset + orientSin * longOffset;

      // Sample world-space paper height at this specific bristle's contact position!
      const h = samplePaperHeightFast(this.paperField, bx, by);
      const grainResist = (1 - h) * (0.32 + this.paperField.roughness * 0.58);

      // Continuous ink-transfer physics (Strassmann / MoXi thresholded smoothly against paper tooth)
      // Inner core bristles retain stronger ink supply so fast strokes produce rich continuous 飛白
      // hair streaks instead of starving into empty gaps.
      const coreRetention = smoothstep(0.55, 0.0, absSlot) * 0.12;
      const supply =
        b.reservoir * (0.68 + pressure * 0.54) +
        coreRetention -
        dryFactor * (0.34 + absSlot * 0.86) -
        sideAsym -
        (absSlot > 0.68 ? profile.splitStrength * (1 - pressure * 0.55) * 0.22 : 0);

      const transfer = smoothstep(grainResist - 0.18, grainResist + 0.22, supply);

      if (transfer > 0.03) {
        const br = Math.max(0.2, baseBristleR * b.thickness * lerp(0.52, 1.08, transfer));
        const density = lerp(0.7, 1.0, smoothstep(0.0, 0.3, pressure));
        ctx.globalAlpha = clamp(
          transfer * density * (0.68 + (1 - absSlot) * 0.3),
          0.04,
          0.96
        );

        if (b.hasPrev && !isTapDot) {
          const segD = Math.hypot(bx - b.prevX, by - b.prevY);
          if (segD > 0.15 && segD < Math.max(24, r * 3.2)) {
            ctx.lineWidth = br * 1.65;
            ctx.beginPath();
            ctx.moveTo(b.prevX, b.prevY);
            ctx.lineTo(bx, by);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(bx, by, br * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.ellipse(bx, by, br * elongation * 0.9, br * 0.75, orientAngle, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      b.prevX = bx;
      b.prevY = by;
      b.hasPrev = true;
    }

    ctx.restore();
  }

  /* ==================== Fountain, Flat, Marker, BrushPen, Hard Pens ==================== */

  private renderFountainStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    velocity: number,
    tiltAmount: number,
    azAngle: number,
    twistAngle: number
  ): void {
    // True 2D nib orientation: classic -45° italic + spherical tilt + barrel twist
    const nibAngle = -Math.PI / 4 + Math.sin(azAngle) * tiltAmount * 0.42 + twistAngle * 0.65;
    const nibWidth = r * (1.36 + tiltAmount * 0.28);
    const nibThick = Math.max(0.45, r * lerp(0.28, 0.44, pressure));
    this.expandBounds(x, y, nibWidth + 2);

    // Subtle fountain-pen ink shading (richer at slower speeds/heavier press)
    const shading = clamp(
      0.74 + pressure * 0.22 + smoothstep(1.2, 0.15, velocity) * 0.12,
      0.62,
      1.0
    );

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(nibAngle);
    ctx.fillStyle = this.brush.color;
    ctx.globalAlpha = shading;
    ctx.beginPath();
    ctx.ellipse(0, 0, nibWidth, nibThick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderFlatPenStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    tiltAmount: number,
    azAngle: number,
    twistAngle: number
  ): void {
    const nibAngle = -Math.PI / 5 + Math.sin(azAngle) * tiltAmount * 0.48 + twistAngle * 0.85;
    const w = r * (2.15 + tiltAmount * 0.35);
    const h = Math.max(0.65, r * lerp(0.22, 0.34, pressure));
    this.expandBounds(x, y, w * 0.6 + 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(nibAngle);
    ctx.fillStyle = this.brush.color;
    ctx.globalAlpha = 0.98;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  private renderMarkerStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    tiltAmount: number,
    azAngle: number,
    twistAngle: number
  ): void {
    // Rendered at solid density onto per-stroke scratch canvas;
    // composited once at getStrokeCompositeAlpha() -> ZERO dark overlap bands!
    const nibAngle = -Math.PI / 6 + Math.sin(azAngle) * tiltAmount * 0.36 + twistAngle * 0.7;
    const w = r * (1.88 + tiltAmount * 0.32);
    const h = Math.max(1.2, r * 0.64);
    this.expandBounds(x, y, w * 0.65 + 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(nibAngle);
    ctx.fillStyle = this.brush.color;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, Math.min(2.2, h * 0.28));
    ctx.fill();
    ctx.restore();
  }

  private renderBrushPenStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    tiltAmount: number,
    dragAngle: number,
    azAngle: number,
    bendRatio: number,
    isTapDot: boolean
  ): void {
    const sideBlend = smoothstep(0.16, 0.75, tiltAmount);
    const angle = sideBlend > 0.05 ? azAngle : dragAngle;
    const elong = isTapDot ? 1.05 : 1.06 + sideBlend * 0.42 + bendRatio * 0.1;
    this.expandBounds(x, y, r * elong + 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = this.brush.color;
    ctx.globalAlpha = lerp(0.84, 1.0, smoothstep(0.0, 0.25, pressure));
    ctx.beginPath();
    ctx.ellipse(0, 0, r * elong, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderHardPenStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    velocity: number
  ): void {
    this.expandBounds(x, y, r + 2);
    let alpha = 0.98;
    if (this.brush.type === 'ballpoint') {
      // Subtle ballpoint oil-ink tooth skip on very light fast touches
      const h = samplePaperHeightFast(this.paperField, x, y);
      const tooth = lerp(1, 0.65 + h * 0.42, smoothstep(0.45, 0.1, pressure) * 0.55);
      alpha = clamp((0.68 + pressure * 0.34 - velocity * 0.03) * tooth, 0.42, 0.98);
    }

    ctx.save();
    ctx.fillStyle = this.brush.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ==================== Paper-Coupled Pencil, Chalk & Watercolor ==================== */

  private renderPencilStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    tiltAmount: number,
    azAngle: number,
    dragAngle: number
  ): void {
    // True broad-side shading oriented along hardware azimuth when tilted!
    const sideBlend = smoothstep(0.18, 0.78, tiltAmount);
    const angle = sideBlend > 0.05 ? azAngle : dragAngle;
    const majorR = r * (1.05 + sideBlend * 2.25);
    const minorR = r * (0.95 - sideBlend * 0.28);
    this.expandBounds(x, y, majorR + 2);

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const samples = clamp(Math.floor((majorR + minorR) * 2.2), 7, 26);
    const pressContact = clamp(0.28 + pressure * 0.78 - sideBlend * 0.24, 0.12, 0.98);

    ctx.save();
    ctx.fillStyle = this.brush.color;
    for (let i = 0; i < samples; i++) {
      const a = this.nextRand() * Math.PI * 2;
      const rad = Math.sqrt(this.nextRand());
      const lx = Math.cos(a) * rad * majorR;
      const ly = Math.sin(a) * rad * minorR;
      const gx = x + lx * cosA - ly * sinA;
      const gy = y + lx * sinA + ly * cosA;

      // Real paper-tooth coupling: graphite catches raised fiber peaks!
      const h = samplePaperHeightFast(this.paperField, gx, gy);
      const toothThreshold = lerp(0.52, 0.14, pressContact) * (0.65 + this.paperField.roughness * 0.55);
      const deposit = smoothstep(toothThreshold - 0.14, toothThreshold + 0.22, h);
      if (deposit < 0.04) continue;

      const edgeFalloff = 1 - rad * 0.35;
      const grainR = 0.42 + deposit * 0.58;
      ctx.globalAlpha = clamp(deposit * pressContact * edgeFalloff * 0.72, 0.03, 0.82);
      ctx.beginPath();
      ctx.arc(gx, gy, grainR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderChalkStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    tiltAmount: number,
    azAngle: number,
    dragAngle: number
  ): void {
    // Porous dry chalk/charcoal strongly coupled to paper/chalkboard tooth
    // Works vibrantly for white/pastel chalk on dark chalkboard & dark slate papers!
    const sideBlend = smoothstep(0.16, 0.76, tiltAmount);
    const angle = sideBlend > 0.05 ? azAngle : dragAngle;
    const majorR = r * (1.1 + sideBlend * 1.35);
    const minorR = r * (0.98 - sideBlend * 0.18);
    this.expandBounds(x, y, majorR + 2);

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const samples = clamp(Math.floor(majorR * 2.8), 10, 32);
    const pressContact = clamp(0.32 + pressure * 0.75, 0.16, 0.98);

    ctx.save();
    ctx.fillStyle = this.brush.color;
    for (let i = 0; i < samples; i++) {
      const a = this.nextRand() * Math.PI * 2;
      const rad = Math.pow(this.nextRand(), 0.62);
      const lx = Math.cos(a) * rad * majorR;
      const ly = Math.sin(a) * rad * minorR;
      const gx = x + lx * cosA - ly * sinA;
      const gy = y + lx * sinA + ly * cosA;

      const h = samplePaperHeightFast(this.paperField, gx, gy);
      const toothThreshold = lerp(0.46, 0.1, pressContact) * (0.7 + this.paperField.roughness * 0.45);
      const deposit = smoothstep(toothThreshold - 0.12, toothThreshold + 0.24, h);
      if (deposit < 0.05) continue;

      const speckR = 0.55 + deposit * 1.15 * (0.7 + this.nextRand() * 0.5);
      ctx.globalAlpha = clamp(deposit * pressContact * (1 - rad * 0.32) * 0.84, 0.04, 0.88);
      ctx.beginPath();
      ctx.ellipse(gx, gy, speckR * 1.15, speckR * 0.8, angle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderWatercolorStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    pressure: number,
    velocity: number,
    dragAngle: number
  ): void {
    // Fixed watercolor wash: fades to SAME RGB at alpha 0 (ZERO rgba(0,0,0,0) dark fringe!),
    // rendered onto offscreen scratch layer so stamps merge smoothly without coin rings,
    // plus subtle wet-edge pigment pooling & paper-valley granulation.
    const washR = r * (1.22 + smoothstep(0.6, 0.1, velocity) * 0.16);
    this.expandBounds(x, y, washR + 3);

    const [cr, cg, cb] = this.baseRgb;
    const h = samplePaperHeight(this.paperField, x, y);
    // Slight mineral granulation: slightly richer pigment settles in paper valleys (1 - h)
    const valleyBoost = 0.82 + (1 - h) * 0.3;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dragAngle);

    // 1. Soft pigment wash body fading cleanly to transparent same-RGB
    const grad = ctx.createRadialGradient(0, 0, washR * 0.08, 0, 0, washR);
    grad.addColorStop(0, rgbStr(cr, cg, cb, 0.72));
    grad.addColorStop(0.66, rgbStr(cr, cg, cb, 0.62));
    // Subtle wet-edge pigment rim (authentic watercolor drying edge!)
    grad.addColorStop(0.84, rgbStr(cr * 0.92, cg * 0.92, cb * 0.92, 0.42));
    grad.addColorStop(1, rgbStr(cr, cg, cb, 0));

    ctx.fillStyle = grad;
    ctx.globalAlpha = clamp((0.36 + pressure * 0.34) * valleyBoost, 0.16, 0.78);
    ctx.beginPath();
    ctx.ellipse(0, 0, washR * 1.06, washR * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ==================== Cached Stroke AABBs & LRU Bitmap Cache ==================== */

const EMPTY_AABB: StrokeAABB = {
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
  valid: false,
};

const strokeAabbCache = new WeakMap<StrokeRecord, StrokeAABB>();

/**
 * Returns the cached document-space axis-aligned bounding box of a stroke's raw points.
 * Computed at most once per immutable StrokeRecord (O(1) on subsequent scroll/pan/hit checks).
 */
export function getStrokeAABB(stroke: StrokeRecord): StrokeAABB {
  const cached = strokeAabbCache.get(stroke);
  if (cached) return cached;

  const pts = stroke.points;
  if (pts.length === 0) {
    strokeAabbCache.set(stroke, EMPTY_AABB);
    return EMPTY_AABB;
  }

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

  const aabb: StrokeAABB = { minX, minY, maxX, maxY, valid: true };
  strokeAabbCache.set(stroke, aabb);
  return aabb;
}

interface CachedStrokeBitmap {
  canvas: HTMLCanvasElement;
  boxMinX: number;
  boxMinY: number;
  boxW: number;
  boxH: number;
  wPx: number;
  hPx: number;
  pixels: number;
}

// Memory-bounded LRU cache for pre-rasterized stroke bitmaps (normalized density, pre-composite alpha)
const MAX_STROKE_CACHE_PIXELS = 16_000_000; // ~64MB RGBA worst-case across all cached strokes
const MAX_STROKE_CACHE_ENTRIES = 600;
const MAX_STROKE_BITMAP_DIM = 3072;
const MAX_STROKE_BITMAP_AREA = 1_200_000;

const strokeBitmapCache = new Map<string, CachedStrokeBitmap>();
let strokeBitmapCachePixels = 0;

function makeStrokeBitmapKey(
  strokeId: string,
  paperMaterial: PaperMaterial,
  scale: number
): string {
  return `${strokeId}|${paperMaterial}|${Math.round(scale * 100)}`;
}

function putCachedStrokeBitmap(key: string, entry: CachedStrokeBitmap): void {
  const existing = strokeBitmapCache.get(key);
  if (existing) {
    strokeBitmapCachePixels -= existing.pixels;
    existing.canvas.width = 0;
    existing.canvas.height = 0;
    strokeBitmapCache.delete(key);
  }

  strokeBitmapCache.set(key, entry);
  strokeBitmapCachePixels += entry.pixels;

  while (
    strokeBitmapCachePixels > MAX_STROKE_CACHE_PIXELS ||
    strokeBitmapCache.size > MAX_STROKE_CACHE_ENTRIES
  ) {
    const oldestKey = strokeBitmapCache.keys().next().value;
    if (oldestKey === undefined || oldestKey === key) break;
    const oldest = strokeBitmapCache.get(oldestKey);
    if (oldest) {
      strokeBitmapCachePixels -= oldest.pixels;
      oldest.canvas.width = 0;
      oldest.canvas.height = 0;
    }
    strokeBitmapCache.delete(oldestKey);
  }
}

/**
 * Captures a freshly drawn stroke directly from the active drawing canvas into the
 * replay bitmap cache so subsequent scroll/pan/undo frames need ZERO CPU re-rasterization.
 */
export function cacheStrokeBitmapFromCanvas(
  strokeId: string,
  paperMaterial: PaperMaterial,
  scale: number,
  sourceCanvas: HTMLCanvasElement,
  srcXpx: number,
  srcYpx: number,
  srcWpx: number,
  srcHpx: number,
  boxMinX: number,
  boxMinY: number,
  boxW: number,
  boxH: number
): void {
  if (!strokeId || srcWpx <= 0 || srcHpx <= 0) return;
  if (
    srcWpx > MAX_STROKE_BITMAP_DIM ||
    srcHpx > MAX_STROKE_BITMAP_DIM ||
    srcWpx * srcHpx > MAX_STROKE_BITMAP_AREA
  ) {
    return;
  }
  const tile = document.createElement('canvas');
  tile.width = srcWpx;
  tile.height = srcHpx;
  const tCtx = tile.getContext('2d');
  if (!tCtx) return;
  tCtx.drawImage(
    sourceCanvas,
    srcXpx,
    srcYpx,
    srcWpx,
    srcHpx,
    0,
    0,
    srcWpx,
    srcHpx
  );
  const key = makeStrokeBitmapKey(strokeId, paperMaterial, scale);
  putCachedStrokeBitmap(key, {
    canvas: tile,
    boxMinX,
    boxMinY,
    boxW,
    boxH,
    wPx: srcWpx,
    hPx: srcHpx,
    pixels: srcWpx * srcHpx,
  });
}

export function clearStrokeBitmapCache(): void {
  for (const entry of strokeBitmapCache.values()) {
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  }
  strokeBitmapCache.clear();
  strokeBitmapCachePixels = 0;
}

/* ==================== Pooled Offscreen Scratch Canvas & Replay ==================== */

let replayScratchCanvas: HTMLCanvasElement | null = null;

function getReplayScratchCanvas(minW: number, minH: number): HTMLCanvasElement {
  if (!replayScratchCanvas) {
    replayScratchCanvas = document.createElement('canvas');
  }
  const targetW = Math.max(256, Math.ceil(minW));
  const targetH = Math.max(256, Math.ceil(minH));
  if (replayScratchCanvas.width < targetW || replayScratchCanvas.height < targetH) {
    replayScratchCanvas.width = Math.max(replayScratchCanvas.width, targetW);
    replayScratchCanvas.height = Math.max(replayScratchCanvas.height, targetH);
  }
  return replayScratchCanvas;
}

/**
 * Replays an entire list of recorded strokes onto a canvas context (undo/redo, resize, scroll, export).
 * Uses O(1) cached stroke AABBs + LRU pre-rasterized per-stroke offscreen bitmaps (single drawImage blit
 * per visible stroke!) with automatic tight-AABB fallback for oversized strokes and 1:1 visual parity.
 */
export function replayStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  width: number,
  height: number,
  scrollX = 0,
  scrollY = 0,
  options?: ReplayOptions
): void {
  ctx.clearRect(0, 0, width, height);
  if (strokes.length === 0 || width <= 0 || height <= 0) return;

  const paperMaterial: PaperMaterial =
    options?.paperMaterial ?? options?.paper?.material ?? 'xuan';
  const paperField = getPaperGrainField(paperMaterial);

  const transform = ctx.getTransform();
  const scaleX = Math.max(0.5, Math.hypot(transform.a, transform.b));
  const scaleY = Math.max(0.5, Math.hypot(transform.c, transform.d));
  const isUniformScale = Math.abs(scaleX - scaleY) < 0.01;

  const viewMinX = scrollX;
  const viewMinY = scrollY;
  const viewMaxX = scrollX + width;
  const viewMaxY = scrollY + height;

  const hasScroll = scrollX !== 0 || scrollY !== 0;
  ctx.save();
  if (hasScroll) {
    ctx.translate(-scrollX, -scrollY);
  }

  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s];
    const pts = stroke.points;
    if (pts.length === 0) continue;

    const aabb = getStrokeAABB(stroke);
    if (!aabb.valid) continue;

    const margin = Math.max(36, stroke.brush.size * 3.2);
    if (
      aabb.maxX + margin < viewMinX ||
      aabb.minX - margin > viewMaxX ||
      aabb.maxY + margin < viewMinY ||
      aabb.minY - margin > viewMaxY
    ) {
      continue;
    }

    // Pixel eraser operates directly via destination-out on the ink canvas
    if (stroke.brush.type === 'eraser') {
      const seed = stroke.id ? hashStrokeId(stroke.id) : 1337 + s * 97;
      const drawer = new StrokeDrawer(stroke.brush, { seed, paperField });
      drawer.begin(ctx, pts[0]);
      for (let i = 1; i < pts.length; i++) {
        drawer.move(ctx, pts[i]);
      }
      drawer.end(ctx);
      continue;
    }

    // Fast path: blit pre-rasterized stroke bitmap in a single GPU-accelerated drawImage call!
    const canCache = isUniformScale && Boolean(stroke.id);
    const cacheKey = canCache
      ? makeStrokeBitmapKey(stroke.id, paperMaterial, scaleX)
      : '';
    if (canCache) {
      const cached = strokeBitmapCache.get(cacheKey);
      if (cached) {
        // Touch LRU order
        strokeBitmapCache.delete(cacheKey);
        strokeBitmapCache.set(cacheKey, cached);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = getStrokeCompositeAlpha(stroke.brush);
        ctx.drawImage(
          cached.canvas,
          0,
          0,
          cached.wPx,
          cached.hPx,
          cached.boxMinX,
          cached.boxMinY,
          cached.boxW,
          cached.boxH
        );
        continue;
      }
    }

    const seed = stroke.id ? hashStrokeId(stroke.id) : 1337 + s * 97;
    const drawer = new StrokeDrawer(stroke.brush, { seed, paperField });
    const finish = stroke.brush.finish ?? 'standard';
    const hasFinish = finish === 'metallic' || finish === 'glitter';

    // Check if full document-space stroke bounds fit comfortably in a cached tile
    const fullMinX = Math.floor((aabb.minX - margin) * scaleX) / scaleX;
    const fullMinY = Math.floor((aabb.minY - margin) * scaleY) / scaleY;
    const fullMaxX = Math.ceil((aabb.maxX + margin) * scaleX) / scaleX;
    const fullMaxY = Math.ceil((aabb.maxY + margin) * scaleY) / scaleY;
    const fullWpx = Math.max(1, Math.round((fullMaxX - fullMinX) * scaleX));
    const fullHpx = Math.max(1, Math.round((fullMaxY - fullMinY) * scaleY));

    const renderFullForCache =
      canCache &&
      fullWpx <= MAX_STROKE_BITMAP_DIM &&
      fullHpx <= MAX_STROKE_BITMAP_DIM &&
      fullWpx * fullHpx <= MAX_STROKE_BITMAP_AREA * 1.6;

    if (renderFullForCache) {
      const scratch = getReplayScratchCanvas(fullWpx, fullHpx);
      const sCtx = scratch.getContext('2d');
      if (!sCtx) continue;

      sCtx.setTransform(1, 0, 0, 1, 0, 0);
      sCtx.clearRect(0, 0, fullWpx, fullHpx);
      sCtx.setTransform(scaleX, 0, 0, scaleY, -fullMinX * scaleX, -fullMinY * scaleY);

      drawer.begin(sCtx, pts[0]);
      for (let i = 1; i < pts.length; i++) {
        drawer.move(sCtx, pts[i]);
      }
      drawer.end(sCtx);

      const b = drawer.getBounds();
      if (!b.valid) continue;

      const cMinX = Math.max(fullMinX, Math.floor((b.minX - 2) * scaleX) / scaleX);
      const cMinY = Math.max(fullMinY, Math.floor((b.minY - 2) * scaleY) / scaleY);
      const cMaxX = Math.min(fullMaxX, Math.ceil((b.maxX + 2) * scaleX) / scaleX);
      const cMaxY = Math.min(fullMaxY, Math.ceil((b.maxY + 2) * scaleY) / scaleY);

      if (hasFinish && cMaxX > cMinX && cMaxY > cMinY) {
        applyPigmentFinishPass(sCtx, stroke.brush, paperField, cMinX, cMinY, cMaxX, cMaxY);
      }

      const sxPx = Math.max(0, Math.round((cMinX - fullMinX) * scaleX));
      const syPx = Math.max(0, Math.round((cMinY - fullMinY) * scaleY));
      const cwPx = Math.min(fullWpx - sxPx, Math.max(1, Math.round((cMaxX - cMinX) * scaleX)));
      const chPx = Math.min(fullHpx - syPx, Math.max(1, Math.round((cMaxY - cMinY) * scaleY)));
      const cBoxW = cwPx / scaleX;
      const cBoxH = chPx / scaleY;

      if (
        cwPx > 0 &&
        chPx > 0 &&
        cwPx <= MAX_STROKE_BITMAP_DIM &&
        chPx <= MAX_STROKE_BITMAP_DIM &&
        cwPx * chPx <= MAX_STROKE_BITMAP_AREA
      ) {
        const tile = document.createElement('canvas');
        tile.width = cwPx;
        tile.height = chPx;
        const tCtx = tile.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(scratch, sxPx, syPx, cwPx, chPx, 0, 0, cwPx, chPx);
          putCachedStrokeBitmap(cacheKey, {
            canvas: tile,
            boxMinX: cMinX,
            boxMinY: cMinY,
            boxW: cBoxW,
            boxH: cBoxH,
            wPx: cwPx,
            hPx: chPx,
            pixels: cwPx * chPx,
          });
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = getStrokeCompositeAlpha(stroke.brush);
      ctx.drawImage(scratch, sxPx, syPx, cwPx, chPx, cMinX, cMinY, cBoxW, cBoxH);
      continue;
    }

    // Fallback for oversized or non-uniform-scaled strokes: viewport-clamped tight scratch render
    const rawMinX = Math.max(viewMinX, aabb.minX - margin);
    const rawMinY = Math.max(viewMinY, aabb.minY - margin);
    const rawMaxX = Math.min(viewMaxX, aabb.maxX + margin);
    const rawMaxY = Math.min(viewMaxY, aabb.maxY + margin);

    const boxMinX = Math.floor(rawMinX * scaleX) / scaleX;
    const boxMinY = Math.floor(rawMinY * scaleY) / scaleY;
    const boxMaxX = Math.ceil(rawMaxX * scaleX) / scaleX;
    const boxMaxY = Math.ceil(rawMaxY * scaleY) / scaleY;
    const boxW = boxMaxX - boxMinX;
    const boxH = boxMaxY - boxMinY;
    const boxWpx = Math.max(1, Math.round(boxW * scaleX));
    const boxHpx = Math.max(1, Math.round(boxH * scaleY));

    const scratch = getReplayScratchCanvas(boxWpx, boxHpx);
    const sCtx = scratch.getContext('2d');
    if (!sCtx) continue;

    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    sCtx.clearRect(0, 0, boxWpx, boxHpx);
    sCtx.setTransform(scaleX, 0, 0, scaleY, -boxMinX * scaleX, -boxMinY * scaleY);

    drawer.begin(sCtx, pts[0]);
    for (let i = 1; i < pts.length; i++) {
      drawer.move(sCtx, pts[i]);
    }
    drawer.end(sCtx);

    if (hasFinish) {
      const b = drawer.getBounds();
      if (b.valid) {
        const fMinX = Math.floor(Math.max(viewMinX, b.minX - 2) * scaleX) / scaleX;
        const fMinY = Math.floor(Math.max(viewMinY, b.minY - 2) * scaleY) / scaleY;
        const fMaxX = Math.ceil(Math.min(viewMaxX, b.maxX + 2) * scaleX) / scaleX;
        const fMaxY = Math.ceil(Math.min(viewMaxY, b.maxY + 2) * scaleY) / scaleY;
        if (fMaxX > fMinX && fMaxY > fMinY) {
          applyPigmentFinishPass(sCtx, stroke.brush, paperField, fMinX, fMinY, fMaxX, fMaxY);
        }
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = getStrokeCompositeAlpha(stroke.brush);
    ctx.drawImage(scratch, 0, 0, boxWpx, boxHpx, boxMinX, boxMinY, boxW, boxH);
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
  const ccw = (
    p1x: number,
    p1y: number,
    p2x: number,
    p2y: number,
    p3x: number,
    p3y: number
  ) => (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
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

  // Fast O(1) AABB early-reject before inspecting individual stroke segments
  const aabb = getStrokeAABB(stroke);
  if (aabb.valid) {
    const segMinX = ax < bx ? ax : bx;
    const segMaxX = ax > bx ? ax : bx;
    const segMinY = ay < by ? ay : by;
    const segMaxY = ay > by ? ay : by;
    if (
      segMaxX + hitR < aabb.minX ||
      segMinX - hitR > aabb.maxX ||
      segMaxY + hitR < aabb.minY ||
      segMinY - hitR > aabb.maxY
    ) {
      return false;
    }
  }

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

  // Quick O(1) bounding-box reject using cached stroke AABB
  const aabb = getStrokeAABB(stroke);
  if (
    !aabb.valid ||
    aabb.maxX < minX ||
    aabb.minX > maxX ||
    aabb.maxY < minY ||
    aabb.minY > maxY
  ) {
    return false;
  }

  for (let i = 0; i < stroke.points.length; i++) {
    if (pointInPolygon(stroke.points[i].x, stroke.points[i].y, polygon)) {
      return true;
    }
  }

  return false;
}
