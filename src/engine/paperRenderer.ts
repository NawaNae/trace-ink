import { buildFontFamilyString } from '../data/fonts';
import { GRID_TYPES, PAPER_MATERIALS } from '../data/presets';
import type { PaperMaterial, PaperSettings, TraceSettings } from '../types';

const textureCache = new Map<PaperMaterial, HTMLCanvasElement>();
let customBgImageEl: HTMLImageElement | null = null;

export function setCustomBackgroundImage(img: HTMLImageElement | null): void {
  customBgImageEl = img;
}

/** Draw a wrapped radial cloud so tile edges stay 100% seamless */
function drawWrappedBlob(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const cx = x + ox * size;
      const cy = y + oy * size;
      if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Authentic bamboo screen laid lines (簾紋: horizontal wire lines + vertical chain lines) */
function drawLaidLines(
  ctx: CanvasRenderingContext2D,
  size: number,
  wireColor: string,
  chainColor: string,
  wireStep = 4,
  chainStep = 48
): void {
  ctx.save();
  ctx.strokeStyle = wireColor;
  ctx.lineWidth = 0.7;
  for (let y = 0; y < size; y += wireStep) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = chainColor;
  ctx.lineWidth = 0.85;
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
    ctx.lineWidth = lineWidth * (0.65 + rand() * 0.8);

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

/** Realistic torn metallic gold-leaf flakes */
function drawGoldFoilFlakes(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  count: number
): void {
  for (let g = 0; g < count; g++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const isDust = rand() < 0.45;
    const r = isDust ? 0.8 + rand() * 1.4 : 2.2 + rand() * 4.8;
    const verts = isDust ? 4 : 5 + Math.floor(rand() * 3);

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.beginPath();
    for (let v = 0; v < verts; v++) {
      const a = (v / verts) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const rad = r * (0.55 + rand() * 0.65);
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (v === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, 'rgba(246, 214, 118, 0.82)');
    grad.addColorStop(0.5, 'rgba(212, 165, 58, 0.72)');
    grad.addColorStop(1, 'rgba(176, 128, 34, 0.62)');
    ctx.fillStyle = grad;
    ctx.fill();

    if (!isDust) {
      ctx.strokeStyle = 'rgba(255, 240, 175, 0.45)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function getPaperTextureTile(material: PaperMaterial): HTMLCanvasElement {
  const cached = textureCache.get(material);
  if (cached) return cached;

  const size = 384;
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
    // Cold-press cotton rag paper: subtle micro-tooth & soft paper clouding
    for (let i = 0; i < 18; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        24 + rand() * 44,
        rand() > 0.5 ? 'rgba(214, 208, 198, 0.08)' : 'rgba(255, 255, 255, 0.2)'
      );
    }
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(120, 113, 108, 0.022)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
    drawCurvedFibers(ctx, size, rand, 65, 'rgba(168, 162, 152, 0.06)', 6, 16, 0.6);
  } else if (material === 'xuan' || material === 'goldXuan') {
    // Authentic handmade Xuan paper: uneven pulp clouds + bamboo laid lines + sandalwood/mulberry fibers
    for (let i = 0; i < 28; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        26 + rand() * 58,
        rand() > 0.45 ? 'rgba(182, 154, 112, 0.075)' : 'rgba(255, 252, 244, 0.18)'
      );
    }
    drawLaidLines(
      ctx,
      size,
      'rgba(156, 130, 92, 0.048)',
      'rgba(146, 118, 82, 0.055)',
      4,
      48
    );
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle =
        rand() > 0.48 ? 'rgba(138, 114, 78, 0.036)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1);
    }
    // Fine bark & hemp fibers
    drawCurvedFibers(ctx, size, rand, 140, 'rgba(148, 120, 82, 0.095)', 8, 26, 0.65);
    drawCurvedFibers(ctx, size, rand, 70, 'rgba(255, 250, 238, 0.24)', 10, 28, 0.8);
    // Occasional tiny natural bark flecks
    for (let b = 0; b < 32; b++) {
      ctx.fillStyle = 'rgba(110, 84, 52, 0.16)';
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.4, 0.9);
    }
    if (material === 'goldXuan') {
      drawGoldFoilFlakes(ctx, size, rand, 46);
    }
  } else if (material === 'antiqueXuan') {
    // Tea-stained antique scroll paper (仿古茶宣): richer warm patina, foxing, strong bamboo laid lines
    for (let i = 0; i < 36; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        28 + rand() * 68,
        rand() > 0.35 ? 'rgba(154, 116, 68, 0.11)' : 'rgba(248, 238, 214, 0.16)'
      );
    }
    drawLaidLines(
      ctx,
      size,
      'rgba(130, 96, 56, 0.075)',
      'rgba(120, 86, 48, 0.085)',
      4,
      48
    );
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle =
        rand() > 0.42 ? 'rgba(116, 82, 44, 0.045)' : 'rgba(255, 246, 224, 0.1)';
      ctx.fillRect(rand() * size, rand() * size, 1.4 + rand() * 1.6, 1.1);
    }
    drawCurvedFibers(ctx, size, rand, 180, 'rgba(120, 88, 50, 0.12)', 10, 32, 0.75);
    // Subtle aged foxing spots
    for (let s = 0; s < 16; s++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        3 + rand() * 7,
        'rgba(138, 92, 44, 0.13)'
      );
    }
  } else if (material === 'cloudPaper') {
    // 雲龍宣紙 (Unryu / Kozo cloud paper): long swirling silky translucent white mulberry fibers
    for (let i = 0; i < 24; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        30 + rand() * 60,
        rand() > 0.5 ? 'rgba(184, 166, 138, 0.065)' : 'rgba(255, 255, 255, 0.22)'
      );
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(148, 132, 108, 0.028)' : 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.2);
    }
    // Signature long swirling kozo silk strands
    drawCurvedFibers(ctx, size, rand, 95, 'rgba(255, 255, 255, 0.55)', 28, 78, 1.35);
    drawCurvedFibers(ctx, size, rand, 65, 'rgba(218, 206, 186, 0.22)', 22, 62, 0.95);
    drawCurvedFibers(ctx, size, rand, 80, 'rgba(160, 142, 114, 0.08)', 10, 28, 0.6);
  } else if (material === 'kraft') {
    // Unbleached kraft pulp: coarse wood fibers & dark bark speckles
    for (let i = 0; i < 30; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        24 + rand() * 52,
        rand() > 0.5 ? 'rgba(116, 78, 42, 0.09)' : 'rgba(245, 224, 188, 0.1)'
      );
    }
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(92, 62, 34, 0.055)' : 'rgba(255, 240, 215, 0.065)';
      ctx.fillRect(rand() * size, rand() * size, 1.6 + rand() * 2, 1.2);
    }
    drawCurvedFibers(ctx, size, rand, 190, 'rgba(98, 66, 36, 0.14)', 8, 24, 0.8);
    for (let b = 0; b < 60; b++) {
      ctx.fillStyle = 'rgba(72, 46, 22, 0.25)';
      ctx.fillRect(rand() * size, rand() * size, 1.2 + rand() * 1.8, 1);
    }
  } else if (material === 'ivory') {
    // Laid cream stationery paper (象牙羅紋)
    drawLaidLines(
      ctx,
      size,
      'rgba(148, 134, 112, 0.055)',
      'rgba(148, 134, 112, 0.045)',
      3,
      32
    );
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(120, 108, 90, 0.025)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
    drawCurvedFibers(ctx, size, rand, 60, 'rgba(142, 128, 104, 0.065)', 8, 20, 0.6);
  } else if (material === 'darkSlate' || material === 'obsidian') {
    // Dark dyed Xuan / cotton black card with subtle fibrous grain & faint gold-fleck shimmer on darkSlate
    for (let i = 0; i < 24; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        28 + rand() * 56,
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.028)' : 'rgba(0, 0, 0, 0.18)'
      );
    }
    drawLaidLines(
      ctx,
      size,
      'rgba(255, 255, 255, 0.022)',
      'rgba(255, 255, 255, 0.018)',
      4,
      48
    );
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
    drawCurvedFibers(ctx, size, rand, 110, 'rgba(255, 255, 255, 0.042)', 10, 28, 0.65);
    if (material === 'darkSlate') {
      drawGoldFoilFlakes(ctx, size, rand, 18);
    }
  } else if (material === 'midnightIndigo') {
    // Traditional 磁青宣紙 (porcelain-indigo dyed Xuan paper)
    for (let i = 0; i < 26; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        28 + rand() * 60,
        rand() > 0.5 ? 'rgba(96, 165, 250, 0.045)' : 'rgba(4, 10, 22, 0.22)'
      );
    }
    drawLaidLines(
      ctx,
      size,
      'rgba(147, 197, 253, 0.036)',
      'rgba(147, 197, 253, 0.03)',
      4,
      48
    );
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(147, 197, 253, 0.032)' : 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
    drawCurvedFibers(ctx, size, rand, 120, 'rgba(186, 230, 253, 0.055)', 10, 30, 0.7);
  } else if (material === 'chalkboard') {
    // Slate chalkboard with realistic wiped chalk-dust cloudiness & mineral grain
    for (let i = 0; i < 32; i++) {
      drawWrappedBlob(
        ctx,
        size,
        rand() * size,
        rand() * size,
        32 + rand() * 72,
        rand() > 0.45 ? 'rgba(235, 245, 240, 0.042)' : 'rgba(8, 20, 14, 0.16)'
      );
    }
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.034)' : 'rgba(0, 0, 0, 0.1)';
      ctx.fillRect(rand() * size, rand() * size, 2, 1.5);
    }
    drawCurvedFibers(ctx, size, rand, 45, 'rgba(255, 255, 255, 0.03)', 18, 56, 2.2);
  }

  textureCache.set(material, tile);
  return tile;
}

export function renderPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings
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
  // Always paint solid base color first so mobile/tablet GPUs never leave a transparent frame
  ctx.fillStyle = meta.baseColor;
  ctx.fillRect(0, 0, width, height);

  const tile = getPaperTextureTile(material);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }
}

interface GridLayout {
  padX: number;
  padY: number;
  cellSize: number;
  cols: number;
  rows: number;
  gapY: number;
  gapX: number;
}

export function computeCellGridLayout(
  width: number,
  height: number,
  paper: PaperSettings
): GridLayout {
  const cellSize = Math.max(40, Math.min(180, paper.gridSize));
  const margin = Math.max(16, Math.min(36, Math.floor(Math.min(width, height) * 0.045)));
  const isManuscript = paper.gridType === 'manuscript';
  const gapY = isManuscript && paper.direction === 'horizontal' ? Math.round(cellSize * 0.24) : 0;
  const gapX = isManuscript && paper.direction === 'vertical' ? Math.round(cellSize * 0.24) : 0;

  const availW = Math.max(cellSize, width - margin * 2);
  const availH = Math.max(cellSize, height - margin * 2);

  const cols = Math.max(1, Math.floor((availW + gapX) / (cellSize + gapX)));
  const rows = Math.max(1, Math.floor((availH + gapY) / (cellSize + gapY)));

  const totalW = cols * cellSize + (cols - 1) * gapX;
  const totalH = rows * cellSize + (rows - 1) * gapY;

  const padX = Math.floor((width - totalW) / 2);
  const padY = Math.floor((height - totalH) / 2);

  return { padX, padY, cellSize, cols, rows, gapY, gapX };
}

/**
 * Computes how many pages the trace text spans given the current canvas dimensions and paper settings.
 */
export function computeTotalTracePages(
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string
): number {
  if (trace.mode !== 'overlay' || !displayText.trim() || width <= 0 || height <= 0) {
    return 1;
  }

  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  if (gridMeta?.isCellGrid) {
    const { cols, rows } = computeCellGridLayout(width, height, paper);
    const chars = Array.from(displayText.replace(/\r/g, '')).filter(
      (ch) => ch !== '\n' && ch !== ' '
    );
    const perPage = Math.max(1, cols * rows);
    return Math.max(1, Math.ceil(chars.length / perPage));
  }

  // Non-cell grid estimation
  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));
  const chars = Array.from(displayText.replace(/\r/g, ''));

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const colsPerPage = Math.max(1, Math.floor((width - 72) / colWidth));
    const rowsPerCol = Math.max(1, Math.floor((height - 72) / (fontSize * 1.18)));
    return Math.max(1, Math.ceil(chars.length / Math.max(1, colsPerPage * rowsPerCol)));
  }

  const startX = paper.gridType === 'lined' ? 68 : 32;
  const maxX = width - 28;
  const stepX = fontSize * 1.12;
  const charsPerLine = Math.max(1, Math.floor((maxX - startX) / stepX));
  const linesPerPage = Math.max(1, Math.floor((height - 56) / lineHeight));
  return Math.max(1, Math.ceil(chars.length / Math.max(1, charsPerLine * linesPerPage)));
}

export function renderGridLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings
): void {
  if (paper.gridType === 'none') return;

  ctx.save();
  ctx.strokeStyle = paper.gridColor;
  ctx.globalAlpha = paper.gridOpacity;

  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);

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

        ctx.setLineDash([]);
        ctx.lineWidth = paper.gridType === 'manuscript' ? 1.15 : 1.0;
        ctx.strokeRect(x + 0.5, y + 0.5, cellSize, cellSize);

        ctx.lineWidth = 0.75;
        ctx.setLineDash([4, 4]);

        if (paper.gridType === 'tianzi' || paper.gridType === 'mizi') {
          ctx.beginPath();
          ctx.moveTo(x + cellSize / 2, y);
          ctx.lineTo(x + cellSize / 2, y + cellSize);
          ctx.moveTo(x, y + cellSize / 2);
          ctx.lineTo(x + cellSize, y + cellSize / 2);
          ctx.stroke();
        }

        if (paper.gridType === 'mizi') {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + cellSize, y + cellSize);
          ctx.moveTo(x + cellSize, y);
          ctx.lineTo(x, y + cellSize);
          ctx.stroke();
        }

        if (paper.gridType === 'jiugong') {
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

        if (paper.gridType === 'huigong') {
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
    }

    ctx.setLineDash([]);
    ctx.lineWidth = 1.6;
    const totalW = cols * cellSize + (cols - 1) * gapX;
    const totalH = rows * cellSize + (rows - 1) * gapY;
    ctx.strokeRect(padX - 3, padY - 3, totalW + 6, totalH + 6);
  } else if (paper.gridType === 'lined') {
    const lineHeight = Math.max(32, Math.round(paper.gridSize * 0.65));
    const marginTop = 28;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (let y = marginTop; y < height - 16; y += lineHeight) {
      ctx.beginPath();
      ctx.moveTo(16, y + 0.5);
      ctx.lineTo(width - 16, y + 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = paper.gridOpacity * 0.85;
    ctx.beginPath();
    ctx.moveTo(56, 0);
    ctx.lineTo(56, height);
    ctx.stroke();
  } else if (paper.gridType === 'slanted') {
    const lineHeight = Math.max(36, Math.round(paper.gridSize * 0.72));
    const marginTop = 28;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (let y = marginTop; y < height - 12; y += lineHeight) {
      ctx.beginPath();
      ctx.moveTo(16, y + 0.5);
      ctx.lineTo(width - 16, y + 0.5);
      ctx.stroke();
    }
    ctx.lineWidth = 0.7;
    ctx.globalAlpha = paper.gridOpacity * 0.55;
    ctx.setLineDash([3, 4]);
    const slantDx = height / Math.tan((58 * Math.PI) / 180);
    const stepX = Math.max(28, Math.round(lineHeight * 0.75));
    for (let x = -slantDx; x < width + slantDx; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + slantDx, 0);
      ctx.stroke();
    }
  } else if (paper.gridType === 'square') {
    const step = Math.max(20, Math.round(paper.gridSize * 0.45));
    ctx.lineWidth = 0.85;
    ctx.setLineDash([]);
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderTraceTextLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string,
  pageIndex = 0
): void {
  if (trace.mode !== 'overlay' || !displayText.trim()) return;

  const fontFamily = buildFontFamilyString(trace.fontStack);
  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);

  ctx.save();
  ctx.fillStyle = trace.color;
  ctx.globalAlpha = trace.opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (gridMeta?.isCellGrid) {
    const { padX, padY, cellSize, cols, rows, gapX, gapY } = computeCellGridLayout(
      width,
      height,
      paper
    );
    const fontSize = Math.round(cellSize * trace.fontScale);
    ctx.font = `${fontSize}px ${fontFamily}`;

    const chars = Array.from(displayText.replace(/\r/g, '')).filter(
      (ch) => ch !== '\n' && ch !== ' '
    );

    const maxCells = Math.max(1, cols * rows);
    const startIdx = Math.max(0, pageIndex) * maxCells;
    const pageChars = chars.slice(startIdx, startIdx + maxCells);

    for (let i = 0; i < pageChars.length; i++) {
      let col: number;
      let row: number;
      if (paper.direction === 'vertical') {
        const colFromRight = Math.floor(i / rows);
        col = cols - 1 - colFromRight;
        row = i % rows;
      } else {
        col = i % cols;
        row = Math.floor(i / cols);
      }

      const cx = padX + col * (cellSize + gapX) + cellSize / 2;
      const cy = padY + row * (cellSize + gapY) + cellSize / 2;
      ctx.fillText(pageChars[i], cx, cy + fontSize * 0.04);
    }
  } else {
    const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
    const lineHeight = isLined
      ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
      : Math.max(44, Math.round(paper.gridSize * 0.92));

    const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));
    ctx.font = `${fontSize}px ${fontFamily}`;

    const chars = Array.from(displayText.replace(/\r/g, ''));

    if (paper.direction === 'vertical' && !isLined) {
      const colWidth = Math.round(lineHeight * 1.05);
      const padX = 36;
      const padY = 36;
      const colsPerPage = Math.max(1, Math.floor((width - padX * 2) / colWidth));
      const rowsPerCol = Math.max(1, Math.floor((height - padY * 2) / (fontSize * 1.18)));
      const startIdx = Math.max(0, pageIndex) * colsPerPage * rowsPerCol;
      const pageChars = chars.slice(startIdx);

      let col = 0;
      let y = padY + fontSize / 2;
      const startX = width - padX - colWidth / 2;

      for (const ch of pageChars) {
        if (ch === '\n') {
          col++;
          y = padY + fontSize / 2;
          continue;
        }
        const x = startX - col * colWidth;
        if (x < padX) break;
        ctx.fillText(ch, x, y);
        y += fontSize * 1.18;
        if (y > height - padY) {
          col++;
          y = padY + fontSize / 2;
        }
      }
    } else {
      const startX = paper.gridType === 'lined' ? 68 : 32;
      const maxX = width - 28;
      const stepX = fontSize * 1.12;
      const charsPerLine = Math.max(1, Math.floor((maxX - startX) / stepX));
      const linesPerPage = Math.max(1, Math.floor((height - 56) / lineHeight));
      const startIdx = Math.max(0, pageIndex) * charsPerLine * linesPerPage;
      const pageChars = chars.slice(startIdx);

      let x = startX + fontSize * 0.5;
      let y = isLined ? 28 + lineHeight * 0.56 : 36 + fontSize * 0.5;

      for (const ch of pageChars) {
        if (ch === '\n') {
          x = startX + fontSize * 0.5;
          y += lineHeight;
          continue;
        }
        if (y > height - 20) break;
        ctx.fillText(ch, x, y);
        x += stepX;
        if (x > maxX - fontSize * 0.4) {
          x = startX + fontSize * 0.5;
          y += lineHeight;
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
  options?: { includeGrid?: boolean; includeTrace?: boolean; pageIndex?: number }
): void {
  const includeGrid = options?.includeGrid ?? true;
  const includeTrace = options?.includeTrace ?? true;
  const pageIndex = options?.pageIndex ?? 0;

  renderPaperBackground(ctx, width, height, paper);

  if (trace.showUnderGrid) {
    if (includeTrace) {
      renderTraceTextLayer(ctx, width, height, paper, trace, displayText, pageIndex);
    }
    if (includeGrid) {
      renderGridLayer(ctx, width, height, paper);
    }
  } else {
    if (includeGrid) {
      renderGridLayer(ctx, width, height, paper);
    }
    if (includeTrace) {
      renderTraceTextLayer(ctx, width, height, paper, trace, displayText, pageIndex);
    }
  }
}
