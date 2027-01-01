import { getFontOptionById } from '../data/fonts';
import { GRID_TYPES } from '../data/presets';
import { getStrokeAABB, replayStrokes } from '../engine/inkEngine';
import {
  computeCardSheetRect,
  drawCardBackdrop,
  drawCardSheet,
  getBookmarkEyelet,
  resolveCardSidePaper,
  traceCardShapePath,
} from '../engine/cardRenderer';
import {
  computeCellGridLayout,
  computeCoupletSheetRect,
  computeScrollGridMetrics,
  computeScrollTraceExtent,
  drawCoupletBackdrop,
  drawCoupletPaperSheet,
  renderCoupletComposite,
  renderPaperComposite,
} from '../engine/paperRenderer';
import type {
  CardSettings,
  CardSheetRect,
  CardSide,
  CoupletSettings,
  CoupletSheetRect,
  CoupletSlot,
  ExportOptions,
  PaperSettings,
  StrokeRecord,
  TraceSettings,
} from '../types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

interface PixelBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function findAlphaContentBounds(
  canvas: HTMLCanvasElement,
  alphaThreshold = 4
): PixelBounds | null {
  const { width, height } = canvas;
  if (width <= 0 || height <= 0) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[rowOffset + x * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX, maxY };
}

function cropCanvasSlice(
  source: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw));
  out.height = Math.max(1, Math.round(sh));
  const ctx = out.getContext('2d')!;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out;
}

function smartTrimTransparentCanvas(
  source: HTMLCanvasElement,
  scale: number,
  forceTight: boolean
): { canvas: HTMLCanvasElement; logicalW: number; logicalH: number } {
  const bounds = findAlphaContentBounds(source, 4);
  if (!bounds) {
    return {
      canvas: source,
      logicalW: source.width / scale,
      logicalH: source.height / scale,
    };
  }

  const cw = bounds.maxX - bounds.minX + 1;
  const ch = bounds.maxY - bounds.minY + 1;
  const pad = Math.round(clamp(Math.max(cw, ch) * 0.035, 14 * scale, 42 * scale));

  const leftEmpty = bounds.minX;
  const rightEmpty = source.width - 1 - bounds.maxX;
  const topEmpty = bounds.minY;
  const bottomEmpty = source.height - 1 - bounds.maxY;

  const hasExcess =
    leftEmpty > pad * 1.45 ||
    rightEmpty > pad * 1.45 ||
    topEmpty > pad * 1.45 ||
    bottomEmpty > pad * 1.45;

  if (!forceTight && !hasExcess) {
    return {
      canvas: source,
      logicalW: source.width / scale,
      logicalH: source.height / scale,
    };
  }

  const sx = Math.max(0, bounds.minX - pad);
  const sy = Math.max(0, bounds.minY - pad);
  const ex = Math.min(source.width, bounds.maxX + 1 + pad);
  const ey = Math.min(source.height, bounds.maxY + 1 + pad);
  const trimmed = cropCanvasSlice(source, sx, sy, ex - sx, ey - sy);
  return {
    canvas: trimmed,
    logicalW: trimmed.width / scale,
    logicalH: trimmed.height / scale,
  };
}

function computeStrokesBounds(
  strokes: StrokeRecord[],
  offsetX = 0,
  offsetY = 0
): PixelBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    if (s.brush.type === 'eraser') continue;
    const aabb = getStrokeAABB(s);
    if (!aabb.valid) continue;
    const pad = Math.max(12, s.brush.size * 1.45);
    const x0 = aabb.minX - offsetX - pad;
    const y0 = aabb.minY - offsetY - pad;
    const x1 = aabb.maxX - offsetX + pad;
    const y1 = aabb.maxY - offsetY + pad;
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }

  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null;
  return { minX, minY, maxX, maxY };
}

function hashSealSeed(text: string): () => number {
  let s = 2166136261;
  for (let i = 0; i < text.length; i++) {
    s ^= text.charCodeAt(i);
    s = Math.imul(s, 16777619) >>> 0;
  }
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawRedSeal(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: ExportOptions,
  rotatedDiamond = false
): void {
  const text = (options.sealText || '墨跡').trim().slice(0, 4);
  if (!text) return;

  const minDim = Math.min(width, height);
  const sealScale = clamp(options.sealScale ?? 1.0, 0.6, 1.6);
  const baseSize = clamp(Math.round(minDim * 0.082), 34, 58);
  const size = Math.round(clamp(baseSize * sealScale, 24, Math.max(30, minDim * 0.28)));

  const position = options.sealPosition ?? 'bottom-left';
  const style = options.sealStyle ?? 'solid';
  const antique = options.sealAntique !== false;
  const fontOpt = options.sealFontId ? getFontOptionById(options.sealFontId) : undefined;
  const fontFamily = fontOpt
    ? `${fontOpt.cssFamily}, "Noto Serif TC", serif`
    : '"Noto Serif TC", serif';

  let baseX: number;
  let baseY: number;
  if (rotatedDiamond) {
    // Keep the seal comfortably inside the 45-degree red diamond edge
    const cx = position.endsWith('right') ? width * 0.66 : width * 0.34;
    const cy = position.startsWith('top') ? height * 0.36 : height * 0.64;
    baseX = cx - size * 0.5;
    baseY = cy - size * 0.5;
  } else {
    const margin = Math.round(clamp(minDim * 0.065, 16, Math.max(22, size * 0.65)));
    baseX = position.endsWith('right') ? width - size - margin : margin;
    baseY = position.startsWith('top') ? margin : height - size - margin;
  }

  // Apply user normalized X/Y offset and clamp strictly inside exported canvas bounds so seal never protrudes
  const offsetX = clamp(options.sealOffsetX ?? 0, -0.5, 0.5) * width;
  const offsetY = clamp(options.sealOffsetY ?? 0, -0.5, 0.5) * height;
  const boundPad = 4;
  const x = clamp(baseX + offsetX, boundPad, Math.max(boundPad, width - size - boundPad));
  const y = clamp(baseY + offsetY, boundPad, Math.max(boundPad, height - size - boundPad));

  // Render onto a crisp 2x offscreen seal canvas so antique stone-carved distress never erases artwork underneath
  const dpr = 2;
  const sealCanvas = document.createElement('canvas');
  sealCanvas.width = Math.max(1, Math.round(size * dpr));
  sealCanvas.height = Math.max(1, Math.round(size * dpr));
  const sctx = sealCanvas.getContext('2d');
  if (!sctx) return;

  sctx.scale(dpr, dpr);
  const sealRed = antique ? 'rgba(176, 26, 24, 0.91)' : 'rgba(185, 28, 28, 0.9)';

  if (style === 'circle') {
    sctx.fillStyle = sealRed;
    sctx.beginPath();
    sctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    sctx.fill();
    sctx.strokeStyle = 'rgba(250, 245, 239, 0.48)';
    sctx.lineWidth = Math.max(1, size * 0.032);
    sctx.beginPath();
    sctx.arc(size / 2, size / 2, size / 2 - Math.max(2.5, size * 0.06), 0, Math.PI * 2);
    sctx.stroke();
    sctx.fillStyle = '#faf5ef';
  } else if (style === 'outline') {
    const r = Math.max(3, Math.round(size * 0.09));
    const lw = Math.max(2, size * 0.06);
    sctx.fillStyle = 'rgba(255, 250, 244, 0.14)';
    sctx.strokeStyle = sealRed;
    sctx.lineWidth = lw;
    sctx.beginPath();
    sctx.roundRect(lw * 0.5, lw * 0.5, size - lw, size - lw, r);
    sctx.fill();
    sctx.stroke();
    sctx.fillStyle = sealRed;
  } else {
    // Classic solid cinnabar white-text seal (白文朱印)
    const r = Math.max(3, Math.round(size * 0.09));
    sctx.fillStyle = sealRed;
    sctx.beginPath();
    sctx.roundRect(0, 0, size, size, r);
    sctx.fill();
    sctx.fillStyle = '#faf5ef';
  }

  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';

  const drawSealGlyph = (ch: string, gx: number, gy: number, fs: number) => {
    sctx.save();
    sctx.translate(gx, gy);
    if (antique) {
      // Classic tall, slightly condensed stone-carved seal proportion
      sctx.scale(0.84, 1.12);
    }
    sctx.font = `700 ${fs}px ${fontFamily}`;
    sctx.fillText(ch, 0, 0);
    sctx.restore();
  };

  const chars = Array.from(text);
  const circleFactor = style === 'circle' ? 0.88 : 1;
  if (chars.length === 1) {
    const fs = Math.round(size * 0.6 * circleFactor);
    drawSealGlyph(chars[0], size / 2, size / 2 + 1, fs);
  } else if (chars.length === 2) {
    const fs = Math.round(size * 0.4 * circleFactor);
    drawSealGlyph(chars[0], size / 2, size * 0.31, fs);
    drawSealGlyph(chars[1], size / 2, size * 0.71, fs);
  } else if (chars.length === 3) {
    const fs = Math.round(size * 0.35 * circleFactor);
    drawSealGlyph(chars[0], size * 0.7, size * 0.31, fs);
    drawSealGlyph(chars[1], size * 0.7, size * 0.71, fs);
    drawSealGlyph(chars[2], size * 0.3, size * 0.51, fs);
  } else {
    const fs = Math.round(size * 0.36 * circleFactor);
    // 2x2 traditional right-to-left seal layout
    const positions: [number, number][] = [
      [size * 0.71, size * 0.31],
      [size * 0.71, size * 0.71],
      [size * 0.29, size * 0.31],
      [size * 0.29, size * 0.71],
    ];
    chars.forEach((ch, idx) => {
      if (positions[idx]) {
        drawSealGlyph(ch, positions[idx][0], positions[idx][1], fs);
      }
    });
  }

  // Authentic weathered stone-carved cinnabar distress (subtle organic ink-pad texture & border nicks)
  if (antique) {
    const rand = hashSealSeed(`${text}:${style}`);
    sctx.save();
    sctx.globalCompositeOperation = 'destination-out';

    // Tiny micro-nicks along the outer border
    const borderNicks = 10;
    for (let i = 0; i < borderNicks; i++) {
      const side = Math.floor(rand() * 4);
      const t = rand() * size;
      const nx = side === 0 ? t : side === 1 ? t : side === 2 ? rand() * 2.2 : size - rand() * 2.2;
      const ny = side === 0 ? rand() * 2.2 : side === 1 ? size - rand() * 2.2 : t;
      const nr = 0.6 + rand() * Math.max(1.1, size * 0.025);
      sctx.fillStyle = `rgba(0,0,0,${(0.35 + rand() * 0.45).toFixed(2)})`;
      sctx.beginPath();
      sctx.arc(nx, ny, nr, 0, Math.PI * 2);
      sctx.fill();
    }

    // Fine cinnabar ink-pad paper-tooth speckles across the stamp body
    const speckles = 26;
    for (let i = 0; i < speckles; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const sr = 0.35 + rand() * Math.max(0.85, size * 0.017);
      sctx.fillStyle = `rgba(0,0,0,${(0.18 + rand() * 0.32).toFixed(2)})`;
      sctx.beginPath();
      sctx.arc(sx, sy, sr, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.restore();
  }

  ctx.save();
  ctx.drawImage(sealCanvas, x, y, size, size);
  ctx.restore();
}

function applySealToCanvas(
  canvas: HTMLCanvasElement,
  scale: number,
  options: ExportOptions,
  rotatedDiamond = false
): void {
  if (!options.includeSeal) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawRedSeal(ctx, canvas.width / scale, canvas.height / scale, options, rotatedDiamond);
  ctx.restore();
}

function computeSafeExportScale(
  width: number,
  height: number,
  requestedScale?: number
): number {
  const baseScale =
    typeof requestedScale === 'number' && Number.isFinite(requestedScale)
      ? clamp(requestedScale, 0.5, 3.5)
      : Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  const maxDim = 8192;
  const maxArea = 28_000_000;
  const dimScale = Math.min(maxDim / Math.max(1, width), maxDim / Math.max(1, height));
  const areaScale = Math.sqrt(maxArea / Math.max(1, width * height));
  return Math.max(0.4, Math.min(baseScale, dimScale, areaScale));
}

export function renderCompositeCanvas(
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string,
  strokes: StrokeRecord[],
  options: ExportOptions,
  pageIndex = 0,
  scrollX = 0,
  scrollY = 0
): HTMLCanvasElement {
  const isScroll = paper.layoutMode === 'scroll';
  if (isScroll && options.fullScrollExport !== false) {
    return renderFullScrollCompositeCanvas(
      width,
      height,
      paper,
      trace,
      displayText,
      strokes,
      options,
      scrollX,
      scrollY
    );
  }

  const isTransparent = Boolean(options.transparentBackground);
  const cropMode = options.cropMode ?? 'paper';
  const smartCrop = cropMode !== 'full' && (options.smartCrop ?? true);

  // Determine optional logical crop rect for opaque paper mode (or paper-grid framing)
  let cropX = 0;
  let cropY = 0;
  let cropW = width;
  let cropH = height;

  if (!isTransparent && (smartCrop || cropMode === 'paper')) {
    const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
    const isCellGrid = Boolean(gridMeta?.isCellGrid && !isScroll);
    const layout = isCellGrid ? computeCellGridLayout(width, height, paper) : null;
    const strokeBox = computeStrokesBounds(strokes, scrollX, scrollY);

    let target: PixelBounds | null = null;

    if (smartCrop && strokeBox && !options.includeTrace) {
      if (options.includeGrid && layout) {
        // Snap stroke bounds outward to intact grid cells so no grid cell is sliced in half
        const stepX = layout.cellSize + layout.gapX;
        const stepY = layout.cellSize + layout.gapY;
        const cMin = clamp(Math.floor((strokeBox.minX - layout.padX) / stepX), 0, layout.cols - 1);
        const cMax = clamp(Math.floor((strokeBox.maxX - layout.padX) / stepX), 0, layout.cols - 1);
        const rMin = clamp(Math.floor((strokeBox.minY - layout.padY) / stepY), 0, layout.rows - 1);
        const rMax = clamp(Math.floor((strokeBox.maxY - layout.padY) / stepY), 0, layout.rows - 1);
        const gridPad = 20;
        target = {
          minX: Math.min(layout.padX + cMin * stepX - gridPad, strokeBox.minX - 14),
          minY: Math.min(layout.padY + rMin * stepY - gridPad, strokeBox.minY - 14),
          maxX: Math.max(layout.padX + cMax * stepX + layout.cellSize + gridPad, strokeBox.maxX + 14),
          maxY: Math.max(layout.padY + rMax * stepY + layout.cellSize + gridPad, strokeBox.maxY + 14),
        };
      } else {
        const sbW = strokeBox.maxX - strokeBox.minX;
        const sbH = strokeBox.maxY - strokeBox.minY;
        const pad = Math.round(clamp(Math.max(sbW, sbH) * 0.14, 40, 84));
        target = {
          minX: strokeBox.minX - pad,
          minY: strokeBox.minY - pad,
          maxX: strokeBox.maxX + pad,
          maxY: strokeBox.maxY + pad,
        };
      }
    } else if (cropMode === 'paper' && layout) {
      const totalW = layout.cols * layout.cellSize + (layout.cols - 1) * layout.gapX;
      const totalH = layout.rows * layout.cellSize + (layout.rows - 1) * layout.gapY;
      const gridPad = 18;
      target = {
        minX: Math.min(layout.padX - gridPad, strokeBox ? strokeBox.minX - 12 : Infinity),
        minY: Math.min(layout.padY - gridPad, strokeBox ? strokeBox.minY - 12 : Infinity),
        maxX: Math.max(layout.padX + totalW + gridPad, strokeBox ? strokeBox.maxX + 12 : -Infinity),
        maxY: Math.max(layout.padY + totalH + gridPad, strokeBox ? strokeBox.maxY + 12 : -Infinity),
      };
    }

    if (target) {
      const x0 = Math.max(0, Math.floor(target.minX));
      const y0 = Math.max(0, Math.floor(target.minY));
      const x1 = Math.min(width, Math.ceil(target.maxX));
      const y1 = Math.min(height, Math.ceil(target.maxY));
      const tw = x1 - x0;
      const th = y1 - y0;
      const savesSpace = tw * th < width * height * 0.92;
      if (tw >= 80 && th >= 80 && (cropMode === 'paper' || savesSpace)) {
        cropX = x0;
        cropY = y0;
        cropW = tw;
        cropH = th;
      }
    }
  }

  const scale = computeSafeExportScale(cropW, cropH, options.outputScale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cropW * scale);
  canvas.height = Math.round(cropH * scale);

  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  if (cropX !== 0 || cropY !== 0) {
    ctx.translate(-cropX, -cropY);
  }

  renderPaperComposite(ctx, width, height, paper, trace, displayText, {
    includeBackground: !isTransparent,
    includeGrid: options.includeGrid,
    includeTrace: options.includeTrace,
    pageIndex,
    scrollX,
    scrollY,
  });

  // Render ink on an offscreen transparent canvas so eraser strokes don't erase the paper!
  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = canvas.width;
  inkCanvas.height = canvas.height;
  const inkCtx = inkCanvas.getContext('2d')!;
  inkCtx.scale(scale, scale);
  replayStrokes(inkCtx, strokes, cropW, cropH, scrollX + cropX, scrollY + cropY, {
    paper,
  });

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(inkCanvas, 0, 0);

  let finalCanvas = canvas;
  if (isTransparent && smartCrop) {
    finalCanvas = smartTrimTransparentCanvas(canvas, scale, cropMode === 'paper').canvas;
  }

  applySealToCanvas(finalCanvas, scale, options);
  return finalCanvas;
}

/**
 * Exports the entire written/traced length of an infinite scroll document
 * without viewport clipping, aligning tiles pixel-for-pixel with the live canvas.
 */
function renderFullScrollCompositeCanvas(
  stageWidth: number,
  stageHeight: number,
  paper: PaperSettings,
  trace: TraceSettings,
  displayText: string,
  strokes: StrokeRecord[],
  options: ExportOptions,
  scrollX = 0,
  scrollY = 0
): HTMLCanvasElement {
  const cropMode = options.cropMode ?? 'paper';
  const smartCrop = cropMode !== 'full' && (options.smartCrop ?? true);
  const scrollAxis: 'x' | 'y' = paper.direction === 'horizontal' ? 'y' : 'x';
  const growSign: 1 | -1 =
    paper.direction === 'horizontal'
      ? 1
      : (paper.verticalOrder ?? 'rtl') === 'ltr'
        ? 1
        : -1;

  const traceExtent =
    options.includeTrace && trace.mode === 'overlay'
      ? computeScrollTraceExtent(stageWidth, stageHeight, paper, trace, displayText)
      : 0;

  let strokeExtent = 0;
  let minStrokeOpposite = 0;
  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s];
    if (stroke.brush.type === 'eraser') continue;
    const pad = Math.max(28, stroke.brush.size * 1.5);
    const pts = stroke.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (scrollAxis === 'y') {
        const dist = p.y + pad;
        if (dist > strokeExtent) strokeExtent = dist;
        if (p.y - pad < minStrokeOpposite) minStrokeOpposite = p.y - pad;
      } else if (growSign === 1) {
        const dist = p.x + pad;
        if (dist > strokeExtent) strokeExtent = dist;
        if (p.x - pad < minStrokeOpposite) minStrokeOpposite = p.x - pad;
      } else {
        const dist = stageWidth - p.x + pad;
        if (dist > strokeExtent) strokeExtent = dist;
        if (stageWidth - (p.x + pad) < minStrokeOpposite) {
          minStrokeOpposite = stageWidth - (p.x + pad);
        }
      }
    }
  }

  const baseSpan = scrollAxis === 'y' ? stageHeight : stageWidth;
  const currentScrollMag =
    scrollAxis === 'y'
      ? Math.max(0, scrollY)
      : growSign === 1
        ? Math.max(0, scrollX)
        : Math.max(0, -scrollX);
  const scrollExtent = cropMode === 'full' ? currentScrollMag + baseSpan : 0;

  const extraOpposite = Math.ceil(Math.max(0, -minStrokeOpposite));
  const fullSpan =
    Math.max(
      baseSpan,
      Math.ceil(
        Math.max(
          traceExtent,
          strokeExtent > 0 ? strokeExtent + 36 : 0,
          scrollExtent
        )
      )
    ) + extraOpposite;

  const exportW = scrollAxis === 'y' ? stageWidth : fullSpan;
  const exportH = scrollAxis === 'y' ? fullSpan : stageHeight;
  const startScrollX =
    scrollAxis === 'x'
      ? growSign === -1
        ? stageWidth + extraOpposite - exportW
        : -extraOpposite
      : 0;
  const startScrollY = scrollAxis === 'y' ? -extraOpposite : 0;

  const scale = computeSafeExportScale(exportW, exportH, options.outputScale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(exportW * scale);
  canvas.height = Math.round(exportH * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const isTransparent = Boolean(options.transparentBackground);
  const includeBackground = !isTransparent;
  if (includeBackground || options.includeGrid || options.includeTrace) {
    if (scrollAxis === 'y') {
      for (let offsetY = 0; offsetY < exportH; offsetY += stageHeight) {
        const sliceH = Math.min(stageHeight, exportH - offsetY);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, offsetY, stageWidth, sliceH);
        ctx.clip();
        ctx.translate(0, offsetY);
        renderPaperComposite(ctx, stageWidth, stageHeight, paper, trace, displayText, {
          includeBackground,
          includeGrid: options.includeGrid,
          includeTrace: options.includeTrace,
          pageIndex: 0,
          scrollX: 0,
          scrollY: startScrollY + offsetY,
        });
        ctx.restore();
      }
    } else {
      for (let offsetX = 0; offsetX < exportW; offsetX += stageWidth) {
        const sliceW = Math.min(stageWidth, exportW - offsetX);
        const sliceScrollX = startScrollX + offsetX;
        ctx.save();
        ctx.beginPath();
        ctx.rect(offsetX, 0, sliceW, stageHeight);
        ctx.clip();
        ctx.translate(offsetX, 0);
        renderPaperComposite(ctx, stageWidth, stageHeight, paper, trace, displayText, {
          includeBackground,
          includeGrid: options.includeGrid,
          includeTrace: options.includeTrace,
          pageIndex: 0,
          scrollX: sliceScrollX,
          scrollY: 0,
        });
        ctx.restore();
      }
    }
  }

  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = canvas.width;
  inkCanvas.height = canvas.height;
  const inkCtx = inkCanvas.getContext('2d')!;
  inkCtx.scale(scale, scale);
  replayStrokes(inkCtx, strokes, exportW, exportH, startScrollX, startScrollY, {
    paper,
  });
  ctx.drawImage(inkCanvas, 0, 0, exportW, exportH);

  let finalCanvas = canvas;
  if (isTransparent && smartCrop) {
    finalCanvas = smartTrimTransparentCanvas(canvas, scale, cropMode === 'paper').canvas;
  } else if (!isTransparent && smartCrop && !options.includeTrace) {
    const strokeBox = computeStrokesBounds(strokes, startScrollX, startScrollY);
    if (strokeBox) {
      const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
      const isCellGrid = Boolean(gridMeta?.isCellGrid);
      let target: PixelBounds;

      if (options.includeGrid && isCellGrid) {
        const m = computeScrollGridMetrics(stageWidth, stageHeight, paper);
        const gridPad = 20;
        if (m.axis === 'y') {
          const cMin = clamp(Math.floor((strokeBox.minX - m.padX) / m.stepX), 0, m.lineCells - 1);
          const cMax = clamp(Math.floor((strokeBox.maxX - m.padX) / m.stepX), 0, m.lineCells - 1);
          const rMin = Math.max(0, Math.floor((strokeBox.minY + startScrollY - m.padY) / m.stepY));
          const rMax = Math.max(rMin, Math.floor((strokeBox.maxY + startScrollY - m.padY) / m.stepY));
          target = {
            minX: Math.min(m.padX + cMin * m.stepX - gridPad, strokeBox.minX - 14),
            minY: Math.min(m.padY + rMin * m.stepY - startScrollY - gridPad, strokeBox.minY - 14),
            maxX: Math.max(m.padX + cMax * m.stepX + m.cellSize + gridPad, strokeBox.maxX + 14),
            maxY: Math.max(m.padY + rMax * m.stepY + m.cellSize - startScrollY + gridPad, strokeBox.maxY + 14),
          };
        } else {
          const originX = m.growSign === 1 ? m.padX : stageWidth - m.padRight - m.cellSize;
          const docMinX = strokeBox.minX + startScrollX;
          const docMaxX = strokeBox.maxX + startScrollX;
          let snapMinDocX: number;
          let snapMaxDocX: number;
          if (m.growSign === 1) {
            const cMin = Math.max(0, Math.floor((docMinX - originX) / m.stepX));
            const cMax = Math.max(cMin, Math.floor((docMaxX - originX) / m.stepX));
            snapMinDocX = originX + cMin * m.stepX;
            snapMaxDocX = originX + cMax * m.stepX + m.cellSize;
          } else {
            const cRight = Math.max(0, Math.floor((originX + m.cellSize - docMaxX) / m.stepX));
            const cLeft = Math.max(cRight, Math.floor((originX + m.cellSize - docMinX) / m.stepX));
            snapMinDocX = originX - cLeft * m.stepX;
            snapMaxDocX = originX - cRight * m.stepX + m.cellSize;
          }
          const rMin = clamp(Math.floor((strokeBox.minY - m.padY) / m.stepY), 0, m.lineCells - 1);
          const rMax = clamp(Math.floor((strokeBox.maxY - m.padY) / m.stepY), 0, m.lineCells - 1);
          target = {
            minX: Math.min(snapMinDocX - startScrollX - gridPad, strokeBox.minX - 14),
            minY: Math.min(m.padY + rMin * m.stepY - gridPad, strokeBox.minY - 14),
            maxX: Math.max(snapMaxDocX - startScrollX + gridPad, strokeBox.maxX + 14),
            maxY: Math.max(m.padY + rMax * m.stepY + m.cellSize + gridPad, strokeBox.maxY + 14),
          };
        }
      } else {
        const sbW = strokeBox.maxX - strokeBox.minX;
        const sbH = strokeBox.maxY - strokeBox.minY;
        const pad = Math.round(clamp(Math.min(sbW, sbH) * 0.14, 36, 76));
        target = {
          minX: strokeBox.minX - pad,
          minY: strokeBox.minY - pad,
          maxX: strokeBox.maxX + pad,
          maxY: strokeBox.maxY + pad,
        };
      }

      const x0 = Math.max(0, Math.floor(target.minX));
      const y0 = Math.max(0, Math.floor(target.minY));
      const x1 = Math.min(exportW, Math.ceil(target.maxX));
      const y1 = Math.min(exportH, Math.ceil(target.maxY));
      const tw = x1 - x0;
      const th = y1 - y0;
      if (tw >= 80 && th >= 80 && tw * th < exportW * exportH * 0.94) {
        const sx = clamp(Math.round(x0 * scale), 0, Math.max(0, canvas.width - 1));
        const sy = clamp(Math.round(y0 * scale), 0, Math.max(0, canvas.height - 1));
        const sw = clamp(Math.round(tw * scale), 1, canvas.width - sx);
        const sh = clamp(Math.round(th * scale), 1, canvas.height - sy);
        finalCanvas = cropCanvasSlice(canvas, sx, sy, sw, sh);
      }
    }
  }

  applySealToCanvas(finalCanvas, scale, options);
  return finalCanvas;
}

/**
 * Renders an offscreen stroke layer mapped from sourceRect into targetRect,
 * clipped cleanly to targetRect so exported couplet strips align pixel-perfectly.
 */
function drawMappedCoupletStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  sourceRect: CoupletSheetRect,
  targetRect: CoupletSheetRect,
  sourceStageWidth: number,
  sourceStageHeight: number,
  paper: PaperSettings
): void {
  if (strokes.length === 0) return;

  const offW = Math.max(1, Math.round(sourceStageWidth));
  const offH = Math.max(1, Math.round(sourceStageHeight));
  const scale = 2;
  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = offW * scale;
  inkCanvas.height = offH * scale;
  const inkCtx = inkCanvas.getContext('2d')!;
  inkCtx.scale(scale, scale);
  replayStrokes(inkCtx, strokes, offW, offH, 0, 0, { paper });

  // Map sourceRect -> targetRect
  const sx = targetRect.width / Math.max(1, sourceRect.width);
  const sy = targetRect.height / Math.max(1, sourceRect.height);

  ctx.save();
  ctx.translate(targetRect.centerX, targetRect.centerY);
  if (targetRect.rotated) {
    ctx.rotate(Math.PI / 4);
  }
  ctx.beginPath();
  ctx.rect(
    -targetRect.width * 0.5,
    -targetRect.height * 0.5,
    targetRect.width,
    targetRect.height
  );
  ctx.clip();
  if (targetRect.rotated) {
    ctx.rotate(-Math.PI / 4);
  }
  ctx.scale(sx, sy);
  ctx.translate(-sourceRect.centerX, -sourceRect.centerY);
  ctx.drawImage(inkCanvas, 0, 0, offW, offH);
  ctx.restore();
}

/**
 * Renders a shareable Spring Couplet image:
 * - Diamond 1-char 斗方: centered 45° (or upright) red sheet on dark studio backdrop
 * - 3-piece Set (full set): traditional doorway composition (橫批 top + 上聯 right + 下聯 left)
 * - 3-piece Set (single piece): active strip only
 */
export function renderCoupletExportCanvas(
  stageWidth: number,
  stageHeight: number,
  paper: PaperSettings,
  trace: TraceSettings,
  couplet: CoupletSettings,
  coupletStrokes: Record<CoupletSlot, StrokeRecord[]>,
  pieceStageSizes: Partial<Record<CoupletSlot, { width: number; height: number }>>,
  options: ExportOptions
): HTMLCanvasElement {
  const isFullSet =
    couplet.layout === 'set' && options.coupletExportFullSet !== false;
  const isTransparent = Boolean(options.transparentBackground);
  const cropMode = options.cropMode ?? 'paper';
  const smartCrop = cropMode !== 'full' && (options.smartCrop ?? true);

  if (!isFullSet) {
    const slot: CoupletSlot =
      couplet.layout === 'diamond'
        ? 'diamond'
        : couplet.layout === 'strip'
          ? 'strip'
          : couplet.activePiece;
    const width = Math.max(480, stageWidth);
    const height = Math.max(480, stageHeight);
    const strokes = coupletStrokes[slot] ?? [];
    const rect = computeCoupletSheetRect(width, height, couplet);

    // Physical paper bounding box (handles 45-degree rotated diamond accurately)
    let sheetMinX: number;
    let sheetMinY: number;
    let sheetMaxX: number;
    let sheetMaxY: number;
    if (rect.rotated) {
      const halfDiag = rect.width * Math.SQRT1_2;
      sheetMinX = rect.centerX - halfDiag;
      sheetMinY = rect.centerY - halfDiag;
      sheetMaxX = rect.centerX + halfDiag;
      sheetMaxY = rect.centerY + halfDiag;
    } else {
      sheetMinX = rect.x;
      sheetMinY = rect.y;
      sheetMaxX = rect.x + rect.width;
      sheetMaxY = rect.y + rect.height;
    }

    // Union with ink strokes so brushwork near paper edges is never clipped
    const strokeBox = computeStrokesBounds(strokes, 0, 0);
    if (strokeBox) {
      sheetMinX = Math.min(sheetMinX, Math.max(0, strokeBox.minX));
      sheetMinY = Math.min(sheetMinY, Math.max(0, strokeBox.minY));
      sheetMaxX = Math.max(sheetMaxX, Math.min(width, strokeBox.maxX));
      sheetMaxY = Math.max(sheetMaxY, Math.min(height, strokeBox.maxY));
    }

    let cropX = 0;
    let cropY = 0;
    let cropW = width;
    let cropH = height;

    if (cropMode === 'paper') {
      const padX = isTransparent ? 28 : rect.rotated ? 24 : 0;
      const padTop = isTransparent ? 24 : rect.rotated ? 24 : 0;
      const padBottom = isTransparent ? 36 : rect.rotated ? 24 : 0;
      cropX = Math.max(0, Math.floor(sheetMinX - padX));
      cropY = Math.max(0, Math.floor(sheetMinY - padTop));
      const ex = Math.min(width, Math.ceil(sheetMaxX + padX));
      const ey = Math.min(height, Math.ceil(sheetMaxY + padBottom));
      cropW = Math.max(80, ex - cropX);
      cropH = Math.max(80, ey - cropY);
    } else if (smartCrop && !isTransparent) {
      // Full-screen mode with smart trim: trim excessive empty desk space down to an aesthetic studio margin
      const sheetW = sheetMaxX - sheetMinX;
      const sheetH = sheetMaxY - sheetMinY;
      const deskPad = Math.round(clamp(Math.min(sheetW, sheetH) * 0.14, 36, 68));
      const x0 = Math.max(0, Math.floor(sheetMinX - deskPad));
      const y0 = Math.max(0, Math.floor(sheetMinY - deskPad));
      const x1 = Math.min(width, Math.ceil(sheetMaxX + deskPad));
      const y1 = Math.min(height, Math.ceil(sheetMaxY + deskPad));
      if ((x1 - x0) * (y1 - y0) < width * height * 0.88) {
        cropX = x0;
        cropY = y0;
        cropW = Math.max(80, x1 - x0);
        cropH = Math.max(80, y1 - y0);
      }
    }

    const scale = computeSafeExportScale(cropW, cropH, options.outputScale);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(cropW * scale);
    canvas.height = Math.round(cropH * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.translate(-cropX, -cropY);

    renderCoupletComposite(ctx, width, height, paper, trace, couplet, {
      includeBackdrop: !isTransparent,
      includeTrace: options.includeTrace,
      includeGuide: options.includeGrid,
    });

    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = canvas.width;
    inkCanvas.height = canvas.height;
    const inkCtx = inkCanvas.getContext('2d')!;
    inkCtx.scale(scale, scale);
    replayStrokes(inkCtx, strokes, cropW, cropH, cropX, cropY, { paper });

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(inkCanvas, 0, 0);

    let finalCanvas = canvas;
    if (isTransparent && smartCrop) {
      finalCanvas = smartTrimTransparentCanvas(canvas, scale, cropMode === 'paper').canvas;
    }

    applySealToCanvas(finalCanvas, scale, options, rect.rotated && cropMode === 'paper');
    return finalCanvas;
  }

  // Full 3-piece traditional Spring Couplet showcase (橫批 + 上聯 + 下聯)
  const baseW = 1080;
  const baseH = 1360;
  const logicalCropX = cropMode === 'paper' ? 96 : 0;
  const logicalCropY = cropMode === 'paper' ? 38 : 0;
  const logicalW = cropMode === 'paper' ? baseW - 192 : baseW;
  const logicalH = cropMode === 'paper' ? baseH - 86 : baseH;
  const setScale = computeSafeExportScale(
    logicalW,
    logicalH,
    (options.outputScale ?? 2) / 2
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * setScale);
  canvas.height = Math.round(logicalH * setScale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(setScale, setScale);
  if (logicalCropX !== 0 || logicalCropY !== 0) {
    ctx.translate(-logicalCropX, -logicalCropY);
  }
  const outW = baseW;
  const outH = baseH;

  if (!options.transparentBackground) {
    drawCoupletBackdrop(ctx, outW, outH);

    // Subtle traditional wooden doorway panels in the background
    ctx.save();
    const doorMarginX = 96;
    const doorTop = 270;
    const doorBottom = outH - 72;
    const doorW = outW - doorMarginX * 2;
    const doorH = doorBottom - doorTop;
    ctx.strokeStyle = 'rgba(218, 178, 108, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(doorMarginX, doorTop, doorW, doorH);
    // Center seam of double wooden doors
    ctx.beginPath();
    ctx.moveTo(outW * 0.5, doorTop);
    ctx.lineTo(outW * 0.5, doorBottom);
    ctx.stroke();
    // Subtle decorative door knockers (門環)
    ctx.fillStyle = 'rgba(206, 164, 88, 0.16)';
    ctx.beginPath();
    ctx.arc(outW * 0.5 - 46, doorTop + doorH * 0.48, 16, 0, Math.PI * 2);
    ctx.arc(outW * 0.5 + 46, doorTop + doorH * 0.48, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Compute target rects for the 3 pieces
  const topW = 600;
  const topH = 160;
  const topRect: CoupletSheetRect = {
    x: (outW - topW) * 0.5,
    y: 66,
    width: topW,
    height: topH,
    centerX: outW * 0.5,
    centerY: 66 + topH * 0.5,
    rotated: false,
  };

  const stripW = 196;
  const stripH = 980;
  const stripY = 290;
  const leftRect: CoupletSheetRect = {
    x: 132,
    y: stripY,
    width: stripW,
    height: stripH,
    centerX: 132 + stripW * 0.5,
    centerY: stripY + stripH * 0.5,
    rotated: false,
  };
  const rightRect: CoupletSheetRect = {
    x: outW - 132 - stripW,
    y: stripY,
    width: stripW,
    height: stripH,
    centerX: outW - 132 - stripW * 0.5,
    centerY: stripY + stripH * 0.5,
    rotated: false,
  };

  // Draw the 3 red/custom paper sheets
  drawCoupletPaperSheet(ctx, topRect, paper, trace, {
    pieceKind: 'top',
    charCount: couplet.horizontalCharCount,
    horizontalOrder: couplet.horizontalOrder,
    showBorder: couplet.showBorder,
    showGuide: options.includeGrid,
    showTrace: options.includeTrace && couplet.showTrace,
    text: couplet.topText,
    seedOffsetX: 40,
    seedOffsetY: 20,
  });
  drawCoupletPaperSheet(ctx, rightRect, paper, trace, {
    pieceKind: 'right',
    charCount: couplet.verticalCharCount,
    horizontalOrder: couplet.horizontalOrder,
    showBorder: couplet.showBorder,
    showGuide: options.includeGrid,
    showTrace: options.includeTrace && couplet.showTrace,
    text: couplet.rightText,
    seedOffsetX: 180,
    seedOffsetY: 90,
  });
  drawCoupletPaperSheet(ctx, leftRect, paper, trace, {
    pieceKind: 'left',
    charCount: couplet.verticalCharCount,
    horizontalOrder: couplet.horizontalOrder,
    showBorder: couplet.showBorder,
    showGuide: options.includeGrid,
    showTrace: options.includeTrace && couplet.showTrace,
    text: couplet.leftText,
    seedOffsetX: 340,
    seedOffsetY: 160,
  });

  // Map and render strokes for each piece
  const pieces: Array<{
    slot: 'top' | 'right' | 'left';
    target: CoupletSheetRect;
  }> = [
    { slot: 'top', target: topRect },
    { slot: 'right', target: rightRect },
    { slot: 'left', target: leftRect },
  ];

  for (const { slot, target } of pieces) {
    const strokes = coupletStrokes[slot] ?? [];
    if (strokes.length === 0) continue;
    const srcStage = pieceStageSizes[slot] ?? {
      width: stageWidth,
      height: stageHeight,
    };
    const srcRect = computeCoupletSheetRect(srcStage.width, srcStage.height, {
      ...couplet,
      layout: 'set',
      activePiece: slot,
    });
    drawMappedCoupletStrokes(
      ctx,
      strokes,
      srcRect,
      target,
      srcStage.width,
      srcStage.height,
      paper
    );
  }

  let finalCanvas = canvas;
  if (isTransparent && smartCrop) {
    finalCanvas = smartTrimTransparentCanvas(canvas, setScale, cropMode === 'paper').canvas;
  }

  applySealToCanvas(finalCanvas, setScale, options);
  return finalCanvas;
}

/**
 * Maps recorded stage strokes onto a target card sheet rect and clips them cleanly
 * to the exact card silhouette path (including bookmark eyelet punch-out).
 */
function drawMappedCardStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  sourceRect: CardSheetRect,
  targetRect: CardSheetRect,
  sourceStageWidth: number,
  sourceStageHeight: number,
  paper: PaperSettings,
  card: CardSettings,
  side: CardSide,
  transparentEyelet: boolean
): void {
  if (strokes.length === 0) return;

  const offW = Math.max(1, Math.round(sourceStageWidth));
  const offH = Math.max(1, Math.round(sourceStageHeight));
  const scale = 2;
  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = offW * scale;
  inkCanvas.height = offH * scale;
  const inkCtx = inkCanvas.getContext('2d')!;
  inkCtx.scale(scale, scale);
  replayStrokes(inkCtx, strokes, offW, offH, 0, 0, {
    paper: resolveCardSidePaper(paper, card, side),
  });

  const sx = targetRect.width / Math.max(1, sourceRect.width);
  const sy = targetRect.height / Math.max(1, sourceRect.height);

  ctx.save();
  ctx.translate(targetRect.centerX, targetRect.centerY);
  traceCardShapePath(ctx, targetRect.width, targetRect.height, card.shape, 0);
  ctx.clip();
  ctx.scale(sx, sy);
  ctx.translate(-sourceRect.centerX, -sourceRect.centerY);
  ctx.drawImage(inkCanvas, 0, 0, offW, offH);
  ctx.restore();

  if (card.shape === 'bookmark') {
    const eyelet = getBookmarkEyelet(targetRect.width, targetRect.height);
    ctx.save();
    ctx.translate(targetRect.centerX, targetRect.centerY);
    if (transparentEyelet) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(eyelet.x, eyelet.y, eyelet.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#25211e';
      ctx.beginPath();
      ctx.arc(eyelet.x, eyelet.y, eyelet.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Renders a shareable Card / Postcard PNG:
 * - 'front' or 'back': single high-res shaped card (supports transparent die-cut PNG)
 * - 'both': Front + Back composed together cleanly (stacked for wide cards, side-by-side for tall/square cards)
 */
export function renderCardExportCanvas(
  stageWidth: number,
  stageHeight: number,
  paper: PaperSettings,
  trace: TraceSettings,
  card: CardSettings,
  cardStrokes: Record<CardSide, StrokeRecord[]>,
  sideStageSizes: Partial<Record<CardSide, { width: number; height: number }>>,
  options: ExportOptions
): HTMLCanvasElement {
  const mode = options.cardExportMode ?? 'both';
  const isTransparent = Boolean(options.transparentBackground);
  const cropMode = options.cropMode ?? 'paper';
  const smartCrop = cropMode !== 'full' && (options.smartCrop ?? true);
  const cardScale = clamp((options.outputScale ?? 2) / 2, 0.5, 1.75);

  const drawSideIntoRect = (
    ctx: CanvasRenderingContext2D,
    targetRect: CardSheetRect,
    side: CardSide
  ) => {
    drawCardSheet(ctx, targetRect, paper, trace, card, side, {
      includeGuide: options.includeGrid,
      includeTrace: options.includeTrace && card.showTrace,
      transparentEyelet: isTransparent,
    });

    const strokes = cardStrokes[side] ?? [];
    if (strokes.length > 0) {
      const srcStage = sideStageSizes[side] ?? {
        width: stageWidth,
        height: stageHeight,
      };
      const srcRect = computeCardSheetRect(srcStage.width, srcStage.height, card.shape);
      drawMappedCardStrokes(
        ctx,
        strokes,
        srcRect,
        targetRect,
        srcStage.width,
        srcStage.height,
        paper,
        card,
        side,
        isTransparent
      );
    }
  };

  if (mode === 'front' || mode === 'back') {
    const baseRect = computeCardSheetRect(1080, 1080, card.shape);
    const isRectShape =
      card.shape === 'landscape' ||
      card.shape === 'portrait' ||
      card.shape === 'square';
    const pad =
      cropMode === 'paper'
        ? isTransparent
          ? 24
          : isRectShape
            ? 0
            : 24
        : isTransparent
          ? 44
          : 84;
    const outW = Math.round(baseRect.width + pad * 2);
    const outH = Math.round(baseRect.height + pad * 2);
    const safeScale = computeSafeExportScale(outW, outH, cardScale);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(outW * safeScale);
    canvas.height = Math.round(outH * safeScale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(safeScale, safeScale);

    if (!isTransparent) {
      drawCardBackdrop(ctx, outW, outH);
    }

    const targetRect: CardSheetRect = {
      x: pad,
      y: pad,
      width: baseRect.width,
      height: baseRect.height,
      centerX: outW * 0.5,
      centerY: outH * 0.5,
    };
    drawSideIntoRect(ctx, targetRect, mode);

    let finalCanvas = canvas;
    if (isTransparent && smartCrop) {
      finalCanvas = smartTrimTransparentCanvas(canvas, safeScale, cropMode === 'paper').canvas;
    }

    applySealToCanvas(finalCanvas, safeScale, options);
    return finalCanvas;
  }

  // Combined Front + Back showcase
  const sample = computeCardSheetRect(920, 920, card.shape);
  const aspect = sample.width / Math.max(1, sample.height);
  const stackVertically = aspect >= 1.18;

  const cardW = stackVertically ? 880 : Math.min(540, Math.round(sample.width * 0.72));
  const cardH = Math.round(cardW / aspect);
  const padX = cropMode === 'paper' ? 32 : 72;
  const padTop = cropMode === 'paper' ? (isTransparent ? 32 : 58) : 76;
  const padBottom = cropMode === 'paper' ? 32 : 72;
  const gap = cropMode === 'paper' ? (stackVertically ? 56 : 44) : (stackVertically ? 84 : 72);
  const labelOffset = 18;

  const outW = stackVertically ? cardW + padX * 2 : cardW * 2 + gap + padX * 2;
  const outH = stackVertically
    ? cardH * 2 + gap + padTop + padBottom
    : cardH + padTop + padBottom;

  const safeScale = computeSafeExportScale(outW, outH, cardScale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(outW * safeScale);
  canvas.height = Math.round(outH * safeScale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(safeScale, safeScale);

  if (!isTransparent) {
    drawCardBackdrop(ctx, outW, outH);
  }

  const frontRect: CardSheetRect = {
    x: padX,
    y: padTop,
    width: cardW,
    height: cardH,
    centerX: padX + cardW * 0.5,
    centerY: padTop + cardH * 0.5,
  };

  const backRect: CardSheetRect = stackVertically
    ? {
        x: padX,
        y: padTop + cardH + gap,
        width: cardW,
        height: cardH,
        centerX: padX + cardW * 0.5,
        centerY: padTop + cardH + gap + cardH * 0.5,
      }
    : {
        x: padX + cardW + gap,
        y: padTop,
        width: cardW,
        height: cardH,
        centerX: padX + cardW + gap + cardW * 0.5,
        centerY: padTop + cardH * 0.5,
      };

  drawSideIntoRect(ctx, frontRect, 'front');
  drawSideIntoRect(ctx, backRect, 'back');

  // Subtle Front / Back captions when studio backdrop is enabled
  if (!isTransparent) {
    ctx.save();
    ctx.fillStyle = 'rgba(245, 232, 210, 0.62)';
    ctx.font = '600 18px "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('FRONT · 正面', frontRect.centerX, frontRect.y - labelOffset);
    ctx.fillText('BACK · 背面', backRect.centerX, backRect.y - labelOffset);
    ctx.restore();
  }

  let finalCanvas = canvas;
  if (isTransparent && smartCrop) {
    finalCanvas = smartTrimTransparentCanvas(canvas, safeScale, cropMode === 'paper').canvas;
  }

  applySealToCanvas(finalCanvas, safeScale, options);
  return finalCanvas;
}

export function createThumbnail(sourceCanvas: HTMLCanvasElement, maxWidth = 420): string {
  const ratio = Math.min(1, maxWidth / Math.max(1, sourceCanvas.width));
  const thumb = document.createElement('canvas');
  thumb.width = Math.max(1, Math.round(sourceCanvas.width * ratio));
  thumb.height = Math.max(1, Math.round(sourceCanvas.height * ratio));
  const ctx = thumb.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function shareArtworkImage(
  dataUrl: string,
  title: string
): Promise<'shared' | 'copied' | 'downloaded'> {
  const blob = await dataUrlToBlob(dataUrl);
  const safeName = `${title.replace(/[^\w\u4e00-\u9fff-]+/g, '_') || 'trace-ink'}.png`;
  const file = new File([blob], safeName, { type: 'image/png' });

  // 1. Native Mobile / OS Share Sheet (LINE, IG, AirDrop, etc.)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: `墨跡臨摹｜${title}`,
      text: `使用 Trace Ink 墨跡臨摹完成的作品：${title}`,
      files: [file],
    });
    return 'shared';
  }

  // 2. Fallback: Copy PNG to Clipboard
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    } catch {
      // Fall through to download
    }
  }

  // 3. Final fallback: Download PNG
  downloadDataUrl(dataUrl, safeName);
  return 'downloaded';
}
