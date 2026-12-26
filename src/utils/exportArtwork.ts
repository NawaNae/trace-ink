import { replayStrokes } from '../engine/inkEngine';
import { renderPaperComposite } from '../engine/paperRenderer';
import type {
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
  const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  renderPaperComposite(ctx, width, height, paper, trace, displayText, {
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
  replayStrokes(inkCtx, strokes, width, height, scrollX, scrollY);

  ctx.drawImage(inkCanvas, 0, 0, width, height);

  if (options.includeSeal) {
    drawRedSeal(ctx, width, height, options.sealText);
  }

  return canvas;
}

export function createThumbnail(sourceCanvas: HTMLCanvasElement, maxWidth = 420): string {
  const ratio = Math.min(1, maxWidth / sourceCanvas.width);
  const thumb = document.createElement('canvas');
  thumb.width = Math.round(sourceCanvas.width * ratio);
  thumb.height = Math.round(sourceCanvas.height * ratio);
  const ctx = thumb.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/jpeg', 0.82);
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
