import { buildFontFamilyString } from '../data/fonts';
import { GRID_TYPES, PAPER_MATERIALS } from '../data/presets';
import type { PaperMaterial, PaperSettings, TraceSettings } from '../types';

const textureCache = new Map<PaperMaterial, HTMLCanvasElement>();

function getPaperTextureTile(material: PaperMaterial): HTMLCanvasElement {
  const cached = textureCache.get(material);
  if (cached) return cached;

  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d')!;

  const meta = PAPER_MATERIALS.find((m) => m.id === material) ?? PAPER_MATERIALS[0];
  ctx.fillStyle = meta.baseColor;
  ctx.fillRect(0, 0, size, size);

  let seed = material.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 31, 42);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (material === 'white') {
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.012)' : 'rgba(120,113,108,0.014)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
  } else if (material === 'xuan' || material === 'goldXuan') {
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(138, 114, 78, 0.035)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1);
    }
    ctx.lineWidth = 0.6;
    for (let f = 0; f < 55; f++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const len = 8 + rand() * 20;
      const angle = rand() * Math.PI * 2;
      ctx.strokeStyle = 'rgba(148, 122, 86, 0.065)';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(angle) * len, fy + Math.sin(angle) * len);
      ctx.stroke();
    }
    if (material === 'goldXuan') {
      for (let g = 0; g < 22; g++) {
        const gx = rand() * size;
        const gy = rand() * size;
        const gw = 1.5 + rand() * 4.5;
        const gh = 1.2 + rand() * 3.5;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(rand() * Math.PI);
        ctx.fillStyle =
          rand() > 0.35 ? 'rgba(212, 169, 64, 0.52)' : 'rgba(235, 198, 92, 0.68)';
        ctx.fillRect(-gw / 2, -gh / 2, gw, gh);
        ctx.restore();
      }
    }
  } else if (material === 'kraft') {
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(92, 62, 34, 0.05)' : 'rgba(255, 240, 215, 0.06)';
      ctx.fillRect(rand() * size, rand() * size, 1.5 + rand() * 2, 1.2);
    }
  } else if (material === 'ivory') {
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = 'rgba(120, 108, 90, 0.024)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
  } else if (material === 'darkSlate' || material === 'obsidian') {
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.024)' : 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
  } else if (material === 'midnightIndigo') {
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(147, 197, 253, 0.03)' : 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
  } else if (material === 'chalkboard') {
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(rand() * size, rand() * size, 2, 1.5);
    }
  }

  textureCache.set(material, tile);
  return tile;
}

export function renderPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  material: PaperMaterial
): void {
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

  renderPaperBackground(ctx, width, height, paper.material);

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
