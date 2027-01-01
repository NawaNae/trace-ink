import { buildFontFamilyString } from '../data/fonts';
import { GRID_TYPES, PAPER_MATERIALS } from '../data/presets';
import type {
  CoupletSettings,
  CoupletSheetRect,
  CoupletSlot,
  PaperMaterial,
  PaperSettings,
  TraceSettings,
} from '../types';

export {
  getPaperGrainField,
  samplePaperHeight,
  samplePaperHeightFast,
  type PaperGrainField,
} from './paperGrain';

const textureCache = new Map<PaperMaterial, HTMLCanvasElement>();
let customBgImageEl: HTMLImageElement | null = null;

export function setCustomBackgroundImage(img: HTMLImageElement | null): void {
  customBgImageEl = img;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Deterministic 32-bit hash for world-space chunk scatter (zero tile repetition) */
function hashChunk(cx: number, cy: number, salt: number): () => number {
  let s =
    ((cx * 374761393) ^ (cy * 668265263) ^ (salt * 1442695041)) >>> 0;
  s = Math.imul(s ^ (s >>> 13), 1274126177) >>> 0;
  s = (s ^ (s >>> 16)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Authentic bamboo screen laid lines (簾紋: horizontal wire lines + vertical chain lines) */
function drawLaidLines(
  ctx: CanvasRenderingContext2D,
  size: number,
  wireColor: string,
  chainColor: string,
  wireStep = 4,
  chainStep = 64
): void {
  ctx.save();
  ctx.strokeStyle = wireColor;
  ctx.lineWidth = 0.65;
  for (let y = 0; y < size; y += wireStep) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = chainColor;
  ctx.lineWidth = 0.8;
  for (let x = 24; x < size; x += chainStep) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, size);
    ctx.stroke();
  }
  ctx.restore();
}

/** Organic curved plant/mulberry fibers wrapped seamlessly across tile edges */
function drawCurvedFibers(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  count: number,
  color: string,
  minLen: number,
  maxLen: number,
  lineWidth: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = minLen + rand() * (maxLen - minLen);
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * len * 0.65;
    const x2 = x0 + Math.cos(angle) * len;
    const y2 = y0 + Math.sin(angle) * len;
    const cx = (x0 + x2) * 0.5 - Math.sin(angle) * bend;
    const cy = (y0 + y2) * 0.5 + Math.cos(angle) * bend;
    ctx.lineWidth = lineWidth * (0.65 + rand() * 0.7);

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const dx = ox * size;
        const dy = oy * size;
        const minX = Math.min(x0, cx, x2) + dx;
        const maxX = Math.max(x0, cx, x2) + dx;
        const minY = Math.min(y0, cy, y2) + dy;
        const maxY = Math.max(y0, cy, y2) + dy;
        if (maxX < 0 || minX > size || maxY < 0 || minY > size) continue;
        ctx.beginPath();
        ctx.moveTo(x0 + dx, y0 + dy);
        ctx.quadraticCurveTo(cx + dx, cy + dy, x2 + dx, y2 + dy);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * Generates a subtle 512x512 seamless base paper grain tile.
 * Prominent accents (gold dust, bark flecks, foxing) are NOT baked into the tile
 * so there is never an obvious repeating wallpaper pattern.
 */
function getPaperTextureTile(material: PaperMaterial): HTMLCanvasElement {
  const cached = textureCache.get(material);
  if (cached) return cached;

  const size = 512;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d')!;

  const meta = PAPER_MATERIALS.find((m) => m.id === material) ?? PAPER_MATERIALS[0];
  ctx.fillStyle = meta.baseColor;
  ctx.fillRect(0, 0, size, size);

  let seed = material.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 37, 97);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (material === 'white') {
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(120, 113, 108, 0.015)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 55, 'rgba(168, 162, 152, 0.038)', 6, 15, 0.5);
  } else if (material === 'xuan' || material === 'goldXuan') {
    drawLaidLines(
      ctx,
      size,
      'rgba(156, 130, 92, 0.032)',
      'rgba(146, 118, 82, 0.038)',
      4,
      64
    );
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle =
        rand() > 0.48 ? 'rgba(138, 114, 78, 0.022)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.4, 1);
    }
    drawCurvedFibers(ctx, size, rand, 120, 'rgba(148, 120, 82, 0.052)', 8, 20, 0.55);
    drawCurvedFibers(ctx, size, rand, 70, 'rgba(255, 250, 238, 0.18)', 10, 24, 0.65);
  } else if (material === 'antiqueXuan') {
    drawLaidLines(
      ctx,
      size,
      'rgba(130, 96, 56, 0.044)',
      'rgba(120, 86, 48, 0.05)',
      4,
      64
    );
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(116, 82, 44, 0.024)' : 'rgba(255, 246, 224, 0.1)';
      ctx.fillRect(rand() * size, rand() * size, 1.2 + rand() * 1.2, 1);
    }
    drawCurvedFibers(ctx, size, rand, 140, 'rgba(120, 88, 50, 0.062)', 10, 24, 0.6);
  } else if (material === 'cloudPaper') {
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(148, 132, 108, 0.018)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1);
    }
    drawCurvedFibers(ctx, size, rand, 85, 'rgba(255, 255, 255, 0.42)', 24, 62, 1.05);
    drawCurvedFibers(ctx, size, rand, 60, 'rgba(218, 206, 186, 0.14)', 20, 52, 0.75);
    drawCurvedFibers(ctx, size, rand, 75, 'rgba(160, 142, 114, 0.042)', 10, 22, 0.5);
  } else if (material === 'kraft') {
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(92, 62, 34, 0.032)' : 'rgba(255, 240, 215, 0.055)';
      ctx.fillRect(rand() * size, rand() * size, 1.3 + rand() * 1.4, 1);
    }
    drawCurvedFibers(ctx, size, rand, 160, 'rgba(98, 66, 36, 0.075)', 8, 20, 0.65);
  } else if (material === 'ivory') {
    drawLaidLines(
      ctx,
      size,
      'rgba(148, 134, 112, 0.038)',
      'rgba(148, 134, 112, 0.032)',
      3,
      40
    );
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(120, 108, 90, 0.016)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 55, 'rgba(142, 128, 104, 0.038)', 8, 18, 0.5);
  } else if (
    material === 'coupletRed' ||
    material === 'coupletGoldRed' ||
    material === 'coupletWineRed'
  ) {
    // Authentic dyed red Xuan / Wannianhong (萬年紅) paper: fine bamboo laid lines + warm cellulose fibers
    const isWine = material === 'coupletWineRed';
    drawLaidLines(
      ctx,
      size,
      isWine ? 'rgba(42, 6, 8, 0.075)' : 'rgba(72, 10, 10, 0.055)',
      isWine ? 'rgba(255, 196, 150, 0.032)' : 'rgba(255, 200, 165, 0.038)',
      4,
      64
    );
    for (let i = 0; i < 3800; i++) {
      ctx.fillStyle =
        rand() > 0.48
          ? isWine
            ? 'rgba(36, 4, 6, 0.045)'
            : 'rgba(84, 12, 12, 0.032)'
          : isWine
            ? 'rgba(255, 180, 145, 0.025)'
            : 'rgba(255, 165, 130, 0.03)';
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.4, 1);
    }
    drawCurvedFibers(
      ctx,
      size,
      rand,
      115,
      isWine ? 'rgba(45, 6, 8, 0.08)' : 'rgba(92, 14, 14, 0.062)',
      8,
      20,
      0.55
    );
    drawCurvedFibers(
      ctx,
      size,
      rand,
      65,
      isWine ? 'rgba(245, 175, 135, 0.05)' : 'rgba(255, 190, 155, 0.058)',
      10,
      24,
      0.6
    );
  } else if (material === 'coupletCloudRed') {
    // Mulberry cloud-fiber red Xuan (雲龍紅宣): graceful translucent silky red-rose fibers
    drawLaidLines(
      ctx,
      size,
      'rgba(65, 8, 10, 0.045)',
      'rgba(255, 195, 175, 0.03)',
      4,
      64
    );
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(68, 10, 12, 0.032)' : 'rgba(255, 185, 165, 0.028)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1);
    }
    drawCurvedFibers(ctx, size, rand, 85, 'rgba(255, 210, 190, 0.13)', 24, 64, 1.1);
    drawCurvedFibers(ctx, size, rand, 65, 'rgba(245, 180, 155, 0.085)', 18, 50, 0.78);
    drawCurvedFibers(ctx, size, rand, 75, 'rgba(72, 10, 12, 0.065)', 10, 22, 0.52);
  } else if (material === 'darkSlate' || material === 'obsidian') {
    drawLaidLines(
      ctx,
      size,
      'rgba(255, 255, 255, 0.013)',
      'rgba(255, 255, 255, 0.01)',
      4,
      64
    );
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.015)' : 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 90, 'rgba(255, 255, 255, 0.022)', 10, 22, 0.5);
  } else if (material === 'midnightIndigo') {
    drawLaidLines(
      ctx,
      size,
      'rgba(147, 197, 253, 0.02)',
      'rgba(147, 197, 253, 0.016)',
      4,
      64
    );
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(147, 197, 253, 0.018)' : 'rgba(0, 0, 0, 0.07)';
      ctx.fillRect(rand() * size, rand() * size, 1.2, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 90, 'rgba(186, 230, 253, 0.026)', 10, 24, 0.55);
  } else if (material === 'chalkboard') {
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.06)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 35, 'rgba(255, 255, 255, 0.014)', 16, 42, 1.4);
  }

  textureCache.set(material, tile);
  return tile;
}

/**
 * Draws non-repeating world-space accents (fine gold dust, delicate bark specks, soft aged patina)
 * per 256px spatial chunk so textures never show a tiled grid.
 */
function renderWorldSpaceAccents(
  ctx: CanvasRenderingContext2D,
  viewX: number,
  viewY: number,
  width: number,
  height: number,
  material: PaperMaterial,
  goldFlakeScale = 1.0
): void {
  const chunkSize = 256;
  const startCx = Math.floor(viewX / chunkSize);
  const endCx = Math.floor((viewX + width) / chunkSize);
  const startCy = Math.floor(viewY / chunkSize);
  const endCy = Math.floor((viewY + height) / chunkSize);

  const needsGold =
    material === 'goldXuan' ||
    material === 'coupletGoldRed' ||
    material === 'coupletWineRed' ||
    material === 'darkSlate';
  const needsBark =
    material === 'xuan' ||
    material === 'goldXuan' ||
    material === 'antiqueXuan' ||
    material === 'kraft' ||
    material === 'coupletRed' ||
    material === 'coupletGoldRed';
  if (!needsGold && !needsBark) return;

  const salt = material.split('').reduce((a, c) => a + c.charCodeAt(0) * 131, 17);
  const flakeScale = clamp(goldFlakeScale, 0.5, 1.6);

  ctx.save();
  for (let cy = startCy; cy <= endCy; cy++) {
    for (let cx = startCx; cx <= endCx; cx++) {
      const rand = hashChunk(cx, cy, salt);
      const baseX = cx * chunkSize - viewX;
      const baseY = cy * chunkSize - viewY;

      // Subtle natural bark flecks (non-repeating)
      if (needsBark) {
        const isRed = material === 'coupletRed' || material === 'coupletGoldRed';
        const barkCount = material === 'kraft' ? 12 : isRed ? 4 : 5;
        ctx.fillStyle =
          material === 'kraft'
            ? 'rgba(72, 46, 22, 0.12)'
            : isRed
              ? 'rgba(58, 8, 8, 0.1)'
              : 'rgba(110, 84, 52, 0.08)';
        for (let b = 0; b < barkCount; b++) {
          const bx = baseX + rand() * chunkSize;
          const by = baseY + rand() * chunkSize;
          const bw = 0.7 + rand() * 1.0;
          const bh = 0.6 + rand() * 0.7;
          ctx.fillRect(bx, by, bw, bh);
        }
      }

      // Natural varied-size gold dust & delicate foil micro-flakes:
      // Multi-tier distribution (mostly fine dust + some small specks + occasional tiny foil chips)
      // Strictly capped so flakes NEVER get oversized or distract from calligraphy strokes.
      if (needsGold) {
        const isDark = material === 'darkSlate';
        const isRedGold =
          material === 'coupletGoldRed' || material === 'coupletWineRed';
        const flakeCount = isDark
          ? 8 + Math.floor(rand() * 6)
          : isRedGold
            ? 20 + Math.floor(rand() * 12)
            : 15 + Math.floor(rand() * 10);

        for (let g = 0; g < flakeCount; g++) {
          const gx = baseX + rand() * chunkSize;
          const gy = baseY + rand() * chunkSize;
          const tier = rand();

          // Tier 0 (0..0.60): ultra-fine gold dust
          // Tier 1 (0.60..0.88): small irregular gold speck
          // Tier 2 (0.88..1.00): delicate beaten gold-leaf chip (capped <= 2.45px)
          const rawR =
            tier < 0.6
              ? (0.35 + rand() * 0.42) * flakeScale
              : tier < 0.88
                ? (0.72 + rand() * 0.52) * flakeScale
                : (1.18 + rand() * 0.72) * flakeScale;
          const r = clamp(rawR, 0.3, isDark ? 1.85 : 2.45);

          const alpha = isDark
            ? 0.11 + rand() * 0.15
            : isRedGold
              ? tier >= 0.88
                ? 0.44 + rand() * 0.24
                : 0.26 + rand() * 0.26
              : 0.22 + rand() * 0.24;

          if (tier < 0.6) {
            ctx.fillStyle = isDark
              ? `rgba(198, 165, 88, ${alpha.toFixed(3)})`
              : isRedGold
                ? `rgba(238, 198, 96, ${alpha.toFixed(3)})`
                : `rgba(202, 158, 56, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const verts = tier >= 0.88 ? 4 + Math.floor(rand() * 3) : 4;
            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(rand() * Math.PI * 2);
            ctx.beginPath();
            for (let v = 0; v < verts; v++) {
              const a = (v / verts) * Math.PI * 2 + (rand() - 0.5) * 0.45;
              const rad = r * (0.52 + rand() * 0.56);
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (v === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            if (isRedGold && tier >= 0.88) {
              // Subtle warm gold-leaf highlight on red Wannianhong paper
              const grad = ctx.createLinearGradient(-r, -r, r, r);
              grad.addColorStop(0, `rgba(252, 226, 134, ${Math.min(0.78, alpha + 0.12).toFixed(3)})`);
              grad.addColorStop(1, `rgba(196, 146, 42, ${alpha.toFixed(3)})`);
              ctx.fillStyle = grad;
            } else {
              ctx.fillStyle = isDark
                ? `rgba(186, 152, 76, ${(alpha * 0.95).toFixed(3)})`
                : isRedGold
                  ? `rgba(228, 184, 78, ${alpha.toFixed(3)})`
                  : `rgba(212, 168, 62, ${(alpha * 1.05).toFixed(3)})`;
            }
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }
  }
  ctx.restore();
}

export function renderPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  scrollX = 0,
  scrollY = 0
): void {
  const material = paper.material;
  if (material === 'custom') {
    ctx.fillStyle = paper.customBgColor || '#f6f1e5';
    ctx.fillRect(0, 0, width, height);

    if (customBgImageEl && customBgImageEl.complete && customBgImageEl.naturalWidth > 0) {
      const imgW = customBgImageEl.naturalWidth;
      const imgH = customBgImageEl.naturalHeight;
      const scale = Math.max(width / imgW, height / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const dx = (width - drawW) * 0.5;
      const dy = (height - drawH) * 0.5;

      ctx.save();
      ctx.globalAlpha = paper.customBgImageOpacity ?? 1;
      ctx.drawImage(customBgImageEl, dx, dy, drawW, drawH);
      ctx.restore();
    }
    return;
  }

  const meta = PAPER_MATERIALS.find((m) => m.id === material) ?? PAPER_MATERIALS[0];
  ctx.fillStyle = meta.baseColor;
  ctx.fillRect(0, 0, width, height);

  const tile = getPaperTextureTile(material);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    ctx.save();
    const ox = ((scrollX % tile.width) + tile.width) % tile.width;
    const oy = ((scrollY % tile.height) + tile.height) % tile.height;
    ctx.translate(-ox, -oy);
    ctx.fillStyle = pattern;
    ctx.fillRect(ox, oy, width + tile.width, height + tile.height);
    ctx.restore();
  }

  renderWorldSpaceAccents(
    ctx,
    scrollX,
    scrollY,
    width,
    height,
    material,
    paper.goldFlakeScale ?? 1.0
  );
}

/* ==================== Page Margins, Grid & Scroll Layout Metrics ==================== */

export interface ResolvedPageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
  hasCustom: boolean;
}

/**
 * Resolves effective writable page margins (base breathing room + user custom margins),
 * proportionally clamped so the writable region always stays at least 120×120 px.
 */
export function resolvePageMargins(
  width: number,
  height: number,
  paper: PaperSettings
): ResolvedPageMargins {
  const base = Math.max(16, Math.min(36, Math.floor(Math.min(width, height) * 0.045)));
  const extraTop = Math.max(0, Math.round(paper.pageMarginTop ?? 0));
  const extraRight = Math.max(0, Math.round(paper.pageMarginRight ?? 0));
  const extraBottom = Math.max(0, Math.round(paper.pageMarginBottom ?? 0));
  const extraLeft = Math.max(0, Math.round(paper.pageMarginLeft ?? 0));
  const hasCustom =
    extraTop > 0 || extraRight > 0 || extraBottom > 0 || extraLeft > 0;

  const rawLeft = base + extraLeft;
  const rawRight = base + extraRight;
  const rawTop = base + extraTop;
  const rawBottom = base + extraBottom;

  const maxSumX = Math.max(32, width - 120);
  const sumX = rawLeft + rawRight;
  const scaleX = sumX > maxSumX ? maxSumX / sumX : 1;

  const maxSumY = Math.max(32, height - 120);
  const sumY = rawTop + rawBottom;
  const scaleY = sumY > maxSumY ? maxSumY / sumY : 1;

  return {
    top: Math.round(rawTop * scaleY),
    right: Math.round(rawRight * scaleX),
    bottom: Math.round(rawBottom * scaleY),
    left: Math.round(rawLeft * scaleX),
    hasCustom,
  };
}

export interface GridLayout {
  padX: number;
  padY: number;
  cellSize: number;
  cols: number;
  rows: number;
  gapY: number;
  gapX: number;
}

export interface ScrollGridMetrics {
  isScroll: boolean;
  axis: 'y' | 'x';
  /** +1 for downward (horizontal) or rightward (vertical LTR); -1 for leftward (vertical RTL) */
  growSign: 1 | -1;
  padX: number;
  padRight: number;
  padY: number;
  cellSize: number;
  lineCells: number;
  gapX: number;
  gapY: number;
  stepX: number;
  stepY: number;
}

export function computeCellGridLayout(
  width: number,
  height: number,
  paper: PaperSettings
): GridLayout {
  const cellSize = clamp(paper.gridSize, 40, 180);
  const m = resolvePageMargins(width, height, paper);
  const isManuscript = paper.gridType === 'manuscript';
  const gapY = isManuscript && paper.direction === 'horizontal' ? Math.round(cellSize * 0.24) : 0;
  const gapX = isManuscript && paper.direction === 'vertical' ? Math.round(cellSize * 0.24) : 0;

  const availW = Math.max(cellSize, width - m.left - m.right);
  const availH = Math.max(cellSize, height - m.top - m.bottom);

  const cols = Math.max(1, Math.floor((availW + gapX) / (cellSize + gapX)));
  const rows = Math.max(1, Math.floor((availH + gapY) / (cellSize + gapY)));

  const totalW = cols * cellSize + (cols - 1) * gapX;
  const totalH = rows * cellSize + (rows - 1) * gapY;

  const padX = m.left + Math.floor((availW - totalW) / 2);
  const padY = m.top + Math.floor((availH - totalH) / 2);

  return { padX, padY, cellSize, cols, rows, gapY, gapX };
}

export function computeScrollGridMetrics(
  width: number,
  height: number,
  paper: PaperSettings
): ScrollGridMetrics {
  const m = resolvePageMargins(width, height, paper);
  const isManuscript = paper.gridType === 'manuscript';
  const autoWrap = paper.autoWrapInMargins !== false;

  if (paper.direction === 'horizontal') {
    const availW = Math.max(80, width - m.left - m.right);
    let cellSize: number;
    let lineCells: number;
    if (autoWrap) {
      cellSize = clamp(Math.min(paper.gridSize, availW), 34, 180);
      lineCells = Math.max(1, Math.floor(availW / cellSize));
    } else {
      lineCells = clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24);
      const maxFit = Math.floor(availW / lineCells);
      cellSize = clamp(Math.min(paper.gridSize, maxFit), 34, 180);
    }
    const gapX = 0;
    const gapY = isManuscript ? Math.round(cellSize * 0.24) : 0;
    const totalW = lineCells * cellSize;
    const padX = m.left + Math.floor((availW - totalW) / 2);
    const padY = m.top;
    return {
      isScroll: paper.layoutMode === 'scroll',
      axis: 'y',
      growSign: 1,
      padX,
      padRight: m.right,
      padY,
      cellSize,
      lineCells,
      gapX,
      gapY,
      stepX: cellSize + gapX,
      stepY: cellSize + gapY,
    };
  }

  // Vertical scroll: fixed or auto-wrapped rows per column, infinite columns along X
  const availH = Math.max(80, height - m.top - m.bottom);
  let cellSize: number;
  let lineCells: number;
  if (autoWrap) {
    cellSize = clamp(Math.min(paper.gridSize, availH), 34, 180);
    lineCells = Math.max(1, Math.floor(availH / cellSize));
  } else {
    lineCells = clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24);
    const maxFit = Math.floor(availH / lineCells);
    cellSize = clamp(Math.min(paper.gridSize, maxFit), 34, 180);
  }
  const gapX = isManuscript ? Math.round(cellSize * 0.24) : 0;
  const gapY = 0;
  const totalH = lineCells * cellSize;
  const padX = m.left;
  const padY = m.top + Math.floor((availH - totalH) / 2);
  const verticalOrder = paper.verticalOrder ?? 'rtl';

  return {
    isScroll: paper.layoutMode === 'scroll',
    axis: 'x',
    growSign: verticalOrder === 'ltr' ? 1 : -1,
    padX,
    padRight: m.right,
    padY,
    cellSize,
    lineCells,
    gapX,
    gapY,
    stepX: cellSize + gapX,
    stepY: cellSize + gapY,
  };
}

/**
 * Splits text by explicit newlines (\n) so modern & classical poetry respect line/stanza breaks,
 * while optionally wrapping long lines cleanly at `maxCharsPerLine` inside page margins.
 */
export function buildWrappedLines(
  displayText: string,
  maxCharsPerLine: number,
  autoWrap = true
): string[][] {
  const safeMax = autoWrap ? Math.max(1, maxCharsPerLine) : Number.MAX_SAFE_INTEGER;
  const rawLines = displayText.replace(/\r/g, '').split('\n');
  const wrapped: string[][] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trimEnd();
    if (trimmed.length === 0) {
      // Preserve intentional blank stanza line
      wrapped.push([]);
      continue;
    }
    const chars = Array.from(trimmed);
    for (let i = 0; i < chars.length; i += safeMax) {
      wrapped.push(chars.slice(i, i + safeMax));
    }
  }

  // Strip trailing empty lines so pagination doesn't create an empty trailing page
  while (wrapped.length > 0 && wrapped[wrapped.length - 1].length === 0) {
    wrapped.pop();
  }
  return wrapped;
}

/**
 * Computes how many pages the trace text spans in paged mode.
 */
export function computeTotalTracePages(
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string
): number {
  if (
    paper.layoutMode === 'scroll' ||
    trace.mode !== 'overlay' ||
    !displayText.trim() ||
    width <= 0 ||
    height <= 0
  ) {
    return 1;
  }

  const autoWrap = paper.autoWrapInMargins !== false;
  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  if (gridMeta?.isCellGrid) {
    const { cols, rows } = computeCellGridLayout(width, height, paper);
    if (paper.direction === 'vertical') {
      const lines = buildWrappedLines(displayText, rows, autoWrap);
      return Math.max(1, Math.ceil(lines.length / Math.max(1, cols)));
    }
    const lines = buildWrappedLines(displayText, cols, autoWrap);
    return Math.max(1, Math.ceil(lines.length / Math.max(1, rows)));
  }

  const m = resolvePageMargins(width, height, paper);
  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const availW = Math.max(colWidth, width - m.left - m.right);
    const availH = Math.max(fontSize * 1.2, height - m.top - m.bottom);
    const colsPerPage = Math.max(1, Math.floor(availW / colWidth));
    const rowsPerCol = Math.max(1, Math.floor(availH / (fontSize * 1.18)));
    const lines = buildWrappedLines(displayText, rowsPerCol, autoWrap);
    return Math.max(1, Math.ceil(lines.length / colsPerPage));
  }

  const startX = paper.gridType === 'lined' ? m.left + 40 : m.left;
  const maxX = Math.max(startX + fontSize, width - m.right);
  const stepX = fontSize * 1.12;
  const charsPerLine = Math.max(1, Math.floor((maxX - startX) / stepX));
  const availH = Math.max(lineHeight, height - m.top - m.bottom);
  const linesPerPage = Math.max(1, Math.floor(availH / lineHeight));
  const lines = buildWrappedLines(displayText, charsPerLine, autoWrap);
  return Math.max(1, Math.ceil(lines.length / linesPerPage));
}

/**
 * Computes the positive pixel extent needed by trace text along the scroll axis in scroll mode.
 */
export function computeScrollTraceExtent(
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string
): number {
  if (paper.layoutMode !== 'scroll' || width <= 0 || height <= 0) {
    return 0;
  }

  const metrics = computeScrollGridMetrics(width, height, paper);
  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  const autoWrap = paper.autoWrapInMargins !== false;

  if (!displayText.trim() || trace.mode !== 'overlay') {
    return metrics.axis === 'y' ? height : width;
  }

  if (gridMeta?.isCellGrid) {
    const lines = buildWrappedLines(displayText, metrics.lineCells, autoWrap);
    if (metrics.axis === 'y') {
      return metrics.padY * 2 + Math.max(lines.length, 1) * metrics.stepY;
    }
    return metrics.padX + metrics.padRight + Math.max(lines.length, 1) * metrics.stepX;
  }

  const m = resolvePageMargins(width, height, paper);
  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const availH = Math.max(fontSize * 1.2, height - m.top - m.bottom);
    const rowsPerCol = autoWrap
      ? Math.max(1, Math.floor(availH / (fontSize * 1.18)))
      : clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24);
    const lines = buildWrappedLines(displayText, rowsPerCol, autoWrap);
    return m.left + m.right + Math.max(lines.length, 1) * colWidth;
  }

  const startX = paper.gridType === 'lined' ? m.left + 40 : m.left;
  const maxX = Math.max(startX + fontSize, width - m.right);
  const stepX = fontSize * 1.12;
  const charsPerLine = autoWrap
    ? Math.max(1, Math.floor((maxX - startX) / stepX))
    : clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24);
  const lines = buildWrappedLines(displayText, charsPerLine, autoWrap);
  return m.top + m.bottom + Math.max(lines.length, 1) * lineHeight;
}

/* ==================== Single Cell Drawing Helper ==================== */

function drawSingleCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number,
  gridType: PaperSettings['gridType']
): void {
  ctx.setLineDash([]);
  ctx.lineWidth = gridType === 'manuscript' ? 1.15 : 1.0;
  ctx.strokeRect(x + 0.5, y + 0.5, cellSize, cellSize);

  ctx.lineWidth = 0.75;
  ctx.setLineDash([4, 4]);

  if (gridType === 'tianzi' || gridType === 'mizi') {
    ctx.beginPath();
    ctx.moveTo(x + cellSize / 2, y);
    ctx.lineTo(x + cellSize / 2, y + cellSize);
    ctx.moveTo(x, y + cellSize / 2);
    ctx.lineTo(x + cellSize, y + cellSize / 2);
    ctx.stroke();
  }

  if (gridType === 'mizi') {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + cellSize, y + cellSize);
    ctx.moveTo(x + cellSize, y);
    ctx.lineTo(x, y + cellSize);
    ctx.stroke();
  }

  if (gridType === 'jiugong') {
    const step = cellSize / 3;
    ctx.beginPath();
    ctx.moveTo(x + step, y);
    ctx.lineTo(x + step, y + cellSize);
    ctx.moveTo(x + step * 2, y);
    ctx.lineTo(x + step * 2, y + cellSize);
    ctx.moveTo(x, y + step);
    ctx.lineTo(x + cellSize, y + step);
    ctx.moveTo(x, y + step * 2);
    ctx.lineTo(x + cellSize, y + step * 2);
    ctx.stroke();
  }

  if (gridType === 'huigong') {
    const insetX = cellSize * 0.2;
    const insetY = cellSize * 0.16;
    ctx.strokeRect(
      x + insetX,
      y + insetY,
      cellSize - insetX * 2,
      cellSize - insetY * 2
    );
  }
}

/* ==================== Grid Layer ==================== */

export function renderGridLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  scrollX = 0,
  scrollY = 0
): void {
  const margins = resolvePageMargins(width, height, paper);
  if (paper.gridType === 'none') {
    if (!margins.hasCustom) return;
    // Draw a subtle dashed writable-margin frame when custom page margins are active on blank paper
    ctx.save();
    ctx.strokeStyle = paper.gridColor;
    ctx.globalAlpha = Math.min(0.24, Math.max(0.14, paper.gridOpacity * 0.55));
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(
      margins.left + 0.5,
      margins.top + 0.5,
      Math.max(10, width - margins.left - margins.right),
      Math.max(10, height - margins.top - margins.bottom)
    );
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.strokeStyle = paper.gridColor;
  ctx.globalAlpha = paper.gridOpacity;

  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  const isScroll = paper.layoutMode === 'scroll';

  if (gridMeta?.isCellGrid && isScroll) {
    const m = computeScrollGridMetrics(width, height, paper);
    if (m.axis === 'y') {
      // Horizontal scroll: fixed or auto-wrapped columns, infinite rows downward
      const firstRow = Math.max(0, Math.floor((scrollY - m.padY) / m.stepY) - 1);
      const lastRow = Math.max(
        firstRow,
        Math.ceil((scrollY + height - m.padY) / m.stepY) + 1
      );
      for (let r = firstRow; r <= lastRow; r++) {
        const y = m.padY + r * m.stepY - scrollY;
        for (let c = 0; c < m.lineCells; c++) {
          const x = m.padX + c * m.stepX - scrollX;
          drawSingleCell(ctx, x, y, m.cellSize, paper.gridType);
        }
      }
      // Subtle side border guides
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      const leftBorder = m.padX - 3 - scrollX;
      const rightBorder = m.padX + m.lineCells * m.cellSize + 3 - scrollX;
      const topBorder = Math.max(-10, m.padY - 3 - scrollY);
      ctx.beginPath();
      ctx.moveTo(leftBorder, topBorder);
      ctx.lineTo(leftBorder, height + 10);
      ctx.moveTo(rightBorder, topBorder);
      ctx.lineTo(rightBorder, height + 10);
      if (topBorder >= -4) {
        ctx.moveTo(leftBorder, topBorder);
        ctx.lineTo(rightBorder, topBorder);
      }
      ctx.stroke();
    } else {
      // Vertical scroll: fixed or auto-wrapped rows per column, infinite columns along X
      const originX =
        m.growSign === 1 ? m.padX : width - m.padRight - m.cellSize;
      const firstCol =
        m.growSign === 1
          ? Math.max(0, Math.floor((scrollX - originX) / m.stepX) - 1)
          : Math.max(0, Math.floor((originX - (scrollX + width)) / m.stepX) - 1);
      const lastCol =
        m.growSign === 1
          ? Math.max(firstCol, Math.ceil((scrollX + width - originX) / m.stepX) + 1)
          : Math.max(firstCol, Math.ceil((originX - scrollX) / m.stepX) + 1);

      for (let c = firstCol; c <= lastCol; c++) {
        const docX = originX + m.growSign * c * m.stepX;
        const x = docX - scrollX;
        for (let r = 0; r < m.lineCells; r++) {
          const y = m.padY + r * m.stepY - scrollY;
          drawSingleCell(ctx, x, y, m.cellSize, paper.gridType);
        }
      }
      // Subtle top & bottom border guides
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      const topBorder = m.padY - 3 - scrollY;
      const bottomBorder = m.padY + m.lineCells * m.cellSize + 3 - scrollY;
      ctx.beginPath();
      ctx.moveTo(-10, topBorder);
      ctx.lineTo(width + 10, topBorder);
      ctx.moveTo(-10, bottomBorder);
      ctx.lineTo(width + 10, bottomBorder);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (gridMeta?.isCellGrid) {
    const { padX, padY, cellSize, cols, rows, gapX, gapY } = computeCellGridLayout(
      width,
      height,
      paper
    );

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * (cellSize + gapX);
        const y = padY + r * (cellSize + gapY);
        drawSingleCell(ctx, x, y, cellSize, paper.gridType);
      }
    }

    ctx.setLineDash([]);
    ctx.lineWidth = 1.6;
    const totalW = cols * cellSize + (cols - 1) * gapX;
    const totalH = rows * cellSize + (rows - 1) * gapY;
    ctx.strokeRect(padX - 3, padY - 3, totalW + 6, totalH + 6);
  } else if (paper.gridType === 'lined') {
    const lineHeight = Math.max(32, Math.round(paper.gridSize * 0.65));
    const marginTop = margins.top;
    const leftEdge = margins.left;
    const rightEdge = Math.max(leftEdge + 40, width - margins.right);
    const maxY = isScroll ? height + 2 : Math.max(marginTop + lineHeight, height - margins.bottom);
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    const startLine = Math.max(0, Math.floor((scrollY - marginTop) / lineHeight));
    const endLine = Math.ceil((scrollY + maxY - marginTop) / lineHeight);
    for (let l = startLine; l <= endLine; l++) {
      const y = marginTop + l * lineHeight - scrollY;
      if (y < (isScroll ? -2 : marginTop - 1) || y > maxY + 2) continue;
      ctx.beginPath();
      ctx.moveTo(leftEdge, y + 0.5);
      ctx.lineTo(rightEdge, y + 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = paper.gridOpacity * 0.85;
    const marginX = leftEdge + 36 - scrollX;
    if (marginX >= leftEdge && marginX <= rightEdge) {
      ctx.beginPath();
      ctx.moveTo(marginX, isScroll ? 0 : marginTop);
      ctx.lineTo(marginX, isScroll ? height : maxY);
      ctx.stroke();
    }
  } else if (paper.gridType === 'slanted') {
    const lineHeight = Math.max(36, Math.round(paper.gridSize * 0.72));
    const marginTop = margins.top;
    const leftEdge = margins.left;
    const rightEdge = Math.max(leftEdge + 40, width - margins.right);
    const maxY = isScroll ? height + 2 : Math.max(marginTop + lineHeight, height - margins.bottom);
    ctx.save();
    if (margins.hasCustom && !isScroll) {
      ctx.beginPath();
      ctx.rect(leftEdge, marginTop, rightEdge - leftEdge, maxY - marginTop);
      ctx.clip();
    }
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    const startLine = Math.max(0, Math.floor((scrollY - marginTop) / lineHeight));
    const endLine = Math.ceil((scrollY + maxY - marginTop) / lineHeight);
    for (let l = startLine; l <= endLine; l++) {
      const y = marginTop + l * lineHeight - scrollY;
      if (y < (isScroll ? -2 : marginTop - 1) || y > maxY + 2) continue;
      ctx.beginPath();
      ctx.moveTo(leftEdge, y + 0.5);
      ctx.lineTo(rightEdge, y + 0.5);
      ctx.stroke();
    }
    ctx.lineWidth = 0.7;
    ctx.globalAlpha = paper.gridOpacity * 0.55;
    ctx.setLineDash([3, 4]);
    const slantDx = height / Math.tan((58 * Math.PI) / 180);
    const stepX = Math.max(28, Math.round(lineHeight * 0.75));
    const ox = ((scrollX % stepX) + stepX) % stepX;
    for (let x = -slantDx - ox; x < width + slantDx; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + slantDx, 0);
      ctx.stroke();
    }
    ctx.restore();
  } else if (paper.gridType === 'square') {
    const step = Math.max(20, Math.round(paper.gridSize * 0.45));
    ctx.save();
    const xStart = margins.hasCustom ? margins.left : 0;
    const yStart = margins.hasCustom ? margins.top : 0;
    const xEnd = margins.hasCustom ? Math.max(xStart + step, width - margins.right) : width;
    const yEnd = margins.hasCustom ? Math.max(yStart + step, height - margins.bottom) : height;
    if (margins.hasCustom) {
      ctx.beginPath();
      ctx.rect(xStart, yStart, xEnd - xStart, yEnd - yStart);
      ctx.clip();
    }
    ctx.lineWidth = 0.85;
    ctx.setLineDash([]);
    const ox = ((scrollX % step) + step) % step;
    const oy = ((scrollY % step) + step) % step;
    for (let x = xStart + (margins.hasCustom ? 0 : step) - ox; x <= xEnd; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, yStart);
      ctx.lineTo(x + 0.5, yEnd);
      ctx.stroke();
    }
    for (let y = yStart + (margins.hasCustom ? 0 : step) - oy; y <= yEnd; y += step) {
      ctx.beginPath();
      ctx.moveTo(xStart, y + 0.5);
      ctx.lineTo(xEnd, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/* ==================== Trace Text Layer ==================== */

export function renderTraceTextLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string,
  pageIndex = 0,
  scrollX = 0,
  scrollY = 0
): void {
  if (trace.mode !== 'overlay' || !displayText.trim()) return;

  const fontFamily = buildFontFamilyString(trace.fontStack);
  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  const isScroll = paper.layoutMode === 'scroll';
  const horizontalOrder = paper.horizontalOrder ?? 'ltr';
  const verticalOrder = paper.verticalOrder ?? 'rtl';
  const autoWrap = paper.autoWrapInMargins !== false;

  ctx.save();
  ctx.fillStyle = trace.color;
  ctx.globalAlpha = trace.opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (gridMeta?.isCellGrid && isScroll) {
    const m = computeScrollGridMetrics(width, height, paper);
    const fontSize = Math.round(m.cellSize * trace.fontScale);
    ctx.font = `${fontSize}px ${fontFamily}`;

    const lines = buildWrappedLines(displayText, m.lineCells, autoWrap);

    if (m.axis === 'y') {
      // Horizontal scroll: each wrapped line is one row (r = 0..∞)
      const firstRow = Math.max(0, Math.floor((scrollY - m.padY) / m.stepY) - 1);
      const lastRow = Math.min(
        lines.length - 1,
        Math.ceil((scrollY + height - m.padY) / m.stepY) + 1
      );
      for (let r = firstRow; r <= lastRow; r++) {
        const rowChars = lines[r];
        if (!rowChars || rowChars.length === 0) continue;
        const cy = m.padY + r * m.stepY + m.cellSize / 2 - scrollY;
        const maxDraw = Math.min(rowChars.length, m.lineCells);
        for (let i = 0; i < maxDraw; i++) {
          const ch = rowChars[i];
          if (ch === ' ') continue;
          const col =
            horizontalOrder === 'rtl' ? m.lineCells - 1 - i : i;
          const cx = m.padX + col * m.stepX + m.cellSize / 2 - scrollX;
          ctx.fillText(ch, cx, cy + fontSize * 0.04);
        }
      }
    } else {
      // Vertical scroll: each wrapped line is one column (c = 0..∞)
      const originX =
        m.growSign === 1 ? m.padX : width - m.padRight - m.cellSize;
      const firstCol =
        m.growSign === 1
          ? Math.max(0, Math.floor((scrollX - originX) / m.stepX) - 1)
          : Math.max(0, Math.floor((originX - (scrollX + width)) / m.stepX) - 1);
      const lastCol = Math.min(
        lines.length - 1,
        m.growSign === 1
          ? Math.ceil((scrollX + width - originX) / m.stepX) + 1
          : Math.ceil((originX - scrollX) / m.stepX) + 1
      );
      for (let c = firstCol; c <= lastCol; c++) {
        const colChars = lines[c];
        if (!colChars || colChars.length === 0) continue;
        const cx = originX + m.growSign * c * m.stepX + m.cellSize / 2 - scrollX;
        const maxDraw = Math.min(colChars.length, m.lineCells);
        for (let r = 0; r < maxDraw; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          const cy = m.padY + r * m.stepY + m.cellSize / 2 - scrollY;
          ctx.fillText(ch, cx, cy + fontSize * 0.04);
        }
      }
    }

    ctx.restore();
    return;
  }

  if (gridMeta?.isCellGrid) {
    // Paged cell-grid mode: respect explicit line breaks (\n) and auto-wrap within page margins
    const { padX, padY, cellSize, cols, rows, gapX, gapY } = computeCellGridLayout(
      width,
      height,
      paper
    );
    const fontSize = Math.round(cellSize * trace.fontScale);
    ctx.font = `${fontSize}px ${fontFamily}`;

    if (paper.direction === 'vertical') {
      const lines = buildWrappedLines(displayText, rows, autoWrap);
      const startColIdx = Math.max(0, pageIndex) * cols;
      const pageLines = lines.slice(startColIdx, startColIdx + cols);

      for (let lineIdx = 0; lineIdx < pageLines.length; lineIdx++) {
        const colChars = pageLines[lineIdx];
        if (colChars.length === 0) continue;
        const col =
          verticalOrder === 'rtl' ? cols - 1 - lineIdx : lineIdx;
        const cx = padX + col * (cellSize + gapX) + cellSize / 2;
        const maxDraw = Math.min(colChars.length, rows);
        for (let r = 0; r < maxDraw; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          const cy = padY + r * (cellSize + gapY) + cellSize / 2;
          ctx.fillText(ch, cx, cy + fontSize * 0.04);
        }
      }
    } else {
      const lines = buildWrappedLines(displayText, cols, autoWrap);
      const startRowIdx = Math.max(0, pageIndex) * rows;
      const pageLines = lines.slice(startRowIdx, startRowIdx + rows);

      for (let rowIdx = 0; rowIdx < pageLines.length; rowIdx++) {
        const rowChars = pageLines[rowIdx];
        if (rowChars.length === 0) continue;
        const cy = padY + rowIdx * (cellSize + gapY) + cellSize / 2;
        const maxDraw = Math.min(rowChars.length, cols);
        for (let i = 0; i < maxDraw; i++) {
          const ch = rowChars[i];
          if (ch === ' ') continue;
          const col = horizontalOrder === 'rtl' ? cols - 1 - i : i;
          const cx = padX + col * (cellSize + gapX) + cellSize / 2;
          ctx.fillText(ch, cx, cy + fontSize * 0.04);
        }
      }
    }

    ctx.restore();
    return;
  }

  // Non-cell grid modes (lined, slanted, square, none) with page margins & font-size auto-wrap
  const margins = resolvePageMargins(width, height, paper);
  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));
  ctx.font = `${fontSize}px ${fontFamily}`;

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const availW = Math.max(colWidth, width - margins.left - margins.right);
    const availH = Math.max(fontSize * 1.2, height - margins.top - margins.bottom);
    const rowsPerCol =
      isScroll && !autoWrap
        ? clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24)
        : Math.max(1, Math.floor(availH / (fontSize * 1.18)));
    const lines = buildWrappedLines(displayText, rowsPerCol, autoWrap);

    if (isScroll) {
      const growSign = verticalOrder === 'ltr' ? 1 : -1;
      const originX =
        growSign === 1
          ? margins.left + colWidth / 2
          : width - margins.right - colWidth / 2;
      for (let c = 0; c < lines.length; c++) {
        const x = originX + growSign * c * colWidth - scrollX;
        if (x < -colWidth || x > width + colWidth) continue;
        const colChars = lines[c];
        for (let r = 0; r < colChars.length; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          const y = margins.top + fontSize / 2 + r * fontSize * 1.18 - scrollY;
          ctx.fillText(ch, x, y);
        }
      }
    } else {
      const colsPerPage = Math.max(1, Math.floor(availW / colWidth));
      const startIdx = Math.max(0, pageIndex) * colsPerPage;
      const pageLines = lines.slice(startIdx, startIdx + colsPerPage);
      const startX =
        verticalOrder === 'rtl'
          ? width - margins.right - colWidth / 2
          : margins.left + colWidth / 2;
      const dirSign = verticalOrder === 'rtl' ? -1 : 1;

      for (let c = 0; c < pageLines.length; c++) {
        const x = startX + dirSign * c * colWidth;
        const colChars = pageLines[c];
        for (let r = 0; r < colChars.length; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          ctx.fillText(ch, x, margins.top + fontSize / 2 + r * fontSize * 1.18);
        }
      }
    }
  } else {
    const startX = paper.gridType === 'lined' ? margins.left + 40 : margins.left;
    const maxX = Math.max(startX + fontSize, width - margins.right);
    const stepX = fontSize * 1.12;
    const charsPerLine =
      isScroll && !autoWrap
        ? clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24)
        : Math.max(1, Math.floor((maxX - startX) / stepX));
    const lines = buildWrappedLines(displayText, charsPerLine, autoWrap);
    const baseY = isLined ? margins.top + lineHeight * 0.56 : margins.top + fontSize * 0.5;

    if (isScroll) {
      const totalLineW = charsPerLine * stepX;
      const availLineW = Math.max(fontSize, maxX - startX);
      const leftAnchor =
        paper.gridType === 'lined'
          ? startX + fontSize * 0.5
          : startX + Math.max(0, (availLineW - totalLineW) * 0.5) + fontSize * 0.5;
      const rightAnchor = leftAnchor + (charsPerLine - 1) * stepX;

      for (let r = 0; r < lines.length; r++) {
        const y = baseY + r * lineHeight - scrollY;
        if (y < -lineHeight || y > height + lineHeight) continue;
        const rowChars = lines[r];
        for (let i = 0; i < rowChars.length; i++) {
          const ch = rowChars[i];
          if (ch === ' ') continue;
          const x =
            horizontalOrder === 'rtl'
              ? rightAnchor - i * stepX - scrollX
              : leftAnchor + i * stepX - scrollX;
          ctx.fillText(ch, x, y);
        }
      }
    } else {
      const availH = Math.max(lineHeight, height - margins.top - margins.bottom);
      const linesPerPage = Math.max(1, Math.floor(availH / lineHeight));
      const startIdx = Math.max(0, pageIndex) * linesPerPage;
      const pageLines = lines.slice(startIdx, startIdx + linesPerPage);
      const leftAnchor = startX + fontSize * 0.5;
      const rightAnchor = maxX - fontSize * 0.5;

      for (let r = 0; r < pageLines.length; r++) {
        const y = baseY + r * lineHeight;
        const rowChars = pageLines[r];
        for (let i = 0; i < rowChars.length; i++) {
          const ch = rowChars[i];
          if (ch === ' ') continue;
          const x =
            horizontalOrder === 'rtl'
              ? rightAnchor - i * stepX
              : leftAnchor + i * stepX;
          ctx.fillText(ch, x, y);
        }
      }
    }
  }

  ctx.restore();
}

/**
 * Renders the full background composite (Paper + Trace + Grid in the chosen z-order).
 */
export function renderPaperComposite(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string,
  options?: {
    includeBackground?: boolean;
    includeGrid?: boolean;
    includeTrace?: boolean;
    pageIndex?: number;
    scrollX?: number;
    scrollY?: number;
  }
): void {
  const includeBackground = options?.includeBackground ?? true;
  const includeGrid = options?.includeGrid ?? true;
  const includeTrace = options?.includeTrace ?? true;
  const pageIndex = options?.pageIndex ?? 0;
  const scrollX = options?.scrollX ?? 0;
  const scrollY = options?.scrollY ?? 0;

  if (includeBackground) {
    renderPaperBackground(ctx, width, height, paper, scrollX, scrollY);
  }

  if (trace.showUnderGrid) {
    if (includeTrace) {
      renderTraceTextLayer(
        ctx,
        width,
        height,
        paper,
        trace,
        displayText,
        pageIndex,
        scrollX,
        scrollY
      );
    }
    if (includeGrid) {
      renderGridLayer(ctx, width, height, paper, scrollX, scrollY);
    }
  } else {
    if (includeGrid) {
      renderGridLayer(ctx, width, height, paper, scrollX, scrollY);
    }
    if (includeTrace) {
      renderTraceTextLayer(
        ctx,
        width,
        height,
        paper,
        trace,
        displayText,
        pageIndex,
        scrollX,
        scrollY
      );
    }
  }
}

/* ==================== Spring Couplet (寫春聯模式) Renderer ==================== */

/**
 * Computes the centered sheet rectangle for the active Spring Couplet piece.
 */
export function computeCoupletSheetRect(
  width: number,
  height: number,
  couplet: CoupletSettings
): CoupletSheetRect {
  const cx = width * 0.5;
  const cy = height * 0.5;

  if (couplet.layout === 'diamond') {
    const minDim = Math.min(width, height);
    if (couplet.diamondRotated) {
      // Diagonal = side * sqrt(2) <= minDim * 0.88
      const side = Math.max(120, Math.floor((minDim * 0.86) / Math.SQRT2));
      return {
        x: cx - side * 0.5,
        y: cy - side * 0.5,
        width: side,
        height: side,
        side,
        centerX: cx,
        centerY: cy,
        rotated: true,
      };
    }
    const side = Math.max(140, Math.floor(minDim * 0.78));
    return {
      x: cx - side * 0.5,
      y: cy - side * 0.5,
      width: side,
      height: side,
      side,
      centerX: cx,
      centerY: cy,
      rotated: false,
    };
  }

  if (couplet.layout === 'strip') {
    // Standalone 4-character vertical strip (春條, e.g. 恭賀新喜): slightly wider & shorter than 7-char door strips
    const chars = clamp(couplet.stripCharCount || 4, 2, 6);
    const maxH = Math.max(240, height * 0.8);
    const maxW = Math.max(150, Math.min(width * 0.58, 290));
    const aspect = Math.max(1.85, chars * 0.68);
    let sheetH = maxH;
    let sheetW = sheetH / aspect;
    if (sheetW > maxW) {
      sheetW = maxW;
      sheetH = Math.min(maxH, sheetW * aspect);
    }
    sheetW = Math.max(Math.min(width * 0.78, 156), sheetW);
    return {
      x: cx - sheetW * 0.5,
      y: cy - sheetH * 0.5,
      width: sheetW,
      height: sheetH,
      centerX: cx,
      centerY: cy,
      rotated: false,
    };
  }

  if (couplet.activePiece === 'top') {
    // Horizontal banner (橫批)
    const chars = clamp(couplet.horizontalCharCount || 4, 2, 7);
    const maxW = Math.max(220, Math.min(width * 0.9, 860));
    const maxH = Math.max(110, Math.min(height * 0.56, 260));
    const aspect = Math.max(2.2, chars * 0.82);
    let sheetW = maxW;
    let sheetH = sheetW / aspect;
    if (sheetH > maxH) {
      sheetH = maxH;
      sheetW = Math.min(maxW, sheetH * aspect);
    }
    return {
      x: cx - sheetW * 0.5,
      y: cy - sheetH * 0.5,
      width: sheetW,
      height: sheetH,
      centerX: cx,
      centerY: cy,
      rotated: false,
    };
  }

  // Vertical strip (上聯 / 下聯)
  const chars = clamp(couplet.verticalCharCount || 7, 3, 11);
  const maxH = Math.max(260, height * 0.9);
  const maxW = Math.max(110, Math.min(width * 0.44, 240));
  const aspect = Math.max(2.6, chars * 0.74);
  let sheetH = maxH;
  let sheetW = sheetH / aspect;
  if (sheetW > maxW) {
    sheetW = maxW;
    sheetH = Math.min(maxH, sheetW * aspect);
  }
  // Ensure comfortable brush writing width
  sheetW = Math.max(Math.min(width * 0.78, 128), sheetW);
  return {
    x: cx - sheetW * 0.5,
    y: cy - sheetH * 0.5,
    width: sheetW,
    height: sheetH,
    centerX: cx,
    centerY: cy,
    rotated: false,
  };
}

/**
 * Draws a warm calligraphy studio desk backdrop behind a couplet sheet.
 */
export function drawCoupletBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    Math.min(width, height) * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  grad.addColorStop(0, '#332822');
  grad.addColorStop(0.58, '#231b17');
  grad.addColorStop(1, '#16110e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle warm wooden grain streaks
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 185, 0.022)';
  ctx.lineWidth = 1;
  for (let y = 12; y < height; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + Math.sin(y * 0.04) * 3);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders one physical couplet paper sheet (diamond or strip) with shared paper material,
 * drop shadow, optional decorative gold border, optional faint guide, and optional trace text.
 */
export function drawCoupletPaperSheet(
  ctx: CanvasRenderingContext2D,
  rect: CoupletSheetRect,
  paper: PaperSettings,
  trace: TraceSettings,
  options: {
    pieceKind: CoupletSlot;
    charCount: number;
    horizontalOrder: 'ltr' | 'rtl';
    showBorder: boolean;
    showGuide: boolean;
    showTrace: boolean;
    text: string;
    seedOffsetX?: number;
    seedOffsetY?: number;
  }
): void {
  const {
    pieceKind,
    charCount,
    horizontalOrder,
    showBorder,
    showGuide,
    showTrace,
    text,
    seedOffsetX = 0,
    seedOffsetY = 0,
  } = options;

  ctx.save();
  ctx.translate(rect.centerX, rect.centerY);
  if (rect.rotated) {
    ctx.rotate(Math.PI / 4);
  }

  const hw = rect.width * 0.5;
  const hh = rect.height * 0.5;

  // Soft realistic drop shadow on studio desk
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#8b1a1a';
  ctx.fillRect(-hw, -hh, rect.width, rect.height);
  ctx.restore();

  // Clip to paper sheet and render the shared paper material!
  ctx.save();
  ctx.beginPath();
  ctx.rect(-hw, -hh, rect.width, rect.height);
  ctx.clip();
  ctx.translate(-hw, -hh);
  renderPaperBackground(
    ctx,
    rect.width,
    rect.height,
    paper,
    seedOffsetX,
    seedOffsetY
  );
  // Subtle natural paper edge shading
  const edgeGrad = ctx.createRadialGradient(
    rect.width * 0.5,
    rect.height * 0.5,
    Math.min(rect.width, rect.height) * 0.25,
    rect.width * 0.5,
    rect.height * 0.5,
    Math.max(rect.width, rect.height) * 0.78
  );
  edgeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
  edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, rect.width, rect.height);
  ctx.restore();

  // Delicate traditional double gold inner border
  if (showBorder) {
    const inset = Math.max(8, Math.min(16, Math.min(rect.width, rect.height) * 0.055));
    const innerInset = inset + 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 188, 86, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-hw + inset, -hh + inset, rect.width - inset * 2, rect.height - inset * 2);

    ctx.strokeStyle = 'rgba(232, 188, 86, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(
      -hw + innerInset,
      -hh + innerInset,
      rect.width - innerInset * 2,
      rect.height - innerInset * 2
    );

    // Subtle traditional corner squares
    const cSize = Math.max(6, Math.min(11, inset * 0.85));
    ctx.strokeStyle = 'rgba(242, 204, 108, 0.58)';
    ctx.lineWidth = 1.1;
    const corners: [number, number][] = [
      [-hw + inset, -hh + inset],
      [hw - inset - cSize, -hh + inset],
      [-hw + inset, hh - inset - cSize],
      [hw - inset - cSize, hh - inset - cSize],
    ];
    for (const [cx0, cy0] of corners) {
      ctx.strokeRect(cx0, cy0, cSize, cSize);
    }
    ctx.restore();
  }

  // Optional faint guide lines (off by default = 無格子)
  if (showGuide) {
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 214, 128, 0.34)';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([4, 5]);
    if (pieceKind === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(-hw + 14, 0);
      ctx.lineTo(hw - 14, 0);
      ctx.moveTo(0, -hh + 14);
      ctx.lineTo(0, hh - 14);
      ctx.stroke();
    } else if (pieceKind === 'top') {
      const padX = Math.max(14, rect.width * 0.06);
      const cellW = (rect.width - padX * 2) / Math.max(1, charCount);
      for (let i = 1; i < charCount; i++) {
        const x = -hw + padX + i * cellW;
        ctx.beginPath();
        ctx.moveTo(x, -hh + 14);
        ctx.lineTo(x, hh - 14);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-hw + padX, 0);
      ctx.lineTo(hw - padX, 0);
      ctx.stroke();
    } else {
      const padY =
        pieceKind === 'strip'
          ? Math.max(20, rect.height * 0.062)
          : Math.max(16, rect.height * 0.055);
      const cellH = (rect.height - padY * 2) / Math.max(1, charCount);
      for (let i = 1; i < charCount; i++) {
        const y = -hh + padY + i * cellH;
        ctx.beginPath();
        ctx.moveTo(-hw + 14, y);
        ctx.lineTo(hw - 14, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -hh + padY);
      ctx.lineTo(0, hh - padY);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  // Trace character(s) rendered UPRIGHT (even on 45° rotated diamond 斗方!)
  if (showTrace && text.trim()) {
    const fontFamily = buildFontFamilyString(trace.fontStack);
    const chars = Array.from(text.replace(/\s+/g, ''));
    ctx.save();
    ctx.fillStyle = 'rgba(255, 224, 152, 0.24)';
    ctx.globalAlpha = clamp(trace.opacity * 1.15, 0.12, 0.45);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (pieceKind === 'diamond') {
      const ch = chars[0] || '福';
      const fontSize = Math.round(rect.width * 0.68);
      ctx.font = `${fontSize}px ${fontFamily}`;
      ctx.fillText(ch, rect.centerX, rect.centerY + fontSize * 0.04);
    } else if (pieceKind === 'top') {
      const n = Math.max(1, Math.min(charCount, chars.length || charCount));
      const padX = Math.max(16, rect.width * 0.07);
      const usableW = rect.width - padX * 2;
      const cellW = usableW / Math.max(1, charCount);
      const fontSize = Math.round(Math.min(cellW * 0.78, rect.height * 0.66));
      ctx.font = `${fontSize}px ${fontFamily}`;
      for (let i = 0; i < n; i++) {
        const slot = horizontalOrder === 'rtl' ? charCount - 1 - i : i;
        const x = rect.x + padX + (slot + 0.5) * cellW;
        ctx.fillText(chars[i], x, rect.centerY + fontSize * 0.04);
      }
    } else {
      const n = Math.max(1, Math.min(charCount, chars.length || charCount));
      const padY =
        pieceKind === 'strip'
          ? Math.max(20, rect.height * 0.062)
          : Math.max(18, rect.height * 0.055);
      const usableH = rect.height - padY * 2;
      const cellH = usableH / Math.max(1, charCount);
      const fontSize = Math.round(
        Math.min(cellH * 0.78, rect.width * (pieceKind === 'strip' ? 0.64 : 0.68))
      );
      ctx.font = `${fontSize}px ${fontFamily}`;
      for (let i = 0; i < n; i++) {
        const y = rect.y + padY + (i + 0.5) * cellH;
        ctx.fillText(chars[i], rect.centerX, y + fontSize * 0.04);
      }
    }
    ctx.restore();
  }
}

export function renderCoupletComposite(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  couplet: CoupletSettings,
  options?: {
    includeBackdrop?: boolean;
    includeTrace?: boolean;
    includeGuide?: boolean;
  }
): void {
  const includeBackdrop = options?.includeBackdrop ?? true;
  if (includeBackdrop) {
    drawCoupletBackdrop(ctx, width, height);
  }

  const rect = computeCoupletSheetRect(width, height, couplet);
  const pieceKind: CoupletSlot =
    couplet.layout === 'diamond'
      ? 'diamond'
      : couplet.layout === 'strip'
        ? 'strip'
        : couplet.activePiece;
  const text =
    pieceKind === 'diamond'
      ? couplet.diamondText
      : pieceKind === 'strip'
        ? couplet.stripText
        : pieceKind === 'right'
          ? couplet.rightText
          : pieceKind === 'left'
            ? couplet.leftText
            : couplet.topText;
  const charCount =
    pieceKind === 'diamond'
      ? 1
      : pieceKind === 'strip'
        ? couplet.stripCharCount
        : pieceKind === 'top'
          ? couplet.horizontalCharCount
          : couplet.verticalCharCount;

  drawCoupletPaperSheet(ctx, rect, paper, trace, {
    pieceKind,
    charCount,
    horizontalOrder: couplet.horizontalOrder,
    showBorder: couplet.showBorder,
    showGuide: options?.includeGuide ?? couplet.showGuide,
    showTrace: (options?.includeTrace ?? true) && couplet.showTrace,
    text,
  });

  // Subtle piece badge label in studio desk margin (outside the sheet)
  if (!includeBackdrop) return;
  ctx.save();
  ctx.fillStyle = 'rgba(245, 222, 179, 0.48)';
  ctx.font = '500 12px "Noto Serif TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const label =
    pieceKind === 'diamond'
      ? couplet.diamondRotated
        ? '斗方 · 45° 菱形單字春聯'
        : '斗方 · 方正單字春聯'
      : pieceKind === 'strip'
        ? `春條 · ${charCount}字直條春聯`
        : pieceKind === 'right'
          ? '上聯（右直條）'
          : pieceKind === 'left'
            ? '下聯（左直條）'
            : '橫批（上橫條）';
  ctx.fillText(label, width * 0.5, height - 10);
  ctx.restore();
}
