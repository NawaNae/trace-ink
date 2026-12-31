import type { CardShape, CardSide, CardStyle } from '../types';

export interface SafeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Deterministic PRNG for torn washi-tape edges, snowflakes, and petal drift */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CornerAnchors {
  tl: { x: number; y: number };
  tr: { x: number; y: number };
  bl: { x: number; y: number };
  br: { x: number; y: number };
  topY: number;
  bottomY: number;
  isWide: boolean;
  isNarrow: boolean;
}

/**
 * Computes shape-aware corner and margin anchors inside [-w/2, w/2] x [-h/2, h/2]
 * so illustrations and washi-tape strips stay harmoniously framed inside every silhouette.
 */
function getShapeAnchors(
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect
): CornerAnchors {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const isWide = w / Math.max(1, h) >= 1.15;
  const isNarrow = w / Math.max(1, h) <= 0.55;

  switch (shape) {
    case 'circle': {
      const r = Math.min(hw, hh);
      const d = r * 0.62;
      return {
        tl: { x: -d, y: -d },
        tr: { x: d, y: -d },
        bl: { x: -d, y: d },
        br: { x: d, y: d },
        topY: -r * 0.78,
        bottomY: r * 0.78,
        isWide: false,
        isNarrow: false,
      };
    }
    case 'heart': {
      return {
        tl: { x: -hw * 0.52, y: -hh * 0.44 },
        tr: { x: hw * 0.52, y: -hh * 0.44 },
        bl: { x: -hw * 0.34, y: hh * 0.24 },
        br: { x: hw * 0.34, y: hh * 0.24 },
        topY: -hh * 0.52,
        bottomY: hh * 0.58,
        isWide: false,
        isNarrow: false,
      };
    }
    case 'hexagon': {
      return {
        tl: { x: -hw * 0.54, y: -hh * 0.72 },
        tr: { x: hw * 0.54, y: -hh * 0.72 },
        bl: { x: -hw * 0.54, y: hh * 0.72 },
        br: { x: hw * 0.54, y: hh * 0.72 },
        topY: -hh * 0.78,
        bottomY: hh * 0.78,
        isWide: false,
        isNarrow: false,
      };
    }
    case 'arch': {
      return {
        tl: { x: -hw * 0.66, y: -hh * 0.62 },
        tr: { x: hw * 0.66, y: -hh * 0.62 },
        bl: { x: -hw * 0.82, y: hh * 0.82 },
        br: { x: hw * 0.82, y: hh * 0.82 },
        topY: -hh * 0.72,
        bottomY: hh * 0.86,
        isWide: false,
        isNarrow: false,
      };
    }
    case 'bookmark': {
      return {
        tl: { x: -hw * 0.72, y: safe.y - h * 0.02 },
        tr: { x: hw * 0.72, y: safe.y - h * 0.02 },
        bl: { x: -hw * 0.76, y: hh * 0.86 },
        br: { x: hw * 0.76, y: hh * 0.86 },
        topY: safe.y - h * 0.03,
        bottomY: hh * 0.88,
        isWide: false,
        isNarrow: true,
      };
    }
    case 'ticket':
    case 'scallop': {
      return {
        tl: { x: -hw * 0.78, y: -hh * 0.78 },
        tr: { x: hw * 0.78, y: -hh * 0.78 },
        bl: { x: -hw * 0.78, y: hh * 0.78 },
        br: { x: hw * 0.78, y: hh * 0.78 },
        topY: -hh * 0.8,
        bottomY: hh * 0.8,
        isWide,
        isNarrow,
      };
    }
    default: {
      return {
        tl: { x: -hw * 0.82, y: -hh * 0.82 },
        tr: { x: hw * 0.82, y: -hh * 0.82 },
        bl: { x: -hw * 0.82, y: hh * 0.82 },
        br: { x: hw * 0.82, y: hh * 0.82 },
        topY: -hh * 0.84,
        bottomY: hh * 0.84,
        isWide,
        isNarrow,
      };
    }
  }
}

/* ============================================================================
 * Shared Decorative Primitives
 * ========================================================================== */

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha = 0.8
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.14, cy - r * 0.14, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.14, cy + r * 0.14, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.14, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.14, cy - r * 0.14, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI * 0.5;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.8, radius * 0.085);

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    // Outer chevron branch
    const b1 = -radius * 0.62;
    const bl1 = radius * 0.28;
    ctx.moveTo(0, b1);
    ctx.lineTo(-bl1 * 0.72, b1 - bl1 * 0.65);
    ctx.moveTo(0, b1);
    ctx.lineTo(bl1 * 0.72, b1 - bl1 * 0.65);
    // Inner micro chevron
    const b2 = -radius * 0.34;
    const bl2 = radius * 0.18;
    ctx.moveTo(0, b2);
    ctx.lineTo(-bl2 * 0.7, b2 - bl2 * 0.62);
    ctx.moveTo(0, b2);
    ctx.lineTo(bl2 * 0.7, b2 - bl2 * 0.62);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, radius * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ============================================================================
 * Realistic Washi-Tape Engine (Translucent + Torn Deckle Ends + Woven Patterns)
 * ========================================================================== */

type WashiPattern =
  | 'diagonalStripes'
  | 'dots'
  | 'gingham'
  | 'botanical'
  | 'starryGold'
  | 'scallopWave'
  | 'goldLine';

interface WashiStripOptions {
  baseColor: string;
  accentColor: string;
  secondaryColor?: string;
  pattern: WashiPattern;
  alpha?: number;
  seed: number;
}

function traceTornTapePolygon(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
  seed: number
): void {
  const rand = mulberry32(seed);
  const hl = length * 0.5;
  const hw = width * 0.5;
  const tearDepth = clamp(width * 0.18, 3, 7.5);
  const steps = 8;

  ctx.beginPath();
  // Top edge (left to right) with subtle hand-cut micro-waviness
  ctx.moveTo(-hl, -hw);
  const topSegs = 6;
  for (let i = 1; i <= topSegs; i++) {
    const tx = -hl + (length * i) / topSegs;
    const ty = -hw + (rand() - 0.5) * 0.65;
    ctx.lineTo(tx, ty);
  }

  // Right torn deckle edge (top to bottom)
  for (let i = 1; i < steps; i++) {
    const frac = i / steps;
    const ty = -hw + width * frac;
    const jag = (rand() - 0.42) * tearDepth;
    ctx.lineTo(hl + jag, ty);
  }
  ctx.lineTo(hl, hw);

  // Bottom edge (right to left)
  for (let i = 1; i <= topSegs; i++) {
    const tx = hl - (length * i) / topSegs;
    const ty = hw + (rand() - 0.5) * 0.65;
    ctx.lineTo(tx, ty);
  }

  // Left torn deckle edge (bottom to top)
  for (let i = 1; i < steps; i++) {
    const frac = i / steps;
    const ty = hw - width * frac;
    const jag = (rand() - 0.58) * tearDepth;
    ctx.lineTo(-hl + jag, ty);
  }
  ctx.closePath();
}

function drawWashiTapeStrip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  width: number,
  angleRad: number,
  opts: WashiStripOptions
): void {
  const alpha = opts.alpha ?? 0.82;
  const hl = length * 0.5;
  const hw = width * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  // Soft lifted paper contact shadow underneath tape
  ctx.save();
  ctx.shadowColor = 'rgba(28, 22, 16, 0.14)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0.8;
  ctx.shadowOffsetY = 1.6;
  ctx.globalAlpha = alpha * 0.92;
  traceTornTapePolygon(ctx, length, width, opts.seed);
  ctx.fillStyle = opts.baseColor;
  ctx.fill();
  ctx.restore();

  // Clip inside torn tape polygon for pattern + fiber sheen
  ctx.save();
  traceTornTapePolygon(ctx, length, width, opts.seed);
  ctx.clip();

  // Base translucent rice paper fill
  ctx.globalAlpha = alpha;
  ctx.fillStyle = opts.baseColor;
  ctx.fillRect(-hl - 10, -hw - 4, length + 20, width + 8);

  // Pattern layer
  if (opts.pattern === 'diagonalStripes') {
    ctx.strokeStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.58;
    const stripePitch = Math.max(7, width * 0.34);
    ctx.lineWidth = stripePitch * 0.38;
    for (let x = -hl - width; x <= hl + width; x += stripePitch) {
      ctx.beginPath();
      ctx.moveTo(x, -hw - 6);
      ctx.lineTo(x + width * 0.9, hw + 6);
      ctx.stroke();
    }
  } else if (opts.pattern === 'dots') {
    ctx.fillStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.62;
    const spacing = Math.max(9, width * 0.42);
    const dotR = Math.max(1.5, width * 0.085);
    let row = 0;
    for (let y = -hw + spacing * 0.32; y <= hw; y += spacing * 0.65) {
      const offset = row % 2 === 0 ? 0 : spacing * 0.5;
      for (let x = -hl - spacing; x <= hl + spacing; x += spacing) {
        ctx.beginPath();
        ctx.arc(x + offset, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      row++;
    }
  } else if (opts.pattern === 'gingham') {
    const pitch = Math.max(8, width * 0.36);
    ctx.fillStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.32;
    for (let x = -hl - pitch; x <= hl + pitch; x += pitch * 2) {
      ctx.fillRect(x, -hw - 2, pitch, width + 4);
    }
    for (let y = -hw; y <= hw; y += pitch * 1.45) {
      ctx.fillRect(-hl - 6, y, length + 12, pitch * 0.72);
    }
  } else if (opts.pattern === 'scallopWave') {
    ctx.strokeStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = Math.max(1, width * 0.045);
    const r = Math.max(6, width * 0.34);
    for (let row = 0; row < 3; row++) {
      const oy = -hw + (row + 0.7) * (r * 0.85);
      const oxShift = row % 2 === 0 ? 0 : r;
      for (let x = -hl - r * 2; x <= hl + r * 2; x += r * 2) {
        ctx.beginPath();
        ctx.arc(x + oxShift, oy, r, Math.PI, 0, false);
        ctx.stroke();
      }
    }
  } else if (opts.pattern === 'goldLine') {
    ctx.strokeStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.78;
    ctx.lineWidth = Math.max(1, width * 0.055);
    ctx.beginPath();
    ctx.moveTo(-hl - 8, -hw * 0.52);
    ctx.lineTo(hl + 8, -hw * 0.52);
    ctx.moveTo(-hl - 8, hw * 0.52);
    ctx.lineTo(hl + 8, hw * 0.52);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.45;
    ctx.lineWidth = Math.max(0.7, width * 0.03);
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(-hl - 8, 0);
    ctx.lineTo(hl + 8, 0);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (opts.pattern === 'botanical') {
    // Flowing delicate vine + alternating olive leaves & tiny 5-petal blossoms
    const motifStep = Math.max(24, width * 1.15);
    const leafCol = opts.accentColor;
    const bloomCol = opts.secondaryColor ?? '#f6d6c8';

    ctx.strokeStyle = leafCol;
    ctx.globalAlpha = alpha * 0.65;
    ctx.lineWidth = Math.max(0.9, width * 0.042);
    ctx.beginPath();
    ctx.moveTo(-hl - 10, 0);
    for (let x = -hl; x <= hl + motifStep; x += motifStep * 0.5) {
      const waveY = Math.sin(x / (motifStep * 0.35)) * (hw * 0.28);
      ctx.lineTo(x, waveY);
    }
    ctx.stroke();

    let idx = 0;
    for (let x = -hl + motifStep * 0.3; x <= hl; x += motifStep) {
      const stemY = Math.sin(x / (motifStep * 0.35)) * (hw * 0.28);
      // Leaf pair
      ctx.fillStyle = leafCol;
      ctx.globalAlpha = alpha * 0.66;
      const lr = Math.max(3.2, width * 0.21);
      ctx.beginPath();
      ctx.ellipse(x - lr * 0.6, stemY - lr * 0.72, lr * 0.85, lr * 0.36, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + lr * 0.35, stemY + lr * 0.72, lr * 0.82, lr * 0.34, 0.55, 0, Math.PI * 2);
      ctx.fill();

      // Tiny blossom every second motif
      if (idx % 2 === 0) {
        const bx = x + motifStep * 0.48;
        const by = -stemY * 0.65;
        const br = Math.max(2.4, width * 0.14);
        ctx.fillStyle = bloomCol;
        ctx.globalAlpha = alpha * 0.88;
        for (let p = 0; p < 5; p++) {
          const pa = (p * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(pa) * br * 0.6, by + Math.sin(pa) * br * 0.6, br * 0.48, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#d9a441';
        ctx.beginPath();
        ctx.arc(bx, by, br * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      idx++;
    }
  } else if (opts.pattern === 'starryGold') {
    const rand = mulberry32(opts.seed + 71);
    // Shimmering metallic gold-foil diagonal veins
    ctx.strokeStyle = opts.accentColor;
    ctx.globalAlpha = alpha * 0.52;
    ctx.lineWidth = Math.max(0.85, width * 0.038);
    const pitch = Math.max(24, width * 1.1);
    for (let x = -hl - width; x <= hl + width; x += pitch) {
      ctx.beginPath();
      ctx.moveTo(x, -hw - 4);
      ctx.lineTo(x + width * 0.75, hw + 4);
      ctx.stroke();
    }

    // Tiny constellations, stars & crescent moons inside tape
    const step = Math.max(22, width * 1.05);
    let idx = 0;
    for (let x = -hl + step * 0.35; x <= hl - step * 0.2; x += step) {
      const sy = (rand() - 0.5) * width * 0.52;
      if (idx % 3 === 0) {
        drawFourPointStar(ctx, x, sy, Math.max(3, width * 0.21), opts.accentColor, alpha * 0.95);
      } else if (idx % 3 === 1) {
        // Miniature crescent moon
        const mr = Math.max(2.6, width * 0.16);
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = opts.accentColor;
        ctx.beginPath();
        ctx.arc(x, sy, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = opts.baseColor;
        ctx.beginPath();
        ctx.arc(x + mr * 0.44, sy - mr * 0.22, mr * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Tiny gold star cluster
        ctx.fillStyle = opts.accentColor;
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.arc(x - 3, sy - 2, Math.max(1.1, width * 0.055), 0, Math.PI * 2);
        ctx.arc(x + 4, sy + 2.5, Math.max(0.9, width * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      idx++;
    }
  }

  // Subtle Japanese washi paper fiber texture + edge translucency highlight
  const fiberRand = mulberry32(opts.seed + 313);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 0.6;
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 14; i++) {
    const fx = (fiberRand() - 0.5) * length;
    const fy = (fiberRand() - 0.5) * width;
    const fl = 6 + fiberRand() * 14;
    const fa = (fiberRand() - 0.5) * 0.7;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
    ctx.stroke();
  }

  // Delicate top edge paper highlight & bottom edge sheen
  const sheen = ctx.createLinearGradient(0, -hw, 0, hw);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  sheen.addColorStop(0.18, 'rgba(255, 255, 255, 0.0)');
  sheen.addColorStop(0.84, 'rgba(0, 0, 0, 0.0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.07)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = sheen;
  ctx.fillRect(-hl - 10, -hw - 2, length + 20, width + 4);

  ctx.restore();
  ctx.restore();
}

/* ============================================================================
 * Style 1: Christmas Greeting Card (聖誕賀卡)
 * ========================================================================== */

function drawHollySprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  isDark: boolean,
  alpha = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  const leafDark = isDark ? '#3a7d5e' : '#255942';
  const leafLight = isDark ? '#549c79' : '#357458';
  const berryColor = isDark ? '#e04a4a' : '#c22b2b';
  const goldColor = isDark ? '#edd07b' : '#c99c3b';

  // Delicate golden pine needles behind holly
  ctx.strokeStyle = goldColor;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = alpha * 0.72;
  for (let i = -2; i <= 2; i++) {
    const a = -0.35 + i * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32);
    ctx.stroke();
  }

  // Three sculpted holly leaves
  const drawLeaf = (ang: number, len: number, col: string) => {
    ctx.save();
    ctx.rotate(ang);
    ctx.globalAlpha = alpha * 0.92;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.26, -len * 0.24, len * 0.45, -len * 0.12);
    ctx.quadraticCurveTo(len * 0.68, -len * 0.24, len * 0.82, -len * 0.08);
    ctx.quadraticCurveTo(len * 0.94, -len * 0.04, len, 0);
    ctx.quadraticCurveTo(len * 0.94, len * 0.04, len * 0.82, len * 0.08);
    ctx.quadraticCurveTo(len * 0.68, len * 0.24, len * 0.45, len * 0.12);
    ctx.quadraticCurveTo(len * 0.26, len * 0.24, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle midrib vein
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(len * 0.86, 0);
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(-0.72, 26, leafDark);
  drawLeaf(0.45, 24, leafLight);
  drawLeaf(1.38, 22, leafDark);

  // Three glossy crimson holly berries
  const berries: [number, number, number][] = [
    [2, 1, 4.1],
    [-4.5, 4.2, 3.8],
    [4.5, 6.2, 3.6],
  ];
  for (const [bx, by, br] of berries) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = berryColor;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 245, 245, 0.68)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.32, by - br * 0.32, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawChristmasTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  treeH: number,
  isDark: boolean
): void {
  const treeW = treeH * 0.64;
  ctx.save();
  ctx.translate(cx, baseY);

  // Gentle snowy ground hill under tree
  ctx.save();
  const snowGrad = ctx.createRadialGradient(0, 2, 2, 0, 2, treeW * 0.72);
  snowGrad.addColorStop(0, isDark ? 'rgba(235, 244, 255, 0.22)' : 'rgba(210, 226, 236, 0.42)');
  snowGrad.addColorStop(1, 'rgba(210, 226, 236, 0)');
  ctx.fillStyle = snowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, treeW * 0.68, treeH * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Warm wooden trunk
  const trunkW = treeW * 0.14;
  const trunkH = treeH * 0.14;
  ctx.fillStyle = isDark ? '#8b5e3c' : '#744c2e';
  ctx.beginPath();
  ctx.roundRect(-trunkW * 0.5, -trunkH, trunkW, trunkH, 2.5);
  ctx.fill();

  // 4 layered evergreen foliage tiers (bottom to top)
  const tiers = [
    { topY: -treeH * 0.46, botY: -trunkH * 0.85, halfW: treeW * 0.5, col: isDark ? '#27664c' : '#1e523d' },
    { topY: -treeH * 0.64, botY: -treeH * 0.34, halfW: treeW * 0.41, col: isDark ? '#2f7658' : '#246148' },
    { topY: -treeH * 0.8, botY: -treeH * 0.53, halfW: treeW * 0.32, col: isDark ? '#388766' : '#2d7255' },
    { topY: -treeH * 0.94, botY: -treeH * 0.71, halfW: treeW * 0.21, col: isDark ? '#459a76' : '#378464' },
  ];

  for (const t of tiers) {
    ctx.fillStyle = t.col;
    ctx.beginPath();
    ctx.moveTo(0, t.topY);
    ctx.quadraticCurveTo(t.halfW * 0.55, (t.topY + t.botY) * 0.54, t.halfW, t.botY);
    // Scalloped bottom pine hem
    ctx.quadraticCurveTo(t.halfW * 0.5, t.botY + treeH * 0.045, 0, t.botY + treeH * 0.018);
    ctx.quadraticCurveTo(-t.halfW * 0.5, t.botY + treeH * 0.045, -t.halfW, t.botY);
    ctx.quadraticCurveTo(-t.halfW * 0.55, (t.topY + t.botY) * 0.54, 0, t.topY);
    ctx.closePath();
    ctx.fill();
  }

  // Delicate golden tinsel garland swoops across tiers
  const gold = isDark ? '#f2d479' : '#d6a945';
  ctx.strokeStyle = gold;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = Math.max(1.1, treeH * 0.012);
  ctx.lineCap = 'round';
  const garlands: [number, number, number, number, number][] = [
    [-treeW * 0.2, -treeH * 0.73, 0, -treeH * 0.67, treeW * 0.21],
    [-treeW * 0.31, -treeH * 0.55, 0, -treeH * 0.47, treeW * 0.32],
    [-treeW * 0.42, -treeH * 0.36, 0, -treeH * 0.26, treeW * 0.43],
  ];
  for (const [x1, y1, cxG, cyG, x2] of garlands) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cxG, cyG, x2, y1 + treeH * 0.04);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Festive crimson & warm gold ornaments
  const ornaments: [number, number, string, number][] = [
    [-treeW * 0.14, -treeH * 0.67, '#d13838', 0.032],
    [treeW * 0.12, -treeH * 0.6, '#efc45e', 0.028],
    [-treeW * 0.22, -treeH * 0.46, '#efc45e', 0.032],
    [treeW * 0.04, -treeH * 0.42, '#d13838', 0.034],
    [treeW * 0.24, -treeH * 0.39, '#d13838', 0.03],
    [-treeW * 0.3, -treeH * 0.25, '#d13838', 0.033],
    [-treeW * 0.05, -treeH * 0.22, '#efc45e', 0.031],
    [treeW * 0.2, -treeH * 0.21, '#efc45e', 0.032],
  ];
  for (const [ox, oy, oCol, rFrac] of ornaments) {
    const r = Math.max(2.2, treeH * rFrac);
    ctx.fillStyle = oCol;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 252, 240, 0.72)';
    ctx.beginPath();
    ctx.arc(ox - r * 0.3, oy - r * 0.3, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing 5-point gold star topper
  const starY = -treeH * 0.96;
  const starR = Math.max(6, treeH * 0.088);
  const glow = ctx.createRadialGradient(0, starY, 1, 0, starY, starR * 2.5);
  glow.addColorStop(0, 'rgba(250, 218, 120, 0.58)');
  glow.addColorStop(1, 'rgba(250, 218, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, starY, starR * 2.5, 0, Math.PI * 2);
  ctx.fill();
  drawFivePointStar(ctx, 0, starY, starR, starR * 0.44, isDark ? '#fae087' : '#dfa938');

  ctx.restore();
}

function drawChristmasCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const snowColor = isDark ? '#e8f3ff' : '#85a6be';
  const goldColor = isDark ? '#ebd082' : '#c99c3b';

  // Soft cozy winter rim atmosphere
  ctx.save();
  const atm = ctx.createRadialGradient(0, 0, minDim * 0.22, 0, 0, Math.max(w, h) * 0.76);
  atm.addColorStop(0, 'rgba(255, 255, 255, 0)');
  atm.addColorStop(
    1,
    isDark
      ? `rgba(26, 72, 56, ${subtle ? 0.16 : 0.34})`
      : `rgba(182, 204, 194, ${subtle ? 0.14 : 0.28})`
  );
  ctx.fillStyle = atm;
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  ctx.restore();

  if (subtle) {
    // Coordinated subtle back-side holiday accents
    const s = clamp(minDim / 360, 0.55, 1.05);
    drawHollySprig(ctx, anchors.tl.x + 8, anchors.tl.y + 8, s * 0.82, 0.2, isDark, 0.55);
    drawSnowflake(ctx, anchors.tr.x - 10, anchors.tr.y + 12, clamp(minDim * 0.032, 8, 14), snowColor, 0.36);
    drawSnowflake(ctx, anchors.bl.x + 12, anchors.bl.y - 10, clamp(minDim * 0.028, 7, 12), snowColor, 0.32);
    drawFourPointStar(ctx, anchors.br.x - 12, anchors.br.y - 12, 6.5, goldColor, 0.45);
    return;
  }

  // Hero Christmas pine tree positioned to keep writing area spacious
  if (anchors.isWide) {
    const treeH = clamp(h * 0.48, 86, 220);
    const tx = safe.x + safe.width - treeH * 0.34;
    const baseY = safe.y + safe.height + h * 0.02;
    drawChristmasTree(ctx, tx, baseY, treeH, isDark);
  } else {
    const treeH = clamp(
      anchors.isNarrow ? w * 0.92 : Math.min(w, h) * 0.35,
      68,
      180
    );
    const baseY =
      shape === 'heart'
        ? safe.y + safe.height + h * 0.1
        : Math.min(anchors.bottomY - 6, safe.y + safe.height + h * 0.04);
    drawChristmasTree(ctx, 0, baseY, treeH, isDark);
  }

  // Holly corner sprig (top-left)
  const hollyScale = clamp(minDim / 330, 0.65, 1.25);
  drawHollySprig(
    ctx,
    anchors.tl.x + (anchors.isNarrow ? 6 : 10),
    anchors.tl.y + 8,
    hollyScale,
    0.22,
    isDark,
    0.94
  );
  if (!anchors.isNarrow) {
    drawHollySprig(
      ctx,
      anchors.tr.x - 10,
      anchors.tr.y + 8,
      hollyScale * 0.72,
      Math.PI - 0.35,
      isDark,
      0.78
    );
  }

  // Crisp snowflakes & gentle snow dots around outer perimeter
  const flakes: [number, number, number, number][] = anchors.isWide
    ? [
        [anchors.bl.x + w * 0.05, anchors.bl.y - h * 0.08, 0.036, 0.56],
        [anchors.tl.x + w * 0.22, anchors.topY + h * 0.05, 0.026, 0.44],
        [anchors.tr.x - w * 0.14, anchors.topY + h * 0.14, 0.032, 0.52],
        [anchors.bl.x + w * 0.2, anchors.bottomY - h * 0.05, 0.024, 0.42],
        [anchors.tr.x - w * 0.04, 0, 0.022, 0.4],
      ]
    : [
        [anchors.tl.x + w * 0.08, anchors.topY + h * 0.16, 0.032, 0.52],
        [anchors.tr.x - w * 0.08, anchors.topY + h * 0.12, 0.036, 0.55],
        [anchors.bl.x + w * 0.07, anchors.bottomY - h * 0.16, 0.028, 0.46],
        [anchors.br.x - w * 0.07, anchors.bottomY - h * 0.18, 0.026, 0.44],
      ];

  for (const [fx, fy, rf, alpha] of flakes) {
    drawSnowflake(ctx, fx, fy, clamp(minDim * rf, 7, 17), snowColor, alpha);
  }

  // Scattered subtle gold stars & soft falling snow specks in margins
  const rand = mulberry32(1225);
  for (let i = 0; i < 16; i++) {
    const edge = i % 4;
    let sx = 0;
    let sy = 0;
    if (edge === 0) {
      sx = (rand() - 0.5) * w * 0.84;
      sy = -h * (0.34 + rand() * 0.12);
    } else if (edge === 1) {
      sx = (rand() - 0.5) * w * 0.84;
      sy = h * (0.34 + rand() * 0.11);
    } else if (edge === 2) {
      sx = -w * (0.36 + rand() * 0.1);
      sy = (rand() - 0.5) * h * 0.72;
    } else {
      sx = w * (0.36 + rand() * 0.1);
      sy = (rand() - 0.5) * h * 0.72;
    }
    if (i % 4 === 0) {
      drawFourPointStar(ctx, sx, sy, clamp(minDim * 0.015, 3.5, 7), goldColor, 0.68);
    } else {
      ctx.save();
      ctx.fillStyle = snowColor;
      ctx.globalAlpha = 0.28 + rand() * 0.22;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.3 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/* ============================================================================
 * Style 2: Birthday Card with Cake (生日蛋糕卡)
 * ========================================================================== */

function drawBuntingGarland(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sag: number,
  flagCount: number,
  isDark: boolean,
  alpha = 0.92
): void {
  const palette = isDark
    ? ['#f0938c', '#f5cf76', '#8ec7a8', '#8fc0e0', '#c9aee0']
    : ['#e57e78', '#efc05a', '#78b393', '#7aabcf', '#b596cf'];

  const ctrlX = (x1 + x2) * 0.5;
  const ctrlY = (y1 + y2) * 0.5 + sag;

  ctx.save();
  ctx.globalAlpha = alpha;
  // Twine string
  ctx.strokeStyle = isDark ? 'rgba(240, 224, 196, 0.55)' : 'rgba(130, 108, 86, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
  ctx.stroke();

  const span = Math.hypot(x2 - x1, y2 - y1);
  const flagH = clamp(span * 0.088, 9, 20);

  const evalQuad = (t: number) => {
    const inv = 1 - t;
    return {
      x: inv * inv * x1 + 2 * inv * t * ctrlX + t * t * x2,
      y: inv * inv * y1 + 2 * inv * t * ctrlY + t * t * y2,
    };
  };

  for (let i = 0; i < flagCount; i++) {
    const t0 = 0.06 + (i / flagCount) * 0.88;
    const t1 = 0.06 + ((i + 0.82) / flagCount) * 0.88;
    const p0 = evalQuad(t0);
    const p1 = evalQuad(t1);
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    // Perpendicular pointing downward
    let nx = -dy / len;
    let ny = dx / len;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const tipX = midX + nx * flagH;
    const tipY = midY + ny * flagH;

    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();

    // Subtle tiny highlight dot on each pennant
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(midX + nx * flagH * 0.34, midY + ny * flagH * 0.34, Math.max(1, flagH * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBirthdayCake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  cakeW: number,
  isDark: boolean
): void {
  const tier1W = cakeW;
  const tier1H = cakeW * 0.34;
  const tier2W = cakeW * 0.68;
  const tier2H = cakeW * 0.28;
  const plateY = -cakeW * 0.06;

  ctx.save();
  ctx.translate(cx, baseY);

  // Soft golden candlelight ambient glow behind candles
  const candleTopY = plateY - tier1H - tier2H - cakeW * 0.22;
  const aura = ctx.createRadialGradient(0, candleTopY, 2, 0, candleTopY, cakeW * 0.72);
  aura.addColorStop(0, isDark ? 'rgba(255, 214, 118, 0.28)' : 'rgba(250, 198, 92, 0.24)');
  aura.addColorStop(1, 'rgba(250, 198, 92, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, candleTopY, cakeW * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // Elegant cake stand / plate
  const plateColor = isDark ? '#d9c7a8' : '#d6c1a2';
  const plateRim = isDark ? '#f0e2c8' : '#b89f7d';
  ctx.fillStyle = plateRim;
  ctx.beginPath();
  ctx.roundRect(-cakeW * 0.12, plateY, cakeW * 0.24, cakeW * 0.06, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, plateY + cakeW * 0.06, cakeW * 0.26, cakeW * 0.032, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = plateColor;
  ctx.beginPath();
  ctx.ellipse(0, plateY, cakeW * 0.6, cakeW * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = plateRim;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Helper for frosted cake tier with scalloped dripping buttercream
  const drawTier = (
    tw: number,
    th: number,
    bottomY: number,
    spongeColor: string,
    ribbonColor: string,
    icingColor: string
  ) => {
    const x = -tw * 0.5;
    const y = bottomY - th;
    const r = Math.max(4, tw * 0.06);

    // Sponge body
    ctx.fillStyle = spongeColor;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, th, [r, r, r * 0.6, r * 0.6]);
    ctx.fill();

    // Subtle pastel ribbon band around middle
    ctx.fillStyle = ribbonColor;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y + th * 0.56, tw, th * 0.18);
    ctx.globalAlpha = 1;

    // Cream frosting cap + scalloped drips
    ctx.fillStyle = icingColor;
    const dripCount = Math.max(4, Math.round(tw / 16));
    const step = tw / dripCount;
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + tw - r, y);
    ctx.quadraticCurveTo(x + tw, y, x + tw, y + r);
    ctx.lineTo(x + tw, y + th * 0.34);
    for (let i = dripCount - 1; i >= 0; i--) {
      const rx = x + (i + 1) * step;
      const lx = x + i * step;
      const mid = (lx + rx) * 0.5;
      const dripExtra = i % 2 === 0 ? th * 0.16 : th * 0.06;
      ctx.quadraticCurveTo(mid, y + th * 0.44 + dripExtra, lx, y + th * 0.32);
    }
    ctx.closePath();
    ctx.fill();

    // Delicate pearl frosting dots along bottom rim
    ctx.fillStyle = icingColor;
    const pearlStep = Math.max(6, tw / 9);
    const pearlR = Math.max(1.5, tw * 0.022);
    for (let px = x + pearlStep * 0.5; px <= x + tw - pearlStep * 0.4; px += pearlStep) {
      ctx.beginPath();
      ctx.arc(px, bottomY - pearlR * 0.6, pearlR, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Bottom tier
  drawTier(
    tier1W,
    tier1H,
    plateY,
    isDark ? '#f2d8bc' : '#f4d9b8',
    '#e88b84',
    isDark ? '#fff7ef' : '#fffaf3'
  );
  // Top tier
  drawTier(
    tier2W,
    tier2H,
    plateY - tier1H,
    isDark ? '#f5cfc4' : '#f5c7bc',
    '#f0c665',
    isDark ? '#fff3eb' : '#fff5ee'
  );

  // Two cute berries / cherries perched on tier edges
  const topY = plateY - tier1H - tier2H;
  const berryR = Math.max(2.6, cakeW * 0.036);
  for (const bx of [-tier2W * 0.36, tier2W * 0.36]) {
    ctx.fillStyle = '#d94854';
    ctx.beginPath();
    ctx.arc(bx, topY - berryR * 0.5, berryR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.arc(bx - berryR * 0.3, topY - berryR * 0.8, berryR * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Three slender striped birthday candles with glowing teardrop flames
  const candleOffsets = [-tier2W * 0.22, 0, tier2W * 0.22];
  const candleCols = ['#e57e78', '#78b393', '#7aabcf'];
  const candleW = Math.max(3.6, cakeW * 0.048);
  const candleH = Math.max(14, cakeW * 0.2);

  candleOffsets.forEach((ox, idx) => {
    const ch = idx === 1 ? candleH * 1.12 : candleH * 0.94;
    const cyTop = topY - ch;

    // Candle body
    ctx.fillStyle = '#fffaf2';
    ctx.beginPath();
    ctx.roundRect(ox - candleW * 0.5, cyTop, candleW, ch, 1.5);
    ctx.fill();

    // Diagonal candy stripes on candle
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(ox - candleW * 0.5, cyTop, candleW, ch, 1.5);
    ctx.clip();
    ctx.strokeStyle = candleCols[idx];
    ctx.lineWidth = Math.max(1.4, candleW * 0.38);
    for (let sy = cyTop - candleW; sy < topY + candleW; sy += candleW * 1.55) {
      ctx.beginPath();
      ctx.moveTo(ox - candleW, sy);
      ctx.lineTo(ox + candleW, sy + candleW * 0.85);
      ctx.stroke();
    }
    ctx.restore();

    // Tiny wick
    ctx.strokeStyle = '#4a3d33';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(ox, cyTop);
    ctx.lineTo(ox, cyTop - 3);
    ctx.stroke();

    // Warm flame halo
    const flameY = cyTop - 3 - candleW * 0.72;
    const flameR = Math.max(3.2, candleW * 0.75);
    const halo = ctx.createRadialGradient(ox, flameY, 0.5, ox, flameY, flameR * 2.8);
    halo.addColorStop(0, 'rgba(255, 210, 96, 0.65)');
    halo.addColorStop(1, 'rgba(255, 210, 96, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ox, flameY, flameR * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Outer amber teardrop flame
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(ox, cyTop - 2.5);
    ctx.quadraticCurveTo(ox + flameR * 0.82, flameY + flameR * 0.25, ox, flameY - flameR * 1.05);
    ctx.quadraticCurveTo(ox - flameR * 0.82, flameY + flameR * 0.25, ox, cyTop - 2.5);
    ctx.fill();

    // Bright inner core
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(ox, flameY + flameR * 0.15, flameR * 0.28, flameR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawBirthdayCakeCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);

  // Soft warm pastel celebratory vignette
  ctx.save();
  const glow = ctx.createRadialGradient(0, h * 0.18, minDim * 0.1, 0, 0, Math.max(w, h) * 0.78);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(
    1,
    isDark
      ? `rgba(235, 160, 128, ${subtle ? 0.08 : 0.16})`
      : `rgba(246, 206, 178, ${subtle ? 0.12 : 0.25})`
  );
  ctx.fillStyle = glow;
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  ctx.restore();

  if (subtle) {
    // Tasteful coordinated bunting corner & light confetti on back
    drawBuntingGarland(
      ctx,
      anchors.tl.x - 8,
      anchors.topY + 12,
      anchors.tl.x + w * 0.34,
      anchors.topY - 2,
      14,
      4,
      isDark,
      0.52
    );
    const confettiCols = ['#e57e78', '#efc05a', '#78b393', '#7aabcf'];
    const pts: [number, number][] = [
      [anchors.tr.x - 10, anchors.tr.y + 12],
      [anchors.tr.x - 24, anchors.tr.y + 22],
      [anchors.bl.x + 14, anchors.bl.y - 12],
      [anchors.br.x - 14, anchors.br.y - 14],
    ];
    pts.forEach(([px, py], i) => {
      ctx.save();
      ctx.fillStyle = confettiCols[i % confettiCols.length];
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    return;
  }

  // Festive bunting garlands draped at upper corners
  if (anchors.isWide) {
    drawBuntingGarland(
      ctx,
      -w * 0.49,
      -h * 0.28,
      -w * 0.06,
      -h * 0.48,
      h * 0.08,
      6,
      isDark
    );
    drawBuntingGarland(
      ctx,
      w * 0.06,
      -h * 0.48,
      w * 0.49,
      -h * 0.28,
      h * 0.08,
      6,
      isDark
    );
  } else if (anchors.isNarrow) {
    drawBuntingGarland(
      ctx,
      -w * 0.46,
      anchors.topY + 8,
      w * 0.46,
      anchors.topY + 8,
      16,
      5,
      isDark
    );
  } else {
    drawBuntingGarland(
      ctx,
      anchors.tl.x - w * 0.06,
      anchors.tl.y + h * 0.08,
      anchors.tr.x + w * 0.06,
      anchors.tr.y + h * 0.08,
      h * 0.075,
      7,
      isDark
    );
  }

  // Illustrated birthday cake (right-bottom on wide cards, centered bottom on portrait/square/shaped)
  if (anchors.isWide) {
    const cakeW = clamp(Math.min(w * 0.23, h * 0.36), 66, 152);
    const cx = safe.x + safe.width - cakeW * 0.56;
    const baseY = safe.y + safe.height + h * 0.025;
    drawBirthdayCake(ctx, cx, baseY, cakeW, isDark);
  } else {
    const cakeW = clamp(
      anchors.isNarrow ? w * 0.62 : Math.min(w, h) * 0.31,
      56,
      138
    );
    const baseY =
      shape === 'heart'
        ? safe.y + safe.height + h * 0.09
        : Math.min(anchors.bottomY - 4, safe.y + safe.height + h * 0.04);
    drawBirthdayCake(ctx, 0, baseY, cakeW, isDark);
  }

  // Tasteful pastel confetti & golden sparkles framing the outer perimeter
  const rand = mulberry32(808);
  const confettiPalette = ['#e57e78', '#efc05a', '#78b393', '#7aabcf', '#c29ed6'];
  for (let i = 0; i < 22; i++) {
    // Keep center clear by placing confetti in outer ring
    const angle = (i / 22) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const rx = w * (0.37 + rand() * 0.09);
    const ry = h * (0.35 + rand() * 0.1);
    const px = Math.cos(angle) * rx;
    const py = Math.sin(angle) * ry;
    const col = confettiPalette[i % confettiPalette.length];

    if (i % 5 === 0) {
      drawFourPointStar(ctx, px, py, clamp(minDim * 0.017, 4, 8), '#e6b84c', 0.78);
    } else if (i % 3 === 0) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.roundRect(-3.6, -1.6, 7.2, 3.2, 1.2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + rand() * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/* ============================================================================
 * Style 3: Pastel Geometric / Striped Washi-Tape Collage (粉彩紙膠帶)
 * ========================================================================== */

function drawWashiPastelCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const tapeW = clamp(minDim * 0.072, 14, 30);
  const cornerLen = clamp(minDim * 0.34, 62, 155);
  const alphaBoost = subtle ? 0.66 : 0.84;

  // Soft pastel washi palette (brightened slightly for dark papers)
  const roseBase = isDark ? '#d98f9a' : '#f2b8c0';
  const roseAcc = isDark ? '#fff0f2' : '#ffffff';
  const mintBase = isDark ? '#88bfa6' : '#b7decb';
  const mintAcc = isDark ? '#effaf5' : '#5f9a7f';
  const butterBase = isDark ? '#dfb977' : '#f5dca4';
  const butterAcc = isDark ? '#9e7232' : '#d6a44e';
  const skyBase = isDark ? '#8cb2cf' : '#bcd7ec';
  const skyAcc = isDark ? '#eff7fc' : '#6c99bc';

  if (subtle) {
    // Tasteful 2-corner diagonal washi tape hold for back side
    drawWashiTapeStrip(ctx, anchors.tl.x, anchors.tl.y, cornerLen * 0.85, tapeW * 0.85, -0.72, {
      baseColor: roseBase,
      accentColor: roseAcc,
      pattern: 'diagonalStripes',
      alpha: alphaBoost,
      seed: 101,
    });
    drawWashiTapeStrip(ctx, anchors.br.x, anchors.br.y, cornerLen * 0.85, tapeW * 0.85, -0.74, {
      baseColor: mintBase,
      accentColor: mintAcc,
      pattern: 'dots',
      alpha: alphaBoost,
      seed: 102,
    });
    return;
  }

  // Subtle stationery note-paper inner framing wash
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(255, 245, 230, 0.14)' : 'rgba(166, 142, 118, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    safe.x - 4,
    safe.y - 4,
    safe.width + 8,
    safe.height + 8
  );
  ctx.restore();

  // Layered top-left corner collage (two overlapping translucent strips!)
  drawWashiTapeStrip(
    ctx,
    anchors.tl.x + tapeW * 0.3,
    anchors.tl.y - tapeW * 0.15,
    cornerLen * 1.06,
    tapeW,
    -0.68,
    {
      baseColor: roseBase,
      accentColor: roseAcc,
      pattern: 'diagonalStripes',
      alpha: 0.82,
      seed: 201,
    }
  );
  drawWashiTapeStrip(
    ctx,
    anchors.tl.x - tapeW * 0.1,
    anchors.tl.y + tapeW * 0.65,
    cornerLen * 0.78,
    tapeW * 0.76,
    -0.14,
    {
      baseColor: butterBase,
      accentColor: butterAcc,
      pattern: 'gingham',
      alpha: 0.78,
      seed: 202,
    }
  );

  // Top-right corner strip
  drawWashiTapeStrip(
    ctx,
    anchors.tr.x - tapeW * 0.12,
    anchors.tr.y + tapeW * 0.08,
    cornerLen * 0.92,
    tapeW * 0.9,
    0.72,
    {
      baseColor: skyBase,
      accentColor: skyAcc,
      pattern: 'scallopWave',
      alpha: 0.82,
      seed: 203,
    }
  );

  // Bottom-right layered corner collage
  drawWashiTapeStrip(
    ctx,
    anchors.br.x - tapeW * 0.2,
    anchors.br.y + tapeW * 0.05,
    cornerLen * 1.05,
    tapeW,
    -0.66,
    {
      baseColor: mintBase,
      accentColor: mintAcc,
      pattern: 'dots',
      alpha: 0.84,
      seed: 204,
    }
  );
  drawWashiTapeStrip(
    ctx,
    anchors.br.x - tapeW * 0.95,
    anchors.br.y - tapeW * 0.2,
    cornerLen * 0.74,
    tapeW * 0.72,
    0.16,
    {
      baseColor: roseBase,
      accentColor: '#d97c8a',
      pattern: 'goldLine',
      alpha: 0.74,
      seed: 205,
    }
  );

  // Bottom-left balancing tape strip
  drawWashiTapeStrip(
    ctx,
    anchors.bl.x + tapeW * 0.15,
    anchors.bl.y - tapeW * 0.06,
    cornerLen * 0.88,
    tapeW * 0.84,
    0.68,
    {
      baseColor: butterBase,
      accentColor: butterAcc,
      pattern: 'gingham',
      alpha: 0.82,
      seed: 206,
    }
  );

  // Small horizontal top-center "taped note" accent on non-narrow cards
  if (!anchors.isNarrow && shape !== 'heart') {
    drawWashiTapeStrip(
      ctx,
      0,
      anchors.topY + tapeW * 0.15,
      clamp(w * 0.24, 52, 118),
      tapeW * 0.68,
      -0.04,
      {
        baseColor: mintBase,
        accentColor: '#ffffff',
        pattern: 'diagonalStripes',
        alpha: 0.74,
        seed: 207,
      }
    );
  }
}

/* ============================================================================
 * Style 4: Botanical / Floral Washi-Tape Frame (花草紙膠帶)
 * ========================================================================== */

function drawWashiBotanicalCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const bandW = clamp(minDim * 0.082, 16, 32);

  const sageBase = isDark ? '#54735e' : '#cfe0ce';
  const sageLeaf = isDark ? '#b4d8b8' : '#4a7357';
  const bloomLight = isDark ? '#ffe8df' : '#fff7f2';
  const linenBase = isDark ? '#a89276' : '#e6d7be';
  const linenAcc = isDark ? '#f5dc9e' : '#9c7c4e';
  const blushBase = isDark ? '#a67478' : '#ebd0ce';
  const blushLeaf = isDark ? '#f5d2d4' : '#8f595e';

  if (subtle) {
    // Soft horizontal botanical tape strip along bottom edge + single kraft corner
    drawWashiTapeStrip(
      ctx,
      0,
      anchors.bottomY - bandW * 0.25,
      clamp(w * 0.56, 84, 260),
      bandW * 0.78,
      0.015,
      {
        baseColor: sageBase,
        accentColor: sageLeaf,
        secondaryColor: bloomLight,
        pattern: 'botanical',
        alpha: 0.65,
        seed: 301,
      }
    );
    drawWashiTapeStrip(
      ctx,
      anchors.tr.x - 4,
      anchors.tr.y + 4,
      clamp(minDim * 0.28, 48, 110),
      bandW * 0.66,
      0.72,
      {
        baseColor: linenBase,
        accentColor: linenAcc,
        pattern: 'goldLine',
        alpha: 0.62,
        seed: 302,
      }
    );
    return;
  }

  // Main horizontal botanical washi bands framing top and bottom
  const topLen = anchors.isNarrow ? w * 0.88 : clamp(w * 0.76, 110, w * 0.86);
  const botLen = anchors.isNarrow ? w * 0.86 : clamp(w * 0.72, 105, w * 0.84);

  drawWashiTapeStrip(
    ctx,
    -w * 0.04,
    anchors.topY + bandW * 0.35,
    topLen,
    bandW,
    -0.022,
    {
      baseColor: sageBase,
      accentColor: sageLeaf,
      secondaryColor: bloomLight,
      pattern: 'botanical',
      alpha: 0.84,
      seed: 311,
    }
  );

  drawWashiTapeStrip(
    ctx,
    w * 0.04,
    anchors.bottomY - bandW * 0.35,
    botLen,
    bandW,
    0.02,
    {
      baseColor: blushBase,
      accentColor: blushLeaf,
      secondaryColor: '#fff5e6',
      pattern: 'botanical',
      alpha: 0.82,
      seed: 312,
    }
  );

  // Overlapping slim kraft/linen gold-line masking tape holding opposing corners
  const crossLen = clamp(minDim * 0.3, 54, 130);
  drawWashiTapeStrip(
    ctx,
    anchors.tl.x + bandW * 0.25,
    anchors.tl.y + bandW * 0.38,
    crossLen,
    bandW * 0.62,
    -0.78,
    {
      baseColor: linenBase,
      accentColor: linenAcc,
      pattern: 'goldLine',
      alpha: 0.8,
      seed: 313,
    }
  );

  drawWashiTapeStrip(
    ctx,
    anchors.br.x - bandW * 0.25,
    anchors.br.y - bandW * 0.38,
    crossLen,
    bandW * 0.62,
    -0.74,
    {
      baseColor: linenBase,
      accentColor: linenAcc,
      pattern: 'goldLine',
      alpha: 0.8,
      seed: 314,
    }
  );

  // Vertical slim sage accent tape on one side for wide cards
  if (anchors.isWide) {
    drawWashiTapeStrip(
      ctx,
      -w * 0.43,
      h * 0.04,
      clamp(h * 0.42, 74, 180),
      bandW * 0.56,
      Math.PI * 0.5 - 0.03,
      {
        baseColor: linenBase,
        accentColor: sageLeaf,
        pattern: 'dots',
        alpha: 0.68,
        seed: 315,
      }
    );
  }
}

/* ============================================================================
 * Style 5: Gold-Foil Starry Washi-Tape Collage (星夜金箔膠帶)
 * ========================================================================== */

function drawWashiStarryGoldCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const tapeW = clamp(minDim * 0.078, 15, 32);
  const len = clamp(minDim * 0.38, 66, 170);

  const navyBase = isDark ? '#3a4c78' : '#263456';
  const plumBase = isDark ? '#5b4573' : '#4a3860';
  const champagneBase = isDark ? '#c9b389' : '#e6d6b5';
  const goldFoil = isDark ? '#fae294' : '#e8c468';
  const deepGold = '#b88c34';

  if (subtle) {
    drawWashiTapeStrip(ctx, anchors.tl.x, anchors.tl.y, len * 0.82, tapeW * 0.8, -0.7, {
      baseColor: navyBase,
      accentColor: goldFoil,
      pattern: 'starryGold',
      alpha: 0.66,
      seed: 401,
    });
    drawWashiTapeStrip(ctx, anchors.br.x, anchors.br.y, len * 0.82, tapeW * 0.8, -0.72, {
      baseColor: champagneBase,
      accentColor: deepGold,
      pattern: 'goldLine',
      alpha: 0.64,
      seed: 402,
    });
    return;
  }

  // Top-left overlapping nocturnal navy + champagne gold-pinstripe strips
  drawWashiTapeStrip(
    ctx,
    anchors.tl.x + tapeW * 0.35,
    anchors.tl.y - tapeW * 0.05,
    len * 1.08,
    tapeW,
    -0.66,
    {
      baseColor: navyBase,
      accentColor: goldFoil,
      pattern: 'starryGold',
      alpha: 0.88,
      seed: 411,
    }
  );
  drawWashiTapeStrip(
    ctx,
    anchors.tl.x + tapeW * 0.1,
    anchors.tl.y + tapeW * 0.72,
    len * 0.76,
    tapeW * 0.62,
    -0.08,
    {
      baseColor: champagneBase,
      accentColor: deepGold,
      pattern: 'goldLine',
      alpha: 0.82,
      seed: 412,
    }
  );

  // Top-right plum starry strip
  drawWashiTapeStrip(
    ctx,
    anchors.tr.x - tapeW * 0.18,
    anchors.tr.y + tapeW * 0.1,
    len * 0.92,
    tapeW * 0.86,
    0.72,
    {
      baseColor: plumBase,
      accentColor: goldFoil,
      pattern: 'starryGold',
      alpha: 0.85,
      seed: 413,
    }
  );

  // Bottom-right layered indigo & champagne collage
  drawWashiTapeStrip(
    ctx,
    anchors.br.x - tapeW * 0.3,
    anchors.br.y + tapeW * 0.05,
    len * 1.08,
    tapeW,
    -0.68,
    {
      baseColor: navyBase,
      accentColor: goldFoil,
      pattern: 'starryGold',
      alpha: 0.88,
      seed: 414,
    }
  );
  drawWashiTapeStrip(
    ctx,
    anchors.br.x - tapeW * 0.92,
    anchors.br.y - tapeW * 0.32,
    len * 0.7,
    tapeW * 0.58,
    0.1,
    {
      baseColor: champagneBase,
      accentColor: deepGold,
      pattern: 'goldLine',
      alpha: 0.8,
      seed: 415,
    }
  );

  // Bottom-left starry tape accent
  drawWashiTapeStrip(
    ctx,
    anchors.bl.x + tapeW * 0.15,
    anchors.bl.y - tapeW * 0.08,
    len * 0.86,
    tapeW * 0.82,
    0.7,
    {
      baseColor: plumBase,
      accentColor: goldFoil,
      pattern: 'starryGold',
      alpha: 0.84,
      seed: 416,
    }
  );

  // Loose gold-foil stardust sparkles drifting just beyond tape corners
  const sparkCoords: [number, number, number][] = [
    [anchors.tl.x + len * 0.44, anchors.tl.y + tapeW * 0.95, 5.5],
    [anchors.tr.x - len * 0.38, anchors.tr.y + tapeW * 1.05, 4.8],
    [anchors.br.x - len * 0.45, anchors.br.y - tapeW * 0.95, 5.5],
    [anchors.bl.x + len * 0.38, anchors.bl.y - tapeW * 1.0, 4.6],
  ];
  for (const [sx, sy, sr] of sparkCoords) {
    drawFourPointStar(ctx, sx, sy, sr, goldFoil, 0.78);
  }
}

/* ============================================================================
 * Style 6: Botanical Eucalyptus & Blossom Sprigs (植萃花葉框)
 * ========================================================================== */

function drawBotanicalSprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  isDark: boolean,
  alpha = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);

  const stemCol = isDark ? '#8fb398' : '#567860';
  const leafA = isDark ? '#78a68a' : '#6c967a';
  const leafB = isDark ? '#98baa2' : '#8fb098';
  const bloomCol = isDark ? '#f5d4d0' : '#f2c8c2';
  const goldDot = isDark ? '#ebd082' : '#cfa34e';

  // Primary arching organic branch
  ctx.strokeStyle = stemCol;
  ctx.globalAlpha = alpha * 0.85;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(28, -10, 62, 6, 98, 28);
  ctx.stroke();

  // Secondary delicate twig
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(14, -3);
  ctx.quadraticCurveTo(32, 22, 48, 48);
  ctx.stroke();

  // Soft watercolor-feel eucalyptus leaves along main stem
  const leaves: [number, number, number, number, number, string][] = [
    [22, -6, 11, 5.2, -0.82, leafA],
    [36, 1, 10.5, 4.8, 0.72, leafB],
    [52, 4, 11.5, 5.4, -0.68, leafB],
    [66, 13, 10, 4.8, 0.82, leafA],
    [82, 18, 9.2, 4.2, -0.52, leafA],
    [98, 28, 7.5, 3.6, 0.38, leafB],
    // Secondary twig leaves
    [24, 14, 9.2, 4.5, 0.45, leafB],
    [36, 30, 8.8, 4.2, 1.55, leafA],
    [48, 48, 7.4, 3.6, 0.95, leafB],
  ];

  for (const [lx, ly, rx, ry, ang, col] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha * 0.72;
    ctx.beginPath();
    ctx.ellipse(rx * 0.65, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Leaf central highlight vein
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(rx * 1.4, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Two delicate watercolor blossoms tucked near stem base
  const drawBlossom = (bx: number, by: number, r: number) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = bloomCol;
    ctx.globalAlpha = alpha * 0.86;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.52, r * 0.38, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = goldDot;
    ctx.globalAlpha = alpha * 0.95;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawBlossom(12, 10, 8.2);
  drawBlossom(42, -10, 6.2);

  // Delicate golden berry accents
  ctx.fillStyle = goldDot;
  ctx.globalAlpha = alpha * 0.8;
  for (const [gx, gy, gr] of [
    [58, -4, 2.2],
    [74, 28, 2.0],
    [28, 36, 2.1],
  ]) {
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBotanicalWreathCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const scale = clamp(minDim / 330, 0.58, 1.32);

  // Subtle delicate organic sage frame accent
  if (!subtle) {
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(152, 186, 162, 0.22)' : 'rgba(108, 150, 122, 0.22)';
    ctx.lineWidth = 1;
    const pad = clamp(minDim * 0.06, 14, 26);
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.5 - pad, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape === 'landscape' || shape === 'portrait' || shape === 'square' || shape === 'rounded') {
      ctx.beginPath();
      ctx.roundRect(-w * 0.5 + pad, -h * 0.5 + pad, w - pad * 2, h - pad * 2, 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  const alpha = subtle ? 0.52 : 0.94;
  drawBotanicalSprig(ctx, anchors.tl.x - 4, anchors.tl.y - 2, scale * (subtle ? 0.72 : 1), 0.18, isDark, alpha);
  drawBotanicalSprig(ctx, anchors.br.x + 4, anchors.br.y + 2, scale * (subtle ? 0.72 : 1), Math.PI + 0.18, isDark, alpha);
}

/* ============================================================================
 * Style 7: Starry Crescent Night (星月夜語)
 * ========================================================================== */

function drawStarryNightCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);
  const moonColor = isDark ? '#f7dfa0' : '#c99b3c';
  const inkLine = isDark ? 'rgba(232, 212, 162, 0.34)' : 'rgba(62, 82, 128, 0.28)';
  const starCol = isDark ? '#fae6ad' : '#4a6194';
  const cloudCol = isDark ? 'rgba(180, 198, 232, 0.13)' : 'rgba(120, 146, 194, 0.14)';

  // Atmospheric twilight wash in upper-right corner
  const moonX = anchors.isNarrow ? 0 : anchors.tr.x - minDim * 0.08;
  const moonY = anchors.isNarrow ? anchors.topY + minDim * 0.14 : anchors.tr.y + minDim * 0.08;
  const moonR = clamp(minDim * (subtle ? 0.052 : 0.082), 13, 34);

  ctx.save();
  const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 4.4);
  halo.addColorStop(
    0,
    isDark
      ? `rgba(247, 223, 160, ${subtle ? 0.12 : 0.22})`
      : `rgba(222, 192, 124, ${subtle ? 0.12 : 0.24})`
  );
  halo.addColorStop(1, 'rgba(222, 192, 124, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  ctx.restore();

  // Crisp concave crescent moon via exact two-circle intersection arcs (no background-color punch needed)
  ctx.save();
  ctx.translate(moonX, moonY);
  ctx.rotate(-0.32);
  ctx.globalAlpha = subtle ? 0.56 : 0.92;
  ctx.fillStyle = moonColor;
  const cutOffset = moonR * 0.42;
  const cutR = moonR * 0.84;
  const ix = (moonR * moonR - cutR * cutR + cutOffset * cutOffset) / (2 * cutOffset);
  const iy = Math.sqrt(Math.max(0, moonR * moonR - ix * ix));
  const outerTop = Math.atan2(-iy, ix);
  const outerBot = Math.atan2(iy, ix);
  const innerBot = Math.atan2(iy, ix - cutOffset);
  const innerTop = Math.atan2(-iy, ix - cutOffset);
  ctx.beginPath();
  // Outer long arc (~248°) sweeping counter-clockwise around the left rim
  ctx.arc(0, 0, moonR, outerTop, outerBot, true);
  // Inner concave arc sweeping clockwise along the cutout circle back to the top tip
  ctx.arc(cutOffset, 0, cutR, innerBot, innerTop, false);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Delicate constellation line & star nodes in opposite upper corner
  const nodes: [number, number][] = [
    [anchors.tl.x + w * 0.04, anchors.tl.y + h * 0.09],
    [anchors.tl.x + w * 0.15, anchors.tl.y + h * 0.03],
    [anchors.tl.x + w * 0.23, anchors.tl.y + h * 0.11],
    [anchors.tl.x + w * 0.11, anchors.tl.y + h * 0.19],
  ];

  ctx.save();
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = 0.85;
  ctx.globalAlpha = subtle ? 0.55 : 0.9;
  ctx.beginPath();
  nodes.forEach(([nx, ny], idx) => {
    if (idx === 0) ctx.moveTo(nx, ny);
    else ctx.lineTo(nx, ny);
  });
  ctx.stroke();

  nodes.forEach(([nx, ny], idx) => {
    drawFourPointStar(ctx, nx, ny, idx === 1 ? 5.2 : 3.8, starCol, subtle ? 0.5 : 0.85);
  });
  ctx.restore();

  if (subtle) return;

  // Additional twinkling perimeter stars
  const rand = mulberry32(909);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rand() * 0.2;
    const px = Math.cos(a) * w * (0.37 + rand() * 0.08);
    const py = Math.sin(a) * h * (0.36 + rand() * 0.08);
    if (i % 3 === 0) {
      drawFourPointStar(ctx, px, py, 3.2 + rand() * 3.4, moonColor, 0.72);
    } else {
      ctx.save();
      ctx.fillStyle = starCol;
      ctx.globalAlpha = 0.35 + rand() * 0.35;
      ctx.beginPath();
      ctx.arc(px, py, 1.1 + rand() * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Soft poetic translucent cloud wisps along the very bottom margin
  const drawCloudWisp = (cx: number, cy: number, cw: number) => {
    ctx.save();
    ctx.fillStyle = cloudCol;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw * 0.5, cw * 0.14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - cw * 0.22, cy - cw * 0.05, cw * 0.28, cw * 0.12, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.2, cy - cw * 0.04, cw * 0.3, cw * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawCloudWisp(-w * 0.2, anchors.bottomY - h * 0.03, clamp(w * 0.28, 60, 145));
  drawCloudWisp(w * 0.22, anchors.bottomY - h * 0.05, clamp(w * 0.24, 54, 125));
}

/* ============================================================================
 * Style 8: Sakura Petal Drift (櫻花紛飛)
 * ========================================================================== */

function drawSakuraFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rotation: number,
  isDark: boolean,
  alpha = 0.9
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  const petalOuter = isDark ? '#f5b8c6' : '#f7c5d0';
  const petalInner = isDark ? '#e6889e' : '#eb9db0';

  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    const grad = ctx.createLinearGradient(0, 0, 0, -r);
    grad.addColorStop(0, petalInner);
    grad.addColorStop(0.55, petalOuter);
    grad.addColorStop(1, '#fff2f5');
    ctx.fillStyle = grad;

    // Characteristic notched sakura petal
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.08);
    ctx.bezierCurveTo(-r * 0.44, -r * 0.36, -r * 0.46, -r * 0.88, -r * 0.12, -r);
    ctx.lineTo(0, -r * 0.84);
    ctx.lineTo(r * 0.12, -r);
    ctx.bezierCurveTo(r * 0.46, -r * 0.88, r * 0.44, -r * 0.36, 0, -r * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Delicate golden stamens
  ctx.strokeStyle = isDark ? '#f5d68a' : '#d69c3c';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const len = r * 0.34;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
    ctx.fillStyle = '#e8b954';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, Math.max(0.8, r * 0.065), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawFloatingPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#f2b2c0';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(size * 0.75, -size * 0.45, size * 0.6, size * 0.65, 0, size * 0.9);
  ctx.bezierCurveTo(-size * 0.6, size * 0.65, -size * 0.75, -size * 0.45, 0, -size);
  ctx.fill();
  ctx.restore();
}

function drawSakuraDriftCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const anchors = getShapeAnchors(w, h, shape, safe);
  const minDim = Math.min(w, h);

  // Soft watercolor rose-blush atmospheric washes at opposing corners
  ctx.save();
  const w1 = ctx.createRadialGradient(
    anchors.tl.x,
    anchors.tl.y,
    4,
    anchors.tl.x,
    anchors.tl.y,
    minDim * 0.56
  );
  w1.addColorStop(0, isDark ? 'rgba(232, 146, 168, 0.14)' : 'rgba(245, 184, 198, 0.24)');
  w1.addColorStop(1, 'rgba(245, 184, 198, 0)');
  ctx.fillStyle = w1;
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);

  const w2 = ctx.createRadialGradient(
    anchors.br.x,
    anchors.br.y,
    4,
    anchors.br.x,
    anchors.br.y,
    minDim * 0.48
  );
  w2.addColorStop(0, isDark ? 'rgba(232, 146, 168, 0.11)' : 'rgba(245, 184, 198, 0.18)');
  w2.addColorStop(1, 'rgba(245, 184, 198, 0)');
  ctx.fillStyle = w2;
  ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
  ctx.restore();

  if (subtle) {
    drawSakuraFlower(ctx, anchors.tl.x + 12, anchors.tl.y + 12, clamp(minDim * 0.042, 10, 18), 0.25, isDark, 0.56);
    drawFloatingPetal(ctx, anchors.br.x - 16, anchors.br.y - 12, 6, 0.8, 0.44);
    drawFloatingPetal(ctx, anchors.br.x - 32, anchors.br.y - 4, 4.8, -0.4, 0.36);
    return;
  }

  // Slender dark-bark cherry branch extending gracefully from top-left
  const bx = anchors.tl.x - w * 0.05;
  const by = anchors.tl.y - h * 0.02;
  const branchSpan = clamp(minDim * 0.36, 70, 170);

  ctx.save();
  ctx.strokeStyle = isDark ? '#9e7c74' : '#6e524a';
  ctx.lineCap = 'round';
  ctx.lineWidth = clamp(minDim * 0.009, 2, 3.6);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.bezierCurveTo(
    bx + branchSpan * 0.35,
    by + branchSpan * 0.12,
    bx + branchSpan * 0.68,
    by + branchSpan * 0.04,
    bx + branchSpan,
    by + branchSpan * 0.22
  );
  ctx.stroke();

  // Secondary graceful twig downward
  ctx.lineWidth = clamp(minDim * 0.006, 1.3, 2.4);
  ctx.beginPath();
  ctx.moveTo(bx + branchSpan * 0.34, by + branchSpan * 0.11);
  ctx.quadraticCurveTo(
    bx + branchSpan * 0.38,
    by + branchSpan * 0.34,
    bx + branchSpan * 0.52,
    by + branchSpan * 0.48
  );
  ctx.stroke();
  ctx.restore();

  // Layered sakura blossoms & unopened buds along the branch
  const baseR = clamp(minDim * 0.054, 12, 24);
  drawSakuraFlower(ctx, bx + branchSpan * 0.28, by + branchSpan * 0.12, baseR * 1.05, 0.2, isDark, 0.94);
  drawSakuraFlower(ctx, bx + branchSpan * 0.66, by + branchSpan * 0.09, baseR * 0.88, 0.85, isDark, 0.92);
  drawSakuraFlower(ctx, bx + branchSpan * 0.48, by + branchSpan * 0.4, baseR * 0.78, -0.4, isDark, 0.88);
  drawSakuraFlower(ctx, bx + branchSpan * 0.94, by + branchSpan * 0.22, baseR * 0.62, 0.5, isDark, 0.85);

  // Subtle floating sakura petals drifting along outer edges toward bottom-right
  const petalDefs: [number, number, number, number, number][] = [
    [anchors.tr.x - w * 0.12, anchors.tr.y + h * 0.06, 0.022, 0.6, 0.62],
    [anchors.tr.x - w * 0.04, anchors.tr.y + h * 0.2, 0.018, -0.4, 0.54],
    [anchors.br.x - w * 0.06, anchors.br.y - h * 0.06, 0.024, 1.1, 0.68],
    [anchors.br.x - w * 0.18, anchors.br.y - h * 0.03, 0.019, -0.7, 0.56],
    [anchors.br.x - w * 0.04, anchors.br.y - h * 0.2, 0.017, 0.35, 0.5],
    [anchors.bl.x + w * 0.1, anchors.bl.y - h * 0.06, 0.02, -0.8, 0.56],
    [anchors.bl.x + w * 0.04, anchors.bl.y - h * 0.18, 0.016, 0.55, 0.45],
  ];

  for (const [px, py, sFrac, ang, alpha] of petalDefs) {
    drawFloatingPetal(ctx, px, py, clamp(minDim * sFrac, 4.5, 10), ang, alpha);
  }
}

/* ============================================================================
 * Style 9: Minimal Gallery Matte Border (美術館畫框)
 * ========================================================================== */

function drawGalleryMatteCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  isDark: boolean,
  subtle: boolean
): void {
  const minDim = Math.min(w, h);
  const matPadX = shape === 'bookmark' ? w * 0.12 : clamp(minDim * 0.075, 16, 36);
  const matPadY = shape === 'bookmark' ? h * 0.08 : clamp(minDim * 0.075, 16, 36);

  // Inner gallery window aligned gracefully with safe area
  const winX = Math.max(-w * 0.5 + matPadX, safe.x - 4);
  const winY = Math.max(-h * 0.5 + matPadY, safe.y - 4);
  const winW = Math.min(w - matPadX * 2, safe.width + 8);
  const winH = Math.min(h - matPadY * 2, safe.height + 8);

  const matTint = isDark
    ? `rgba(255, 248, 232, ${subtle ? 0.04 : 0.07})`
    : `rgba(148, 128, 102, ${subtle ? 0.06 : 0.11})`;
  const bevelOuter = isDark ? 'rgba(232, 206, 152, 0.42)' : 'rgba(136, 112, 82, 0.36)';
  const bevelInner = isDark ? 'rgba(232, 206, 152, 0.18)' : 'rgba(136, 112, 82, 0.18)';

  ctx.save();
  // Tonal mat board surrounding the recessed center window (using evenodd fill!)
  ctx.fillStyle = matTint;
  ctx.beginPath();
  ctx.rect(-w * 0.5, -h * 0.5, w, h);
  if (shape === 'circle') {
    const r = Math.min(w, h) * 0.5 - matPadX;
    ctx.moveTo(r, 0);
    ctx.arc(0, 0, Math.max(20, r), 0, Math.PI * 2, true);
  } else {
    ctx.rect(winX, winY, winW, winH);
  }
  ctx.fill('evenodd');

  // Crisp double museum hairline border
  ctx.strokeStyle = bevelOuter;
  ctx.lineWidth = subtle ? 0.9 : 1.25;
  if (shape === 'circle') {
    const r = Math.max(20, Math.min(w, h) * 0.5 - matPadX);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = bevelInner;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.strokeStyle = bevelInner;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(winX + 4.5, winY + 4.5, Math.max(8, winW - 9), Math.max(8, winH - 9));

    // Delicate corner diamond accents
    if (!subtle) {
      const corners: [number, number][] = [
        [winX, winY],
        [winX + winW, winY],
        [winX, winY + winH],
        [winX + winW, winY + winH],
      ];
      ctx.fillStyle = bevelOuter;
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.2);
        ctx.lineTo(cx + 3.2, cy);
        ctx.lineTo(cx, cy + 3.2);
        ctx.lineTo(cx - 3.2, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Understated gallery bottom centerpiece mark (· ◇ ·)
      const markY = winY + winH + Math.min(14, (h * 0.5 - (winY + winH)) * 0.52);
      if (markY < h * 0.47) {
        ctx.fillStyle = bevelOuter;
        ctx.beginPath();
        ctx.moveTo(0, markY - 3);
        ctx.lineTo(3, markY);
        ctx.lineTo(0, markY + 3);
        ctx.lineTo(-3, markY);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-11, markY, 1.3, 0, Math.PI * 2);
        ctx.arc(11, markY, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/* ============================================================================
 * Public Entry Points for cardRenderer.ts
 * ========================================================================== */

/**
 * Renders the selected artistic card style inside the already-clipped card silhouette.
 * Coordinates are centered at (0, 0) spanning [-w/2, w/2] x [-h/2, h/2].
 */
export function drawCardArtStyle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  safe: SafeRect,
  style: CardStyle,
  isDark: boolean,
  options?: { subtle?: boolean }
): void {
  if (style === 'classic') return;
  const subtle = Boolean(options?.subtle);

  ctx.save();
  switch (style) {
    case 'christmas':
      drawChristmasCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'birthdayCake':
      drawBirthdayCakeCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'washiPastel':
      drawWashiPastelCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'washiBotanical':
      drawWashiBotanicalCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'washiStarryGold':
      drawWashiStarryGoldCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'botanicalWreath':
      drawBotanicalWreathCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'starryNight':
      drawStarryNightCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'sakuraDrift':
      drawSakuraDriftCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
    case 'galleryMatte':
      drawGalleryMatteCard(ctx, w, h, shape, safe, isDark, subtle);
      break;
  }
  ctx.restore();
}

/**
 * Adjusts the front-side default trace text pocket when a hero motif (e.g. Christmas tree
 * or Birthday cake) occupies a corner or bottom zone so calligraphy stays harmoniously clear.
 */
export function getCardStyleTextArea(
  safe: SafeRect,
  w: number,
  h: number,
  shape: CardShape,
  style: CardStyle,
  side: CardSide
): SafeRect {
  if (side !== 'front') return safe;
  const isWide = w / Math.max(1, h) >= 1.15;

  if (style === 'christmas' || style === 'birthdayCake') {
    if (isWide) {
      // Hero tree / cake sits in bottom-right; give text the spacious left-center 68%
      const reservedRight = safe.width * 0.28;
      return {
        x: safe.x,
        y: safe.y + (style === 'birthdayCake' ? safe.height * 0.1 : 0),
        width: Math.max(60, safe.width - reservedRight),
        height: safe.height * (style === 'birthdayCake' ? 0.86 : 0.94),
      };
    }
    // Tall/square/shaped card: hero tree/cake sits in bottom ~32%; keep upper-middle open
    const topPad = style === 'birthdayCake' && shape !== 'bookmark' ? safe.height * 0.12 : 0;
    const reservedBottom = safe.height * 0.34;
    return {
      x: safe.x,
      y: safe.y + topPad,
      width: safe.width,
      height: Math.max(50, safe.height - topPad - reservedBottom),
    };
  }

  if (style === 'washiBotanical') {
    const padY = safe.height * 0.08;
    return {
      x: safe.x,
      y: safe.y + padY,
      width: safe.width,
      height: Math.max(50, safe.height - padY * 2),
    };
  }

  if (style === 'galleryMatte') {
    const padX = safe.width * 0.06;
    const padY = safe.height * 0.06;
    return {
      x: safe.x + padX,
      y: safe.y + padY,
      width: Math.max(50, safe.width - padX * 2),
      height: Math.max(50, safe.height - padY * 2),
    };
  }

  return safe;
}
