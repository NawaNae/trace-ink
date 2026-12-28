import type { PaperMaterial } from '../types';

export interface PaperGrainField {
  readonly material: PaperMaterial;
  readonly size: number;
  /** Tileable 256x256 heightmap [0..255]: higher values = raised fiber peaks, lower = valleys */
  readonly data: Uint8Array;
  /** 0..1 surface tooth strength (affects dry-brush 飛白, pencil, chalk, ink edges) */
  readonly roughness: number;
  /** 0..1 ink absorbency / capillary spread tendency (high on Xuan, low on smooth white/ivory) */
  readonly absorbency: number;
  /** 0..1 horizontal laid-line fiber anisotropy (Xuan 簾紋) */
  readonly laidBias: number;
}

interface PaperGrainProfile {
  roughness: number;
  absorbency: number;
  laidBias: number;
  wireStep: number;
  fiberCount: number;
  fiberMinLen: number;
  fiberMaxLen: number;
  fineNoiseAmp: number;
  coarseNoiseAmp: number;
}

const GRAIN_SIZE = 256;
const GRAIN_MASK = GRAIN_SIZE - 1;
const fieldCache = new Map<PaperMaterial, PaperGrainField>();

function getGrainProfile(material: PaperMaterial): PaperGrainProfile {
  switch (material) {
    case 'xuan':
    case 'goldXuan':
      return {
        roughness: 0.68,
        absorbency: 0.85,
        laidBias: 0.42,
        wireStep: 4,
        fiberCount: 150,
        fiberMinLen: 10,
        fiberMaxLen: 26,
        fineNoiseAmp: 0.34,
        coarseNoiseAmp: 0.36,
      };
    case 'antiqueXuan':
      return {
        roughness: 0.78,
        absorbency: 0.9,
        laidBias: 0.48,
        wireStep: 4,
        fiberCount: 185,
        fiberMinLen: 12,
        fiberMaxLen: 30,
        fineNoiseAmp: 0.4,
        coarseNoiseAmp: 0.42,
      };
    case 'cloudPaper':
    case 'coupletCloudRed':
      return {
        roughness: 0.72,
        absorbency: 0.8,
        laidBias: 0.25,
        wireStep: 4,
        fiberCount: 140,
        fiberMinLen: 20,
        fiberMaxLen: 52,
        fineNoiseAmp: 0.3,
        coarseNoiseAmp: 0.44,
      };
    case 'coupletRed':
    case 'coupletGoldRed':
    case 'coupletWineRed':
      return {
        roughness: 0.64,
        absorbency: 0.72,
        laidBias: 0.4,
        wireStep: 4,
        fiberCount: 140,
        fiberMinLen: 10,
        fiberMaxLen: 24,
        fineNoiseAmp: 0.32,
        coarseNoiseAmp: 0.34,
      };
    case 'kraft':
      return {
        roughness: 0.86,
        absorbency: 0.52,
        laidBias: 0.14,
        wireStep: 8,
        fiberCount: 210,
        fiberMinLen: 8,
        fiberMaxLen: 22,
        fineNoiseAmp: 0.48,
        coarseNoiseAmp: 0.42,
      };
    case 'chalkboard':
      return {
        roughness: 0.9,
        absorbency: 0.18,
        laidBias: 0.08,
        wireStep: 8,
        fiberCount: 95,
        fiberMinLen: 12,
        fiberMaxLen: 36,
        fineNoiseAmp: 0.56,
        coarseNoiseAmp: 0.38,
      };
    case 'darkSlate':
    case 'obsidian':
    case 'midnightIndigo':
      return {
        roughness: 0.6,
        absorbency: 0.66,
        laidBias: 0.34,
        wireStep: 4,
        fiberCount: 125,
        fiberMinLen: 10,
        fiberMaxLen: 24,
        fineNoiseAmp: 0.32,
        coarseNoiseAmp: 0.32,
      };
    case 'ivory':
      return {
        roughness: 0.48,
        absorbency: 0.38,
        laidBias: 0.5,
        wireStep: 3,
        fiberCount: 75,
        fiberMinLen: 8,
        fiberMaxLen: 18,
        fineNoiseAmp: 0.24,
        coarseNoiseAmp: 0.24,
      };
    case 'white':
      return {
        roughness: 0.38,
        absorbency: 0.32,
        laidBias: 0.08,
        wireStep: 8,
        fiberCount: 65,
        fiberMinLen: 6,
        fiberMaxLen: 16,
        fineNoiseAmp: 0.26,
        coarseNoiseAmp: 0.22,
      };
    case 'custom':
    default:
      return {
        roughness: 0.55,
        absorbency: 0.6,
        laidBias: 0.22,
        wireStep: 4,
        fiberCount: 110,
        fiberMinLen: 10,
        fiberMaxLen: 22,
        fineNoiseAmp: 0.3,
        coarseNoiseAmp: 0.3,
      };
  }
}

/** Deterministic tileable value noise at integer lattice (ix, iy) modulo period */
function latticeHash(ix: number, iy: number, period: number, salt: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let h = ((wx * 374761393) ^ (wy * 668265263) ^ (salt * 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function tileableValueNoise(
  x: number,
  y: number,
  period: number,
  salt: number
): number {
  const fx = (x / GRAIN_SIZE) * period;
  const fy = (y / GRAIN_SIZE) * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const n00 = latticeHash(x0, y0, period, salt);
  const n10 = latticeHash(x0 + 1, y0, period, salt);
  const n01 = latticeHash(x0, y0 + 1, period, salt);
  const n11 = latticeHash(x0 + 1, y0 + 1, period, salt);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Generates and caches a deterministic seamless 256x256 world-space paper heightmap
 * for the given material (matching paperRenderer.ts laid lines and mulberry fibers).
 */
export function getPaperGrainField(material: PaperMaterial = 'xuan'): PaperGrainField {
  const cached = fieldCache.get(material);
  if (cached) return cached;

  const profile = getGrainProfile(material);
  const salt = material
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 2166136261);

  const accum = new Float32Array(GRAIN_SIZE * GRAIN_SIZE);

  // 1. Multi-octave seamless value noise + horizontal bamboo laid lines (簾紋)
  for (let y = 0; y < GRAIN_SIZE; y++) {
    const wirePhase = (y % profile.wireStep) / profile.wireStep;
    const wireRidge =
      profile.laidBias > 0.05
        ? Math.cos(wirePhase * Math.PI * 2) * 0.5 * profile.laidBias * 0.24
        : 0;

    for (let x = 0; x < GRAIN_SIZE; x++) {
      const coarse = tileableValueNoise(x, y, 16, salt + 11);
      const mid = tileableValueNoise(x, y, 48, salt + 29);
      const fine = latticeHash(x, y, GRAIN_SIZE, salt + 73);

      // Vertical chain line subtle dip every 64px on laid papers
      const chainDip =
        profile.laidBias > 0.2 && ((x + 40) & 63) <= 1 ? -0.08 * profile.laidBias : 0;

      const base =
        0.5 +
        (coarse - 0.5) * profile.coarseNoiseAmp +
        (mid - 0.5) * (profile.coarseNoiseAmp * 0.65) +
        (fine - 0.5) * profile.fineNoiseAmp +
        wireRidge +
        chainDip;

      accum[y * GRAIN_SIZE + x] = base;
    }
  }

  // 2. Seamless wrapped organic plant/mulberry fibers etched as subtle raised ridges
  let rng = (salt ^ 0x9e3779b9) >>> 0;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < profile.fiberCount; i++) {
    const x0 = rand() * GRAIN_SIZE;
    const y0 = rand() * GRAIN_SIZE;
    const len =
      profile.fiberMinLen + rand() * (profile.fiberMaxLen - profile.fiberMinLen);
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * len * 0.5;
    const x2 = x0 + Math.cos(angle) * len;
    const y2 = y0 + Math.sin(angle) * len;
    const cx = (x0 + x2) * 0.5 - Math.sin(angle) * bend;
    const cy = (y0 + y2) * 0.5 + Math.cos(angle) * bend;
    const ridgeDelta = (rand() > 0.3 ? 1 : -0.7) * (0.08 + rand() * 0.14);
    const steps = Math.max(6, Math.ceil(len * 1.4));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const px = omt * omt * x0 + 2 * omt * t * cx + t * t * x2;
      const py = omt * omt * y0 + 2 * omt * t * cy + t * t * y2;
      const ix = Math.floor(px) & GRAIN_MASK;
      const iy = Math.floor(py) & GRAIN_MASK;
      accum[iy * GRAIN_SIZE + ix] += ridgeDelta;
      // Soft 1px neighbor shoulder
      accum[iy * GRAIN_SIZE + ((ix + 1) & GRAIN_MASK)] += ridgeDelta * 0.35;
      accum[((iy + 1) & GRAIN_MASK) * GRAIN_SIZE + ix] += ridgeDelta * 0.35;
    }
  }

  // Normalize gently to full [0..255] dynamic range while preserving material contrast
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < accum.length; i++) {
    const v = accum[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const span = Math.max(0.001, maxV - minV);
  const data = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE);
  for (let i = 0; i < accum.length; i++) {
    const norm = (accum[i] - minV) / span;
    data[i] = Math.max(0, Math.min(255, Math.round(norm * 255)));
  }

  const field: PaperGrainField = {
    material,
    size: GRAIN_SIZE,
    data,
    roughness: profile.roughness,
    absorbency: profile.absorbency,
    laidBias: profile.laidBias,
  };
  fieldCache.set(material, field);
  return field;
}

/**
 * Fast O(1) bilinear lookup of world-space paper height in [0, 1].
 * Safe for negative world coordinates (vertical RTL infinite scroll).
 */
export function samplePaperHeight(
  field: PaperGrainField,
  wx: number,
  wy: number
): number {
  const x0 = Math.floor(wx);
  const y0 = Math.floor(wy);
  const fx = wx - x0;
  const fy = wy - y0;

  const ix0 = x0 & GRAIN_MASK;
  const iy0 = y0 & GRAIN_MASK;
  const ix1 = (ix0 + 1) & GRAIN_MASK;
  const iy1 = (iy0 + 1) & GRAIN_MASK;

  const data = field.data;
  const row0 = iy0 << 8;
  const row1 = iy1 << 8;

  const v00 = data[row0 + ix0];
  const v10 = data[row0 + ix1];
  const v01 = data[row1 + ix0];
  const v11 = data[row1 + ix1];

  const top = v00 + (v10 - v00) * fx;
  const bot = v01 + (v11 - v01) * fx;
  return (top + (bot - top) * fy) * (1 / 255);
}

/**
 * Fast nearest-neighbor O(1) paper height lookup for high-frequency inner loops.
 */
export function samplePaperHeightFast(
  field: PaperGrainField,
  wx: number,
  wy: number
): number {
  const ix = Math.floor(wx) & GRAIN_MASK;
  const iy = Math.floor(wy) & GRAIN_MASK;
  return field.data[(iy << 8) + ix] * (1 / 255);
}
