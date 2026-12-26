import { buildFontFamilyString } from '../data/fonts';
import { GRID_TYPES, PAPER_MATERIALS } from '../data/presets';
import type { PaperMaterial, PaperSettings, TraceSettings } from '../types';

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
  material: PaperMaterial
): void {
  const chunkSize = 256;
  const startCx = Math.floor(viewX / chunkSize);
  const endCx = Math.floor((viewX + width) / chunkSize);
  const startCy = Math.floor(viewY / chunkSize);
  const endCy = Math.floor((viewY + height) / chunkSize);

  const needsGold = material === 'goldXuan' || material === 'darkSlate';
  const needsBark =
    material === 'xuan' ||
    material === 'goldXuan' ||
    material === 'antiqueXuan' ||
    material === 'kraft';
  if (!needsGold && !needsBark) return;

  const salt = material.split('').reduce((a, c) => a + c.charCodeAt(0) * 131, 17);

  ctx.save();
  for (let cy = startCy; cy <= endCy; cy++) {
    for (let cx = startCx; cx <= endCx; cx++) {
      const rand = hashChunk(cx, cy, salt);
      const baseX = cx * chunkSize - viewX;
      const baseY = cy * chunkSize - viewY;

      // Subtle natural bark flecks (non-repeating)
      if (needsBark) {
        const barkCount = material === 'kraft' ? 12 : 5;
        ctx.fillStyle =
          material === 'kraft'
            ? 'rgba(72, 46, 22, 0.12)'
            : 'rgba(110, 84, 52, 0.08)';
        for (let b = 0; b < barkCount; b++) {
          const bx = baseX + rand() * chunkSize;
          const by = baseY + rand() * chunkSize;
          const bw = 0.7 + rand() * 1.0;
          const bh = 0.6 + rand() * 0.7;
          ctx.fillRect(bx, by, bw, bh);
        }
      }

      // Fine, delicate gold dust & micro-flakes (never chunky, never overpowering on dark paper)
      if (needsGold) {
        const isDark = material === 'darkSlate';
        const flakeCount = isDark
          ? 7 + Math.floor(rand() * 6)
          : 14 + Math.floor(rand() * 10);

        for (let g = 0; g < flakeCount; g++) {
          const gx = baseX + rand() * chunkSize;
          const gy = baseY + rand() * chunkSize;
          const isMicroFlake = rand() < (isDark ? 0.22 : 0.3);
          const r = isDark
            ? isMicroFlake
              ? 0.95 + rand() * 0.65
              : 0.4 + rand() * 0.55
            : isMicroFlake
              ? 1.1 + rand() * 0.95
              : 0.45 + rand() * 0.65;

          const alpha = isDark
            ? 0.1 + rand() * 0.14 // subtle muted shimmer on dark paper
            : 0.22 + rand() * 0.24; // warm delicate flecks on light paper

          if (!isMicroFlake) {
            ctx.fillStyle = isDark
              ? `rgba(196, 162, 86, ${alpha.toFixed(3)})`
              : `rgba(202, 158, 56, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const verts = 4 + Math.floor(rand() * 2);
            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(rand() * Math.PI * 2);
            ctx.beginPath();
            for (let v = 0; v < verts; v++) {
              const a = (v / verts) * Math.PI * 2 + (rand() - 0.5) * 0.4;
              const rad = r * (0.55 + rand() * 0.55);
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (v === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fillStyle = isDark
              ? `rgba(186, 152, 76, ${(alpha * 0.95).toFixed(3)})`
              : `rgba(212, 168, 62, ${(alpha * 1.05).toFixed(3)})`;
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

  renderWorldSpaceAccents(ctx, scrollX, scrollY, width, height, material);
}

/* ==================== Grid & Scroll Layout Metrics ==================== */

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

export function computeScrollGridMetrics(
  width: number,
  height: number,
  paper: PaperSettings
): ScrollGridMetrics {
  const lineCells = clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24);
  const margin = Math.max(16, Math.min(36, Math.floor(Math.min(width, height) * 0.045)));
  const isManuscript = paper.gridType === 'manuscript';

  if (paper.direction === 'horizontal') {
    const availW = Math.max(80, width - margin * 2);
    const maxFit = Math.floor(availW / lineCells);
    const cellSize = clamp(Math.min(paper.gridSize, maxFit), 34, 180);
    const gapX = 0;
    const gapY = isManuscript ? Math.round(cellSize * 0.24) : 0;
    const totalW = lineCells * cellSize;
    const padX = Math.floor((width - totalW) / 2);
    const padY = margin;
    return {
      isScroll: paper.layoutMode === 'scroll',
      axis: 'y',
      growSign: 1,
      padX,
      padY,
      cellSize,
      lineCells,
      gapX,
      gapY,
      stepX: cellSize + gapX,
      stepY: cellSize + gapY,
    };
  }

  // Vertical scroll: fixed `lineCells` rows per column, infinite columns along X
  const availH = Math.max(80, height - margin * 2);
  const maxFit = Math.floor(availH / lineCells);
  const cellSize = clamp(Math.min(paper.gridSize, maxFit), 34, 180);
  const gapX = isManuscript ? Math.round(cellSize * 0.24) : 0;
  const gapY = 0;
  const totalH = lineCells * cellSize;
  const padX = margin;
  const padY = Math.floor((height - totalH) / 2);
  const verticalOrder = paper.verticalOrder ?? 'rtl';

  return {
    isScroll: paper.layoutMode === 'scroll',
    axis: 'x',
    growSign: verticalOrder === 'ltr' ? 1 : -1,
    padX,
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
 * while wrapping long lines cleanly at `maxCharsPerLine`.
 */
export function buildWrappedLines(
  displayText: string,
  maxCharsPerLine: number
): string[][] {
  const safeMax = Math.max(1, maxCharsPerLine);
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

  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  if (gridMeta?.isCellGrid) {
    const { cols, rows } = computeCellGridLayout(width, height, paper);
    if (paper.direction === 'vertical') {
      const lines = buildWrappedLines(displayText, rows);
      return Math.max(1, Math.ceil(lines.length / Math.max(1, cols)));
    }
    const lines = buildWrappedLines(displayText, cols);
    return Math.max(1, Math.ceil(lines.length / Math.max(1, rows)));
  }

  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const colsPerPage = Math.max(1, Math.floor((width - 72) / colWidth));
    const rowsPerCol = Math.max(1, Math.floor((height - 72) / (fontSize * 1.18)));
    const lines = buildWrappedLines(displayText, rowsPerCol);
    return Math.max(1, Math.ceil(lines.length / colsPerPage));
  }

  const startX = paper.gridType === 'lined' ? 68 : 32;
  const maxX = width - 28;
  const stepX = fontSize * 1.12;
  const charsPerLine = Math.max(1, Math.floor((maxX - startX) / stepX));
  const linesPerPage = Math.max(1, Math.floor((height - 56) / lineHeight));
  const lines = buildWrappedLines(displayText, charsPerLine);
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

  if (!displayText.trim() || trace.mode !== 'overlay') {
    return metrics.axis === 'y' ? height : width;
  }

  if (gridMeta?.isCellGrid) {
    const lines = buildWrappedLines(displayText, metrics.lineCells);
    if (metrics.axis === 'y') {
      return metrics.padY * 2 + Math.max(lines.length, 1) * metrics.stepY;
    }
    return metrics.padX * 2 + Math.max(lines.length, 1) * metrics.stepX;
  }

  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const lines = buildWrappedLines(displayText, metrics.lineCells);

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    return 72 + Math.max(lines.length, 1) * colWidth;
  }
  return 72 + Math.max(lines.length, 1) * lineHeight;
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
  if (paper.gridType === 'none') return;

  ctx.save();
  ctx.strokeStyle = paper.gridColor;
  ctx.globalAlpha = paper.gridOpacity;

  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  const isScroll = paper.layoutMode === 'scroll';

  if (gridMeta?.isCellGrid && isScroll) {
    const m = computeScrollGridMetrics(width, height, paper);
    if (m.axis === 'y') {
      // Horizontal scroll: fixed `lineCells` columns, infinite rows downward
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
      // Vertical scroll: fixed `lineCells` rows, infinite columns along X
      const originX =
        m.growSign === 1 ? m.padX : width - m.padX - m.cellSize;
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
    const marginTop = 28;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    const startLine = Math.max(0, Math.floor((scrollY - marginTop) / lineHeight));
    const endLine = Math.ceil((scrollY + height - marginTop) / lineHeight);
    for (let l = startLine; l <= endLine; l++) {
      const y = marginTop + l * lineHeight - scrollY;
      if (y < -2 || y > height + 2) continue;
      ctx.beginPath();
      ctx.moveTo(16, y + 0.5);
      ctx.lineTo(width - 16, y + 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = paper.gridOpacity * 0.85;
    const marginX = 56 - scrollX;
    if (marginX >= 0 && marginX <= width) {
      ctx.beginPath();
      ctx.moveTo(marginX, 0);
      ctx.lineTo(marginX, height);
      ctx.stroke();
    }
  } else if (paper.gridType === 'slanted') {
    const lineHeight = Math.max(36, Math.round(paper.gridSize * 0.72));
    const marginTop = 28;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    const startLine = Math.max(0, Math.floor((scrollY - marginTop) / lineHeight));
    const endLine = Math.ceil((scrollY + height - marginTop) / lineHeight);
    for (let l = startLine; l <= endLine; l++) {
      const y = marginTop + l * lineHeight - scrollY;
      if (y < -2 || y > height + 2) continue;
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
    const ox = ((scrollX % stepX) + stepX) % stepX;
    for (let x = -slantDx - ox; x < width + slantDx; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + slantDx, 0);
      ctx.stroke();
    }
  } else if (paper.gridType === 'square') {
    const step = Math.max(20, Math.round(paper.gridSize * 0.45));
    ctx.lineWidth = 0.85;
    ctx.setLineDash([]);
    const ox = ((scrollX % step) + step) % step;
    const oy = ((scrollY % step) + step) % step;
    for (let x = step - ox; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
      ctx.stroke();
    }
    for (let y = step - oy; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }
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

  ctx.save();
  ctx.fillStyle = trace.color;
  ctx.globalAlpha = trace.opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (gridMeta?.isCellGrid && isScroll) {
    const m = computeScrollGridMetrics(width, height, paper);
    const fontSize = Math.round(m.cellSize * trace.fontScale);
    ctx.font = `${fontSize}px ${fontFamily}`;

    const lines = buildWrappedLines(displayText, m.lineCells);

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
        for (let i = 0; i < rowChars.length; i++) {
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
        m.growSign === 1 ? m.padX : width - m.padX - m.cellSize;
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
        for (let r = 0; r < colChars.length; r++) {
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
    // Paged cell-grid mode: respect explicit line breaks (\n) for poetry!
    const { padX, padY, cellSize, cols, rows, gapX, gapY } = computeCellGridLayout(
      width,
      height,
      paper
    );
    const fontSize = Math.round(cellSize * trace.fontScale);
    ctx.font = `${fontSize}px ${fontFamily}`;

    if (paper.direction === 'vertical') {
      const lines = buildWrappedLines(displayText, rows);
      const startColIdx = Math.max(0, pageIndex) * cols;
      const pageLines = lines.slice(startColIdx, startColIdx + cols);

      for (let lineIdx = 0; lineIdx < pageLines.length; lineIdx++) {
        const colChars = pageLines[lineIdx];
        if (colChars.length === 0) continue;
        const col =
          verticalOrder === 'rtl' ? cols - 1 - lineIdx : lineIdx;
        const cx = padX + col * (cellSize + gapX) + cellSize / 2;
        for (let r = 0; r < colChars.length; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          const cy = padY + r * (cellSize + gapY) + cellSize / 2;
          ctx.fillText(ch, cx, cy + fontSize * 0.04);
        }
      }
    } else {
      const lines = buildWrappedLines(displayText, cols);
      const startRowIdx = Math.max(0, pageIndex) * rows;
      const pageLines = lines.slice(startRowIdx, startRowIdx + rows);

      for (let rowIdx = 0; rowIdx < pageLines.length; rowIdx++) {
        const rowChars = pageLines[rowIdx];
        if (rowChars.length === 0) continue;
        const cy = padY + rowIdx * (cellSize + gapY) + cellSize / 2;
        for (let i = 0; i < rowChars.length; i++) {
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

  // Non-cell grid modes (lined, slanted, square, none)
  const isLined = paper.gridType === 'lined' || paper.gridType === 'slanted';
  const lineHeight = isLined
    ? Math.max(32, Math.round(paper.gridSize * (paper.gridType === 'slanted' ? 0.72 : 0.65)))
    : Math.max(44, Math.round(paper.gridSize * 0.92));
  const fontSize = Math.round(lineHeight * trace.fontScale * (isLined ? 0.84 : 0.78));
  ctx.font = `${fontSize}px ${fontFamily}`;

  if (paper.direction === 'vertical' && !isLined) {
    const colWidth = Math.round(lineHeight * 1.05);
    const padX = 36;
    const padY = 36;
    const rowsPerCol = isScroll
      ? clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24)
      : Math.max(1, Math.floor((height - padY * 2) / (fontSize * 1.18)));
    const lines = buildWrappedLines(displayText, rowsPerCol);

    if (isScroll) {
      const growSign = verticalOrder === 'ltr' ? 1 : -1;
      const originX =
        growSign === 1 ? padX + colWidth / 2 : width - padX - colWidth / 2;
      for (let c = 0; c < lines.length; c++) {
        const x = originX + growSign * c * colWidth - scrollX;
        if (x < -colWidth || x > width + colWidth) continue;
        const colChars = lines[c];
        for (let r = 0; r < colChars.length; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          const y = padY + fontSize / 2 + r * fontSize * 1.18 - scrollY;
          ctx.fillText(ch, x, y);
        }
      }
    } else {
      const colsPerPage = Math.max(1, Math.floor((width - padX * 2) / colWidth));
      const startIdx = Math.max(0, pageIndex) * colsPerPage;
      const pageLines = lines.slice(startIdx, startIdx + colsPerPage);
      const startX =
        verticalOrder === 'rtl'
          ? width - padX - colWidth / 2
          : padX + colWidth / 2;
      const dirSign = verticalOrder === 'rtl' ? -1 : 1;

      for (let c = 0; c < pageLines.length; c++) {
        const x = startX + dirSign * c * colWidth;
        const colChars = pageLines[c];
        for (let r = 0; r < colChars.length; r++) {
          const ch = colChars[r];
          if (ch === ' ') continue;
          ctx.fillText(ch, x, padY + fontSize / 2 + r * fontSize * 1.18);
        }
      }
    }
  } else {
    const startX = paper.gridType === 'lined' ? 68 : 32;
    const maxX = width - 28;
    const stepX = fontSize * 1.12;
    const charsPerLine = isScroll
      ? clamp(Math.round(paper.scrollLineCells ?? 5), 2, 24)
      : Math.max(1, Math.floor((maxX - startX) / stepX));
    const lines = buildWrappedLines(displayText, charsPerLine);
    const baseY = isLined ? 28 + lineHeight * 0.56 : 36 + fontSize * 0.5;

    if (isScroll) {
      const totalLineW = charsPerLine * stepX;
      const leftAnchor =
        paper.gridType === 'lined'
          ? startX + fontSize * 0.5
          : Math.max(startX, (width - totalLineW) * 0.5) + fontSize * 0.5;
      const rightAnchor =
        leftAnchor + (charsPerLine - 1) * stepX;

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
      const linesPerPage = Math.max(1, Math.floor((height - 56) / lineHeight));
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
    includeGrid?: boolean;
    includeTrace?: boolean;
    pageIndex?: number;
    scrollX?: number;
    scrollY?: number;
  }
): void {
  const includeGrid = options?.includeGrid ?? true;
  const includeTrace = options?.includeTrace ?? true;
  const pageIndex = options?.pageIndex ?? 0;
  const scrollX = options?.scrollX ?? 0;
  const scrollY = options?.scrollY ?? 0;

  renderPaperBackground(ctx, width, height, paper, scrollX, scrollY);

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
