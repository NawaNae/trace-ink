import { replayStrokes } from '../engine/inkEngine';
import {
  computeCardSheetRect,
  drawCardBackdrop,
  drawCardSheet,
  getBookmarkEyelet,
  resolveCardSidePaper,
  traceCardShapePath,
} from '../engine/cardRenderer';
import {
  computeCoupletSheetRect,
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

function drawRedSeal(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sealText: string
): void {
  const text = (sealText || '墨跡').trim().slice(0, 4);
  if (!text) return;

  const size = Math.max(36, Math.min(54, Math.round(Math.min(width, height) * 0.065)));
  const margin = Math.round(size * 0.65);
  const x = margin;
  const y = height - size - margin;

  ctx.save();
  // Traditional cinnabar red seal stamp
  ctx.fillStyle = 'rgba(185, 28, 28, 0.88)';
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.92)';
  ctx.lineWidth = 2;

  // Rounded seal border
  const r = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, r);
  ctx.fill();

  ctx.fillStyle = '#faf5ef';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(text);
  if (chars.length <= 2) {
    const fs = Math.round(size * (chars.length === 1 ? 0.62 : 0.42));
    ctx.font = `700 ${fs}px "Noto Serif TC", serif`;
    if (chars.length === 1) {
      ctx.fillText(chars[0], x + size / 2, y + size / 2 + 1);
    } else {
      ctx.fillText(chars[0], x + size / 2, y + size * 0.3);
      ctx.fillText(chars[1], x + size / 2, y + size * 0.72);
    }
  } else {
    const fs = Math.round(size * 0.38);
    ctx.font = `700 ${fs}px "Noto Serif TC", serif`;
    // 2x2 traditional right-to-left seal layout
    const positions = [
      [x + size * 0.72, y + size * 0.3],
      [x + size * 0.72, y + size * 0.72],
      [x + size * 0.28, y + size * 0.3],
      [x + size * 0.28, y + size * 0.72],
    ];
    chars.forEach((ch, idx) => {
      if (positions[idx]) {
        ctx.fillText(ch, positions[idx][0], positions[idx][1]);
      }
    });
  }

  ctx.restore();
}

function computeSafeExportScale(width: number, height: number): number {
  const baseScale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  const maxDim = 8192;
  const maxArea = 24_000_000;
  const dimScale = Math.min(maxDim / Math.max(1, width), maxDim / Math.max(1, height));
  const areaScale = Math.sqrt(maxArea / Math.max(1, width * height));
  return Math.max(0.5, Math.min(baseScale, dimScale, areaScale));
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
  if (isScroll && options.fullScrollExport) {
    return renderFullScrollCompositeCanvas(
      width,
      height,
      paper,
      trace,
      displayText,
      strokes,
      options
    );
  }

  const scale = computeSafeExportScale(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  renderPaperComposite(ctx, width, height, paper, trace, displayText, {
    includeBackground: !options.transparentBackground,
    includeGrid: options.includeGrid,
    includeTrace: options.includeTrace,
    pageIndex,
    scrollX,
    scrollY,
  });

  // Render ink on an offscreen transparent canvas so eraser strokes don't erase the paper!
  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = Math.round(width * scale);
  inkCanvas.height = Math.round(height * scale);
  const inkCtx = inkCanvas.getContext('2d')!;
  inkCtx.scale(scale, scale);
  replayStrokes(inkCtx, strokes, width, height, scrollX, scrollY, { paper });

  ctx.drawImage(inkCanvas, 0, 0, width, height);

  if (options.includeSeal) {
    drawRedSeal(ctx, width, height, options.sealText);
  }

  return canvas;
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
  options: ExportOptions
): HTMLCanvasElement {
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
  for (let s = 0; s < strokes.length; s++) {
    const stroke = strokes[s];
    const pad = Math.max(28, stroke.brush.size * 1.5);
    const pts = stroke.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dist =
        scrollAxis === 'y'
          ? p.y + pad
          : growSign === 1
            ? p.x + pad
            : stageWidth - p.x + pad;
      if (dist > strokeExtent) strokeExtent = dist;
    }
  }

  const baseSpan = scrollAxis === 'y' ? stageHeight : stageWidth;
  const fullSpan = Math.max(
    baseSpan,
    Math.ceil(Math.max(traceExtent, strokeExtent + 36))
  );

  const exportW = scrollAxis === 'y' ? stageWidth : fullSpan;
  const exportH = scrollAxis === 'y' ? fullSpan : stageHeight;
  const startScrollX =
    scrollAxis === 'x' && growSign === -1 ? stageWidth - exportW : 0;
  const startScrollY = 0;

  const scale = computeSafeExportScale(exportW, exportH);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(exportW * scale);
  canvas.height = Math.round(exportH * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const includeBackground = !options.transparentBackground;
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
          scrollY: offsetY,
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

  if (options.includeSeal) {
    drawRedSeal(ctx, exportW, exportH, options.sealText);
  }

  return canvas;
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

  if (!isFullSet) {
    const slot: CoupletSlot =
      couplet.layout === 'diamond'
        ? 'diamond'
        : couplet.layout === 'strip'
          ? 'strip'
          : couplet.activePiece;
    const width = Math.max(480, stageWidth);
    const height = Math.max(480, stageHeight);
    const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    renderCoupletComposite(ctx, width, height, paper, trace, couplet, {
      includeBackdrop: !options.transparentBackground,
      includeTrace: options.includeTrace,
      includeGuide: options.includeGrid,
    });

    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = Math.round(width * scale);
    inkCanvas.height = Math.round(height * scale);
    const inkCtx = inkCanvas.getContext('2d')!;
    inkCtx.scale(scale, scale);
    replayStrokes(inkCtx, coupletStrokes[slot] ?? [], width, height, 0, 0, { paper });
    ctx.drawImage(inkCanvas, 0, 0, width, height);

    if (options.includeSeal) {
      drawRedSeal(ctx, width, height, options.sealText);
    }
    return canvas;
  }

  // Full 3-piece traditional Spring Couplet showcase (橫批 + 上聯 + 下聯)
  const outW = 1080;
  const outH = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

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

  if (options.includeSeal) {
    drawRedSeal(ctx, outW, outH, options.sealText);
  }

  return canvas;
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
    const pad = isTransparent ? 44 : 84;
    const outW = Math.round(baseRect.width + pad * 2);
    const outH = Math.round(baseRect.height + pad * 2);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d')!;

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

    if (options.includeSeal) {
      drawRedSeal(ctx, outW, outH, options.sealText);
    }
    return canvas;
  }

  // Combined Front + Back showcase
  const sample = computeCardSheetRect(920, 920, card.shape);
  const aspect = sample.width / Math.max(1, sample.height);
  const stackVertically = aspect >= 1.18;

  const cardW = stackVertically ? 880 : Math.min(540, Math.round(sample.width * 0.72));
  const cardH = Math.round(cardW / aspect);
  const padX = 72;
  const padTop = 76;
  const padBottom = 72;
  const gap = stackVertically ? 84 : 72;
  const labelOffset = 22;

  const outW = stackVertically ? cardW + padX * 2 : cardW * 2 + gap + padX * 2;
  const outH = stackVertically
    ? cardH * 2 + gap + padTop + padBottom
    : cardH + padTop + padBottom;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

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

  if (options.includeSeal) {
    drawRedSeal(ctx, outW, outH, options.sealText);
  }

  return canvas;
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
