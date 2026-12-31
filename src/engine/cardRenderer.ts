import { buildFontFamilyString } from '../data/fonts';
import { CARD_SHAPES, CARD_STYLES, isPaperDark } from '../data/presets';
import type {
  CardSettings,
  CardShape,
  CardSheetRect,
  CardSide,
  CardStampMotif,
  CardStyle,
  PaperSettings,
  TraceSettings,
} from '../types';
import { drawCardArtStyle, getCardStyleTextArea } from './cardArtStyles';
import { renderPaperBackground } from './paperRenderer';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes the centered physical card rectangle inside a stage/canvas.
 */
export function computeCardSheetRect(
  width: number,
  height: number,
  shape: CardShape
): CardSheetRect {
  const meta = CARD_SHAPES.find((s) => s.id === shape) ?? CARD_SHAPES[0];
  const aspect = meta.aspect;
  const padX = Math.max(20, width * 0.065);
  const padY = Math.max(26, height * 0.075);
  const maxW = Math.max(140, width - padX * 2);
  const maxH = Math.max(140, height - padY * 2);

  let cardW = maxW;
  let cardH = cardW / aspect;
  if (cardH > maxH) {
    cardH = maxH;
    cardW = cardH * aspect;
  }

  // Keep bookmark comfortably writable on wide screens
  if (shape === 'bookmark') {
    const minBookmarkW = Math.min(maxW, Math.max(140, cardH * 0.34));
    cardW = Math.max(cardW, minBookmarkW);
  }

  const cx = width * 0.5;
  const cy = height * 0.5;
  return {
    x: cx - cardW * 0.5,
    y: cy - cardH * 0.5,
    width: cardW,
    height: cardH,
    centerX: cx,
    centerY: cy,
  };
}

/**
 * Traces the exact silhouette path of a card shape, centered at (0, 0)
 * within [-w/2, w/2] x [-h/2, h/2]. Positive `inset` creates a concentric inner border path.
 */
export function traceCardShapePath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  inset = 0
): void {
  const iw = Math.max(16, w - inset * 2);
  const ih = Math.max(16, h - inset * 2);
  const hw = iw * 0.5;
  const hh = ih * 0.5;

  ctx.beginPath();

  switch (shape) {
    case 'landscape':
    case 'portrait': {
      const r = Math.max(2, 6 - inset * 0.25);
      ctx.roundRect(-hw, -hh, iw, ih, r);
      break;
    }

    case 'square': {
      const r = Math.max(3, 10 - inset * 0.25);
      ctx.roundRect(-hw, -hh, iw, ih, r);
      break;
    }

    case 'rounded': {
      const r = Math.max(8, Math.min(iw, ih) * 0.14);
      ctx.roundRect(-hw, -hh, iw, ih, r);
      break;
    }

    case 'circle': {
      const r = Math.min(hw, hh);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    }

    case 'arch': {
      const r = Math.min(hw, ih * 0.48);
      const bottomR = Math.max(2, 6 - inset * 0.2);
      const archCy = -hh + r;
      ctx.moveTo(-hw, hh - bottomR);
      ctx.lineTo(-hw, archCy);
      ctx.arc(0, archCy, r, Math.PI, 0, false);
      ctx.lineTo(hw, hh - bottomR);
      ctx.quadraticCurveTo(hw, hh, hw - bottomR, hh);
      ctx.lineTo(-hw + bottomR, hh);
      ctx.quadraticCurveTo(-hw, hh, -hw, hh - bottomR);
      ctx.closePath();
      break;
    }

    case 'ticket': {
      if (inset > 0) {
        // Clean inner postage frame inside the perforated border
        const innerPad = Math.max(4, Math.min(w, h) * 0.025);
        const tw = Math.max(16, iw - innerPad * 2);
        const th = Math.max(16, ih - innerPad * 2);
        ctx.roundRect(-tw * 0.5, -th * 0.5, tw, th, 4);
        break;
      }
      const notchR = clamp(Math.min(w, h) * 0.024, 4.5, 9);
      const pitch = notchR * 3.1;
      const corner = notchR * 1.45;
      const hCount = Math.max(4, Math.floor((iw - corner * 2) / pitch));
      const vCount = Math.max(3, Math.floor((ih - corner * 2) / pitch));
      const hStep = (iw - corner * 2) / hCount;
      const vStep = (ih - corner * 2) / vCount;

      ctx.moveTo(-hw, -hh);
      // Top edge (left -> right)
      for (let i = 0; i < hCount; i++) {
        const cx = -hw + corner + (i + 0.5) * hStep;
        ctx.lineTo(cx - notchR, -hh);
        ctx.arc(cx, -hh, notchR, Math.PI, 0, true);
      }
      ctx.lineTo(hw, -hh);
      // Right edge (top -> bottom)
      for (let i = 0; i < vCount; i++) {
        const cy = -hh + corner + (i + 0.5) * vStep;
        ctx.lineTo(hw, cy - notchR);
        ctx.arc(hw, cy, notchR, -Math.PI * 0.5, Math.PI * 0.5, true);
      }
      ctx.lineTo(hw, hh);
      // Bottom edge (right -> left)
      for (let i = hCount - 1; i >= 0; i--) {
        const cx = -hw + corner + (i + 0.5) * hStep;
        ctx.lineTo(cx + notchR, hh);
        ctx.arc(cx, hh, notchR, 0, Math.PI, true);
      }
      ctx.lineTo(-hw, hh);
      // Left edge (bottom -> top)
      for (let i = vCount - 1; i >= 0; i--) {
        const cy = -hh + corner + (i + 0.5) * vStep;
        ctx.lineTo(-hw, cy + notchR);
        ctx.arc(-hw, cy, notchR, Math.PI * 0.5, -Math.PI * 0.5, true);
      }
      ctx.closePath();
      break;
    }

    case 'scallop': {
      if (inset > 0) {
        const innerPad = Math.max(6, Math.min(w, h) * 0.035);
        const sw = Math.max(16, iw - innerPad * 2);
        const sh = Math.max(16, ih - innerPad * 2);
        ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 10);
        break;
      }
      const bumpR = clamp(Math.min(w, h) * 0.032, 6, 12);
      const bx = hw - bumpR;
      const by = hh - bumpR;
      const hCount = Math.max(5, Math.round((bx * 2) / (bumpR * 1.95)));
      const vCount = Math.max(4, Math.round((by * 2) / (bumpR * 1.95)));
      const hStep = (bx * 2) / hCount;
      const vStep = (by * 2) / vCount;

      ctx.moveTo(-bx, -by);
      // Top outward scallops
      for (let i = 0; i < hCount; i++) {
        const cx = -bx + (i + 0.5) * hStep;
        ctx.arc(cx, -by, hStep * 0.5, Math.PI, 0, false);
      }
      // Right outward scallops
      for (let i = 0; i < vCount; i++) {
        const cy = -by + (i + 0.5) * vStep;
        ctx.arc(bx, cy, vStep * 0.5, -Math.PI * 0.5, Math.PI * 0.5, false);
      }
      // Bottom outward scallops
      for (let i = hCount - 1; i >= 0; i--) {
        const cx = -bx + (i + 0.5) * hStep;
        ctx.arc(cx, by, hStep * 0.5, 0, Math.PI, false);
      }
      // Left outward scallops
      for (let i = vCount - 1; i >= 0; i--) {
        const cy = -by + (i + 0.5) * vStep;
        ctx.arc(-bx, cy, vStep * 0.5, Math.PI * 0.5, -Math.PI * 0.5, false);
      }
      ctx.closePath();
      break;
    }

    case 'heart': {
      // Balanced symmetric Bezier heart scaled smoothly inside [-hw, hw] x [-hh, hh]
      const sx = hw * 0.98;
      const sy = hh * 0.96;
      const shiftY = sy * 0.04;
      ctx.moveTo(0, -0.44 * sy + shiftY);
      ctx.bezierCurveTo(
        0.08 * sx,
        -0.96 * sy + shiftY,
        1.0 * sx,
        -0.94 * sy + shiftY,
        0.98 * sx,
        -0.2 * sy + shiftY
      );
      ctx.bezierCurveTo(
        0.96 * sx,
        0.34 * sy + shiftY,
        0.42 * sx,
        0.66 * sy + shiftY,
        0,
        0.96 * sy + shiftY
      );
      ctx.bezierCurveTo(
        -0.42 * sx,
        0.66 * sy + shiftY,
        -0.96 * sx,
        0.34 * sy + shiftY,
        -0.98 * sx,
        -0.2 * sy + shiftY
      );
      ctx.bezierCurveTo(
        -1.0 * sx,
        -0.94 * sy + shiftY,
        -0.08 * sx,
        -0.96 * sy + shiftY,
        0,
        -0.44 * sy + shiftY
      );
      ctx.closePath();
      break;
    }

    case 'bookmark': {
      const r = Math.max(6, Math.min(iw * 0.16, 18 - inset * 0.25));
      ctx.roundRect(-hw, -hh, iw, ih, r);
      break;
    }

    case 'hexagon': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        pts.push([Math.cos(a) * hw, Math.sin(a) * hh]);
      }
      const roundFrac = 0.08;
      for (let i = 0; i < 6; i++) {
        const prev = pts[(i + 5) % 6];
        const curr = pts[i];
        const next = pts[(i + 1) % 6];
        const p1x = curr[0] + (prev[0] - curr[0]) * roundFrac;
        const p1y = curr[1] + (prev[1] - curr[1]) * roundFrac;
        const p2x = curr[0] + (next[0] - curr[0]) * roundFrac;
        const p2y = curr[1] + (next[1] - curr[1]) * roundFrac;
        if (i === 0) ctx.moveTo(p1x, p1y);
        else ctx.lineTo(p1x, p1y);
        ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
      }
      ctx.closePath();
      break;
    }
  }
}

/**
 * Returns the punch-hole eyelet coordinates for bookmark shape (in centered coords).
 */
export function getBookmarkEyelet(w: number, h: number): { x: number; y: number; r: number } {
  const r = clamp(w * 0.068, 5, 11);
  return {
    x: 0,
    y: -h * 0.5 + Math.max(r * 2.4, w * 0.17),
    r,
  };
}

/**
 * Safe inner bounding box (in centered coords) for lines, stamps, and text
 * so content stays visually balanced inside irregular silhouettes.
 */
function getCardInnerSafeRect(
  w: number,
  h: number,
  shape: CardShape
): { x: number; y: number; width: number; height: number } {
  switch (shape) {
    case 'heart': {
      const sw = w * 0.58;
      const sh = h * 0.48;
      return { x: -sw * 0.5, y: -h * 0.25, width: sw, height: sh };
    }
    case 'circle': {
      const side = Math.min(w, h) * 0.64;
      return { x: -side * 0.5, y: -side * 0.5, width: side, height: side };
    }
    case 'arch': {
      const padX = w * 0.1;
      const topY = -h * 0.27;
      const botY = h * 0.42;
      return { x: -w * 0.5 + padX, y: topY, width: w - padX * 2, height: botY - topY };
    }
    case 'bookmark': {
      const padX = w * 0.13;
      const topY = -h * 0.34;
      const botY = h * 0.43;
      return { x: -w * 0.5 + padX, y: topY, width: w - padX * 2, height: botY - topY };
    }
    case 'hexagon': {
      const sw = w * 0.64;
      const sh = h * 0.68;
      return { x: -sw * 0.5, y: -sh * 0.5, width: sw, height: sh };
    }
    case 'ticket':
    case 'scallop': {
      const padX = w * 0.1;
      const padY = h * 0.12;
      return {
        x: -w * 0.5 + padX,
        y: -h * 0.5 + padY,
        width: w - padX * 2,
        height: h - padY * 2,
      };
    }
    default: {
      const padX = w * 0.075;
      const padY = h * 0.09;
      return {
        x: -w * 0.5 + padX,
        y: -h * 0.5 + padY,
        width: w - padX * 2,
        height: h - padY * 2,
      };
    }
  }
}

/**
 * Draws a warm, tactile stationery studio desk backdrop behind the card.
 */
export function drawCardBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    Math.min(width, height) * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.8
  );
  grad.addColorStop(0, '#3a3530');
  grad.addColorStop(0.6, '#272320');
  grad.addColorStop(1, '#1a1715');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Delicate linen desk weave
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 245, 230, 0.018)';
  ctx.lineWidth = 1;
  for (let y = 10; y < height; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a decorative postage stamp box + optional minimalist stamp artwork & postmark.
 */
function drawStampAndPostmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sw: number,
  sh: number,
  motif: CardStampMotif,
  showPostmark: boolean,
  postmarkText: string,
  inkColor: string,
  isDark: boolean
): void {
  ctx.save();

  // Outer stamp perforated outline
  ctx.strokeStyle = inkColor;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 3]);
  ctx.strokeRect(x, y, sw, sh);
  ctx.setLineDash([]);

  // Inner stamp frame
  const pad = Math.max(3, sw * 0.08);
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x + pad, y + pad, sw - pad * 2, sh - pad * 2);

  const cx = x + sw * 0.5;
  const cy = y + sh * 0.5;

  if (motif === 'none') {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = inkColor;
    ctx.font = `600 ${Math.max(8, Math.round(sw * 0.14))}px "Noto Serif TC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POSTAGE', cx, cy - sh * 0.09);
    ctx.fillText('郵票', cx, cy + sh * 0.12);
  } else {
    // Subtle stamp paper tint inside
    ctx.globalAlpha = isDark ? 0.16 : 0.11;
    ctx.fillStyle =
      motif === 'blossom'
        ? '#e11d48'
        : motif === 'mountain'
          ? '#0f766e'
          : motif === 'heart'
            ? '#dc2626'
            : motif === 'sun'
              ? '#d97706'
              : '#b91c1c';
    ctx.fillRect(x + pad, y + pad, sw - pad * 2, sh - pad * 2);

    ctx.globalAlpha = isDark ? 0.72 : 0.68;
    const r = Math.min(sw, sh) * 0.22;

    if (motif === 'blossom') {
      ctx.fillStyle = '#e11d48';
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI * 0.5;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(a) * r * 0.58,
          cy - sh * 0.05 + Math.sin(a) * r * 0.58,
          r * 0.42,
          r * 0.28,
          a,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(cx, cy - sh * 0.05, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (motif === 'mountain') {
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.moveTo(x + pad * 1.6, cy + sh * 0.18);
      ctx.lineTo(cx - sw * 0.08, cy - sh * 0.14);
      ctx.lineTo(cx + sw * 0.14, cy + sh * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha *= 0.7;
      ctx.beginPath();
      ctx.moveTo(cx - sw * 0.02, cy + sh * 0.18);
      ctx.lineTo(cx + sw * 0.18, cy - sh * 0.06);
      ctx.lineTo(x + sw - pad * 1.6, cy + sh * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(cx + sw * 0.18, cy - sh * 0.18, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (motif === 'heart') {
      ctx.fillStyle = '#dc2626';
      ctx.save();
      ctx.translate(cx, cy - sh * 0.04);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.35);
      ctx.bezierCurveTo(r * 0.1, -r * 0.95, r * 1.05, -r * 0.9, r, -r * 0.12);
      ctx.bezierCurveTo(r * 0.95, r * 0.42, r * 0.4, r * 0.72, 0, r * 0.95);
      ctx.bezierCurveTo(-r * 0.4, r * 0.72, -r * 0.95, r * 0.42, -r, -r * 0.12);
      ctx.bezierCurveTo(-r * 1.05, -r * 0.9, -r * 0.1, -r * 0.95, 0, -r * 0.35);
      ctx.fill();
      ctx.restore();
    } else if (motif === 'sun') {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(cx, cy - sh * 0.05, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.76, cy - sh * 0.05 + Math.sin(a) * r * 0.76);
        ctx.lineTo(cx + Math.cos(a) * r * 1.05, cy - sh * 0.05 + Math.sin(a) * r * 1.05);
        ctx.stroke();
      }
    } else if (motif === 'seal') {
      const box = r * 1.55;
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(cx - box * 0.5, cy - sh * 0.06 - box * 0.5, box, box, 3);
      ctx.fill();
      ctx.fillStyle = '#faf5ef';
      ctx.font = `700 ${Math.round(box * 0.58)}px "Noto Serif TC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('郵', cx, cy - sh * 0.05);
    }

    ctx.globalAlpha = 0.52;
    ctx.fillStyle = inkColor;
    ctx.font = `600 ${Math.max(7, Math.round(sw * 0.13))}px "Noto Serif TC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('墨跡郵票', cx, y + sh - pad * 1.2);
  }

  // Vintage circular postmark slightly overlapping left of stamp
  if (showPostmark) {
    const pmR = clamp(sw * 0.36, 15, 30);
    const pmX = x - pmR * 0.42;
    const pmY = y + sh * 0.54;
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;

    ctx.save();
    ctx.globalAlpha = isDark ? 0.34 : 0.32;
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = 1.1;

    ctx.beginPath();
    ctx.arc(pmX, pmY, pmR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(pmX, pmY, pmR * 0.76, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pmX - pmR * 0.72, pmY - pmR * 0.24);
    ctx.lineTo(pmX + pmR * 0.72, pmY - pmR * 0.24);
    ctx.moveTo(pmX - pmR * 0.72, pmY + pmR * 0.24);
    ctx.lineTo(pmX + pmR * 0.72, pmY + pmR * 0.24);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(6.5, Math.round(pmR * 0.27))}px "Noto Serif TC", serif`;
    ctx.fillText((postmarkText || '墨跡郵局').slice(0, 6), pmX, pmY - pmR * 0.47);
    ctx.font = `600 ${Math.max(6, Math.round(pmR * 0.23))}px monospace`;
    ctx.fillText(dateStr, pmX, pmY + 0.5);

    // Subtle wavy cancellation lines to the left
    ctx.lineWidth = 0.85;
    for (let l = -1; l <= 1; l++) {
      const ly = pmY + l * (pmR * 0.32);
      ctx.beginPath();
      ctx.moveTo(pmX - pmR * 1.15, ly);
      ctx.quadraticCurveTo(pmX - pmR * 1.55, ly - 3, pmX - pmR * 1.95, ly);
      ctx.quadraticCurveTo(pmX - pmR * 2.35, ly + 3, pmX - pmR * 2.75, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

export interface CardRuledMetrics {
  /** Whether the active side & layout has ruled writing lines or vertical columns */
  isRuled: boolean;
  /** 'horizontal' for lined / postcard message guide lines, 'vertical' for 花箋豎格, 'none' otherwise */
  orientation: 'horizontal' | 'vertical' | 'none';
  /** Distance between consecutive ruled lines (row height) or columns (column width) in CSS px; null when unruled */
  spacing: number | null;
  /** Total number of ruled lines or columns; 0 when unruled */
  lineCount: number;
  /** Recommended default font size in CSS px so characters fit neatly inside ruled lines/columns */
  recommendedFontSize: number;
  /** Primary writing area rectangle in canvas CSS coordinates (top-left origin) */
  writingArea: { x: number; y: number; width: number; height: number };
}

interface InternalRuledSpec {
  isRuled: boolean;
  orientation: 'horizontal' | 'vertical' | 'none';
  spacing: number | null;
  lineCount: number;
  /** Local card-centered writing area rectangle */
  messageArea: { x: number; y: number; width: number; height: number };
}

function computeCardBackRuledSpec(
  w: number,
  h: number,
  card: CardSettings
): InternalRuledSpec {
  const safe = getCardInnerSafeRect(w, h, card.shape);

  if (card.backLayout === 'blank') {
    return {
      isRuled: false,
      orientation: 'none',
      spacing: null,
      lineCount: 0,
      messageArea: safe,
    };
  }

  if (card.backLayout === 'lined') {
    const lineCount = clamp(Math.round(safe.height / 42), 4, 10);
    const step = safe.height / (lineCount + 0.5);
    return {
      isRuled: true,
      orientation: 'horizontal',
      spacing: step,
      lineCount,
      messageArea: safe,
    };
  }

  if (card.backLayout === 'vertical') {
    const colCount = clamp(Math.round(safe.width / 44), 3, 11);
    const colW = safe.width / colCount;
    return {
      isRuled: true,
      orientation: 'vertical',
      spacing: colW,
      lineCount: colCount,
      messageArea: safe,
    };
  }

  // 'postcard'
  const isWide = safe.width >= safe.height * 0.86;
  if (isWide) {
    const headerH = clamp(safe.height * 0.11, 18, 30);
    const contentTop = safe.y + headerH;
    const contentH = safe.height - headerH;
    const divX = safe.x + safe.width * 0.55;
    const msgArea = {
      x: safe.x + 4,
      y: contentTop + 8,
      width: divX - safe.x - 18,
      height: contentH - 14,
    };
    if (card.showGuide) {
      const msgLines = Math.max(4, Math.min(7, Math.floor(msgArea.height / 36)));
      const mGap = msgArea.height / msgLines;
      return {
        isRuled: true,
        orientation: 'horizontal',
        spacing: mGap,
        lineCount: msgLines,
        messageArea: msgArea,
      };
    }
    return {
      isRuled: false,
      orientation: 'none',
      spacing: null,
      lineCount: 0,
      messageArea: msgArea,
    };
  }

  const stampW = clamp(safe.width * 0.25, 36, 68);
  const stampH = stampW * 1.2;
  const stampY = safe.y + 2;
  const divY = safe.y + safe.height * 0.64;
  const msgArea = {
    x: safe.x + 4,
    y: stampY + stampH + 8,
    width: safe.width - 8,
    height: Math.max(40, divY - (stampY + stampH + 16)),
  };
  if (card.showGuide) {
    const msgLines = Math.max(3, Math.min(6, Math.floor(msgArea.height / 34)));
    const mGap = msgArea.height / msgLines;
    return {
      isRuled: true,
      orientation: 'horizontal',
      spacing: mGap,
      lineCount: msgLines,
      messageArea: msgArea,
    };
  }
  return {
    isRuled: false,
    orientation: 'none',
    spacing: null,
    lineCount: 0,
    messageArea: msgArea,
  };
}

/**
 * Pure helper returning exact ruled line/column spacing and recommended font size
 * for a card on a canvas of size (canvasWidth x canvasHeight).
 */
export function getCardRuledLineSpacing(
  card: CardSettings,
  canvasWidth: number,
  canvasHeight: number,
  side?: CardSide,
  fillRatio = 0.78
): CardRuledMetrics {
  const effectiveSide = side ?? card.activeSide;
  const rect = computeCardSheetRect(canvasWidth, canvasHeight, card.shape);
  const safe = getCardInnerSafeRect(rect.width, rect.height, card.shape);
  const style: CardStyle = card.style ?? 'classic';

  if (effectiveSide === 'front') {
    const textArea = getCardStyleTextArea(
      safe,
      rect.width,
      rect.height,
      card.shape,
      style,
      'front'
    );
    const minDim = Math.min(textArea.width, textArea.height);
    return {
      isRuled: false,
      orientation: 'none',
      spacing: null,
      lineCount: 0,
      recommendedFontSize: clamp(Math.round(minDim * 0.16), 20, 68),
      writingArea: {
        x: rect.centerX + textArea.x,
        y: rect.centerY + textArea.y,
        width: textArea.width,
        height: textArea.height,
      },
    };
  }

  const spec = computeCardBackRuledSpec(rect.width, rect.height, card);
  const ratio = clamp(fillRatio, 0.5, 0.92);
  const recommendedFontSize =
    spec.isRuled && spec.spacing !== null
      ? clamp(Math.round(spec.spacing * ratio), 14, 56)
      : clamp(
          Math.round(Math.min(spec.messageArea.width, spec.messageArea.height) * 0.095),
          16,
          40
        );

  return {
    isRuled: spec.isRuled,
    orientation: spec.orientation,
    spacing: spec.spacing,
    lineCount: spec.lineCount,
    recommendedFontSize,
    writingArea: {
      x: rect.centerX + spec.messageArea.x,
      y: rect.centerY + spec.messageArea.y,
      width: spec.messageArea.width,
      height: spec.messageArea.height,
    },
  };
}

/**
 * Pure helper returning the recommended default font size (CSS px) for the active card side,
 * automatically fitting characters cleanly inside ruled lines or vertical columns when present.
 */
export function getCardRecommendedFontSize(
  card: CardSettings,
  canvasWidth: number,
  canvasHeight: number,
  side?: CardSide,
  fillRatio = 0.78
): number {
  return getCardRuledLineSpacing(card, canvasWidth, canvasHeight, side, fillRatio)
    .recommendedFontSize;
}

/**
 * Draws the back-side stationery layout (postcard divider/stamp/address lines,
 * lined stationery, vertical Chinese letter columns, or blank).
 */
function drawCardBackLayout(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  card: CardSettings,
  isDark: boolean
): InternalRuledSpec {
  const safe = getCardInnerSafeRect(w, h, card.shape);
  const spec = computeCardBackRuledSpec(w, h, card);
  const inkColor = isDark ? '#e7dcc8' : '#574c42';

  if (card.backLayout === 'blank') {
    return spec;
  }

  ctx.save();
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;

  if (card.backLayout === 'postcard') {
    const isWide = safe.width >= safe.height * 0.86;

    if (isWide) {
      // Classic horizontal postcard layout
      const headerH = clamp(safe.height * 0.11, 18, 30);
      ctx.globalAlpha = 0.42;
      ctx.font = `600 ${Math.max(9, Math.round(headerH * 0.48))}px "Noto Serif TC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P O S T   C A R D', safe.x + safe.width * 0.5, safe.y + headerH * 0.42);

      const contentTop = safe.y + headerH;
      const contentH = safe.height - headerH;
      const divX = safe.x + safe.width * 0.55;

      // Center vertical divider
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(divX, contentTop + 4);
      ctx.lineTo(divX, safe.y + safe.height - 4);
      ctx.stroke();

      // Stamp box top-right
      const stampW = clamp(safe.width * 0.155, 44, 82);
      const stampH = stampW * 1.2;
      const stampX = safe.x + safe.width - stampW - 4;
      const stampY = contentTop + 2;
      drawStampAndPostmark(
        ctx,
        stampX,
        stampY,
        stampW,
        stampH,
        card.stampMotif,
        card.showPostmark,
        card.postmarkText,
        inkColor,
        isDark
      );

      // Right-side address lines
      const addrLeft = divX + Math.max(12, safe.width * 0.032);
      const addrRight = safe.x + safe.width - 6;
      const addrStartY = stampY + stampH + clamp(contentH * 0.12, 16, 36);
      const addrAvailH = safe.y + safe.height - addrStartY - 8;
      const lineCount = addrAvailH >= 96 ? 4 : 3;
      const lineGap = addrAvailH / lineCount;

      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 0.9;
      for (let i = 0; i < lineCount; i++) {
        const ly = addrStartY + (i + 0.65) * lineGap;
        ctx.beginPath();
        ctx.moveTo(addrLeft, ly);
        ctx.lineTo(addrRight, ly);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.38;
      ctx.font = `500 ${Math.max(9, Math.round(lineGap * 0.32))}px "Noto Serif TC", serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('To', addrLeft, addrStartY + lineGap * 0.56);

      // Optional faint message writing lines on left when showGuide is enabled
      if (card.showGuide && spec.spacing !== null && spec.lineCount > 0) {
        const { messageArea: msgArea, lineCount: msgLines, spacing: mGap } = spec;
        ctx.globalAlpha = 0.16;
        ctx.setLineDash([3, 4]);
        for (let i = 1; i <= msgLines; i++) {
          const ly = msgArea.y + i * mGap;
          ctx.beginPath();
          ctx.moveTo(msgArea.x, ly);
          ctx.lineTo(msgArea.x + msgArea.width, ly);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.restore();
      return spec;
    }

    // Tall/Vertical postcard layout (Portrait / Arch / Bookmark)
    const stampW = clamp(safe.width * 0.25, 36, 68);
    const stampH = stampW * 1.2;
    const stampX = safe.x + safe.width - stampW - 2;
    const stampY = safe.y + 2;

    ctx.globalAlpha = 0.42;
    ctx.font = `600 ${clamp(safe.width * 0.055, 8.5, 13)}px "Noto Serif TC", serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('POST CARD', safe.x + 4, safe.y + 6);

    drawStampAndPostmark(
      ctx,
      stampX,
      stampY,
      stampW,
      stampH,
      card.stampMotif,
      card.showPostmark && safe.width >= 150,
      card.postmarkText,
      inkColor,
      isDark
    );

    const divY = safe.y + safe.height * 0.64;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(safe.x + 4, divY);
    ctx.lineTo(safe.x + safe.width - 4, divY);
    ctx.stroke();

    // Lower address lines
    const addrTop = divY + 12;
    const addrH = safe.y + safe.height - addrTop - 6;
    const lines = addrH >= 80 ? 3 : 2;
    const gap = addrH / lines;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 0.9;
    for (let i = 0; i < lines; i++) {
      const ly = addrTop + (i + 0.72) * gap;
      ctx.beginPath();
      ctx.moveTo(safe.x + 6, ly);
      ctx.lineTo(safe.x + safe.width - 6, ly);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.38;
    ctx.font = `500 ${Math.max(8.5, Math.round(gap * 0.3))}px "Noto Serif TC", serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('To', safe.x + 6, addrTop + gap * 0.62);

    if (card.showGuide && spec.spacing !== null && spec.lineCount > 0) {
      const { messageArea: msgArea, lineCount: msgLines, spacing: mGap } = spec;
      ctx.globalAlpha = 0.16;
      ctx.setLineDash([3, 4]);
      for (let i = 1; i <= msgLines; i++) {
        const ly = msgArea.y + i * mGap;
        ctx.beginPath();
        ctx.moveTo(msgArea.x, ly);
        ctx.lineTo(msgArea.x + msgArea.width, ly);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    ctx.restore();
    return spec;
  }

  if (card.backLayout === 'lined' && spec.spacing !== null) {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 0.9;
    for (let i = 1; i <= spec.lineCount; i++) {
      const ly = safe.y + i * spec.spacing;
      ctx.beginPath();
      ctx.moveTo(safe.x + 6, ly);
      ctx.lineTo(safe.x + safe.width - 6, ly);
      ctx.stroke();
    }
    ctx.restore();
    return spec;
  }

  // 'vertical': Traditional Chinese vertical letter columns (花箋豎格)
  const colW = spec.spacing ?? safe.width / 5;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 0.85;
  ctx.strokeRect(safe.x, safe.y, safe.width, safe.height);
  for (let i = 1; i < spec.lineCount; i++) {
    const lx = safe.x + i * colW;
    ctx.beginPath();
    ctx.moveTo(lx, safe.y);
    ctx.lineTo(lx, safe.y + safe.height);
    ctx.stroke();
  }
  ctx.restore();
  return spec;
}

/**
 * Draws the optional shape-following decorative border inside the card.
 */
function drawCardBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  card: CardSettings,
  isDark: boolean
): void {
  if (card.borderStyle === 'none') return;

  const baseInset = clamp(Math.min(w, h) * 0.042, 8, 18);
  const strokeColor = isDark
    ? 'rgba(232, 198, 128, 0.48)'
    : 'rgba(138, 108, 72, 0.42)';
  const subtleColor = isDark
    ? 'rgba(232, 198, 128, 0.24)'
    : 'rgba(138, 108, 72, 0.22)';

  ctx.save();
  if (card.borderStyle === 'minimal') {
    traceCardShapePath(ctx, w, h, card.shape, baseInset);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  } else if (card.borderStyle === 'classic') {
    traceCardShapePath(ctx, w, h, card.shape, baseInset);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    traceCardShapePath(ctx, w, h, card.shape, baseInset + 4.5);
    ctx.strokeStyle = subtleColor;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  } else if (card.borderStyle === 'dashed') {
    traceCardShapePath(ctx, w, h, card.shape, baseInset);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/**
 * Draws faint alignment guide crosshairs/margins when showGuide is enabled.
 */
function drawCardGuides(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shape: CardShape,
  isDark: boolean
): void {
  const safe = getCardInnerSafeRect(w, h, shape);
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(245, 222, 179, 0.22)' : 'rgba(148, 118, 86, 0.22)';
  ctx.lineWidth = 0.85;
  ctx.setLineDash([4, 5]);

  const cx = safe.x + safe.width * 0.5;
  const cy = safe.y + safe.height * 0.5;
  ctx.beginPath();
  ctx.moveTo(safe.x, cy);
  ctx.lineTo(safe.x + safe.width, cy);
  ctx.moveTo(cx, safe.y);
  ctx.lineTo(cx, safe.y + safe.height);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Draws centered multi-line trace text inside the target safe area.
 * When `ruled` metrics are provided, characters automatically fit inside each
 * horizontal ruled row or vertical ruled column without crossing the lines.
 */
function drawCardTraceText(
  ctx: CanvasRenderingContext2D,
  area: { x: number; y: number; width: number; height: number },
  text: string,
  trace: TraceSettings,
  isDark: boolean,
  isFront: boolean,
  preferVertical: boolean,
  ruled?: InternalRuledSpec
): void {
  const raw = text.replace(/\r/g, '').trim();
  if (!raw) return;

  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return;

  const fontFamily = buildFontFamilyString(trace.fontStack);
  ctx.save();
  ctx.fillStyle = isDark ? '#f5ead6' : '#574c42';
  ctx.globalAlpha = clamp(trace.opacity * 1.05, 0.14, 0.42);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cx = area.x + area.width * 0.5;
  const cy = area.y + area.height * 0.5;

  // Ruled vertical columns (花箋豎格): fit characters strictly inside each column
  if (ruled?.isRuled && ruled.orientation === 'vertical' && ruled.spacing !== null) {
    const colW = ruled.spacing;
    const totalCols = Math.max(1, ruled.lineCount);
    const maxCharsInCol = Math.max(...lines.map((l) => Array.from(l).length));
    const fitByCol = colW * 0.78;
    const fitByHeight = (area.height * 0.88) / Math.max(1, maxCharsInCol * 1.12);
    const fontSize = clamp(Math.round(Math.min(fitByCol, fitByHeight)), 13, 48);
    ctx.font = `${fontSize}px ${fontFamily}`;

    const charStep = fontSize * 1.12;
    const visibleCols = lines.slice(0, totalCols);
    const startCol = Math.max(0, Math.floor((totalCols - visibleCols.length) * 0.35));

    visibleCols.forEach((line, idx) => {
      const colIdx = startCol + idx;
      const colX = area.x + area.width - (colIdx + 0.5) * colW;
      const chars = Array.from(line);
      const startY = area.y + Math.max(fontSize * 0.75, (area.height - (chars.length - 1) * charStep) * 0.28);
      chars.forEach((ch, rIdx) => {
        const py = startY + rIdx * charStep;
        if (py <= area.y + area.height - fontSize * 0.35) {
          ctx.fillText(ch, colX, py);
        }
      });
    });

    ctx.restore();
    return;
  }

  // Ruled horizontal lines (橫線書寫面 / 明信片輔助線): fit each line cleanly inside its row
  if (ruled?.isRuled && ruled.orientation === 'horizontal' && ruled.spacing !== null) {
    const rowStep = ruled.spacing;
    const totalRows = Math.max(1, ruled.lineCount);
    const maxLineLen = Math.max(...lines.map((l) => Array.from(l).length));
    const fitByRow = rowStep * 0.78;
    const fitByWidth = ((area.width - 16) * 0.92) / Math.max(1, maxLineLen * 1.04);
    const fontSize = clamp(Math.round(Math.min(fitByRow, fitByWidth)), 13, 44);
    ctx.font = `${fontSize}px ${fontFamily}`;

    const visibleLines = lines.slice(0, totalRows);
    const startRow = Math.max(0, Math.floor((totalRows - visibleLines.length) * 0.32));

    visibleLines.forEach((line, idx) => {
      const rowIdx = startRow + idx;
      // Rest character comfortably above the ruled bottom line (y = area.y + (rowIdx + 1) * rowStep)
      const rowCenterY = area.y + (rowIdx + 0.52) * rowStep;
      ctx.fillText(line, cx, rowCenterY);
    });

    ctx.restore();
    return;
  }

  if (preferVertical) {
    const maxCharsInCol = Math.max(...lines.map((l) => Array.from(l).length));
    const colCount = lines.length;
    const maxFontByH = (area.height * 0.82) / Math.max(1, maxCharsInCol * 1.15);
    const maxFontByW = (area.width * 0.78) / Math.max(1, colCount * 1.38);
    const fontSize = clamp(
      Math.round(Math.min(maxFontByH, maxFontByW, isFront ? 76 : 36)),
      16,
      isFront ? 76 : 38
    );
    ctx.font = `${fontSize}px ${fontFamily}`;
    const colStep = fontSize * 1.32;
    const charStep = fontSize * 1.14;
    const totalW = (colCount - 1) * colStep;
    const rightX = cx + totalW * 0.5;

    lines.forEach((line, colIdx) => {
      const chars = Array.from(line);
      const colX = rightX - colIdx * colStep;
      const startY = cy - ((chars.length - 1) * charStep) * 0.5;
      chars.forEach((ch, rIdx) => {
        ctx.fillText(ch, colX, startY + rIdx * charStep);
      });
    });
  } else {
    const maxLineLen = Math.max(...lines.map((l) => Array.from(l).length));
    const maxFontByW = (area.width * 0.86) / Math.max(1, maxLineLen * 1.06);
    const maxFontByH = (area.height * 0.76) / Math.max(1, lines.length * 1.42);
    const fontSize = clamp(
      Math.round(Math.min(maxFontByW, maxFontByH, isFront ? 72 : 34)),
      15,
      isFront ? 72 : 36
    );
    ctx.font = `${fontSize}px ${fontFamily}`;
    const lineStep = fontSize * 1.42;
    const startY = cy - ((lines.length - 1) * lineStep) * 0.5;

    lines.forEach((line, idx) => {
      ctx.fillText(line, cx, startY + idx * lineStep);
    });
  }

  ctx.restore();
}

/**
 * Resolves the effective PaperSettings for a specific card side
 * (allows clean ivory back when front uses a photo or dark cover!).
 */
export function resolveCardSidePaper(
  paper: PaperSettings,
  card: CardSettings,
  side: CardSide
): PaperSettings {
  if (side === 'back' && card.backPaper === 'ivory') {
    return {
      ...paper,
      material: 'ivory',
      hasCustomBgImage: false,
    };
  }
  return paper;
}

/**
 * Renders one complete card side (front or back) inside `rect`,
 * with realistic drop shadow, shape-clipped paper material, optional border,
 * back-side postcard/lined/vertical structure, guides, and trace text.
 */
export function drawCardSheet(
  ctx: CanvasRenderingContext2D,
  rect: CardSheetRect,
  paper: PaperSettings,
  trace: TraceSettings,
  card: CardSettings,
  side: CardSide,
  options?: {
    includeGuide?: boolean;
    includeTrace?: boolean;
    transparentEyelet?: boolean;
    seedOffsetX?: number;
    seedOffsetY?: number;
  }
): void {
  const effectivePaper = resolveCardSidePaper(paper, card, side);
  const darkPaper = isPaperDark(effectivePaper.material, effectivePaper.customBgColor);
  const includeGuide = options?.includeGuide ?? card.showGuide;
  const includeTrace = (options?.includeTrace ?? true) && card.showTrace;
  const seedOffsetX = options?.seedOffsetX ?? (side === 'front' ? 0 : 280);
  const seedOffsetY = options?.seedOffsetY ?? (side === 'front' ? 0 : 140);

  ctx.save();
  ctx.translate(rect.centerX, rect.centerY);

  // Soft studio drop shadow matching exact card shape
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 10;
  traceCardShapePath(ctx, rect.width, rect.height, card.shape, 0);
  ctx.fillStyle = darkPaper ? '#1f1d1b' : '#ebe4d8';
  ctx.fill();
  ctx.restore();

  // Clip to exact card silhouette & fill shared paper texture
  ctx.save();
  traceCardShapePath(ctx, rect.width, rect.height, card.shape, 0);
  ctx.clip();

  ctx.save();
  ctx.translate(-rect.width * 0.5, -rect.height * 0.5);
  renderPaperBackground(
    ctx,
    rect.width,
    rect.height,
    effectivePaper,
    seedOffsetX,
    seedOffsetY
  );
  ctx.restore();

  // Subtle ambient vignette & bevel edge lighting for paper realism
  const edgeGrad = ctx.createRadialGradient(
    0,
    0,
    Math.min(rect.width, rect.height) * 0.28,
    0,
    0,
    Math.max(rect.width, rect.height) * 0.78
  );
  edgeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
  edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(-rect.width * 0.5, -rect.height * 0.5, rect.width, rect.height);

  // Artistic card theme / decorative background (Christmas, Birthday Cake, Washi Tape, Motifs)
  const cardStyle: CardStyle = card.style ?? 'classic';
  const safe = getCardInnerSafeRect(rect.width, rect.height, card.shape);
  if (cardStyle !== 'classic') {
    if (side === 'front') {
      drawCardArtStyle(ctx, rect.width, rect.height, card.shape, safe, cardStyle, darkPaper, {
        subtle: false,
      });
    } else if (card.styleOnBack !== false) {
      drawCardArtStyle(ctx, rect.width, rect.height, card.shape, safe, cardStyle, darkPaper, {
        subtle: card.backLayout !== 'blank',
      });
    }
  }

  // Decorative border
  drawCardBorder(ctx, rect.width, rect.height, card, darkPaper);

  // Side-specific structure & trace text
  if (side === 'front') {
    if (includeGuide) {
      drawCardGuides(ctx, rect.width, rect.height, card.shape, darkPaper);
    }
    if (includeTrace && card.frontText.trim()) {
      const textArea = getCardStyleTextArea(
        safe,
        rect.width,
        rect.height,
        card.shape,
        cardStyle,
        'front'
      );
      const preferVertical =
        card.shape === 'bookmark' ||
        card.shape === 'portrait' ||
        card.shape === 'arch';
      drawCardTraceText(
        ctx,
        textArea,
        card.frontText,
        trace,
        darkPaper,
        true,
        preferVertical
      );
    }
  } else {
    const backSpec = drawCardBackLayout(
      ctx,
      rect.width,
      rect.height,
      card,
      darkPaper
    );
    if (includeGuide && card.backLayout === 'blank') {
      drawCardGuides(ctx, rect.width, rect.height, card.shape, darkPaper);
    }
    if (includeTrace && card.backText.trim()) {
      const preferVertical =
        card.backLayout === 'vertical' ||
        (card.backLayout === 'blank' && card.shape === 'bookmark');
      drawCardTraceText(
        ctx,
        backSpec.messageArea,
        card.backText,
        trace,
        darkPaper,
        false,
        preferVertical,
        backSpec
      );
    }
  }

  ctx.restore(); // End shape clip

  // Crisp subtle paper edge rim
  ctx.save();
  traceCardShapePath(ctx, rect.width, rect.height, card.shape, 0);
  ctx.strokeStyle = darkPaper
    ? 'rgba(255, 255, 255, 0.14)'
    : 'rgba(120, 102, 82, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Bookmark ribbon punch-hole eyelet
  if (card.shape === 'bookmark') {
    const eyelet = getBookmarkEyelet(rect.width, rect.height);
    ctx.save();
    if (options?.transparentEyelet) {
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

    // Subtle brass/gold eyelet ring
    ctx.save();
    ctx.strokeStyle = darkPaper
      ? 'rgba(232, 198, 128, 0.55)'
      : 'rgba(166, 130, 74, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(eyelet.x, eyelet.y, eyelet.r + 0.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders the live Card & Postcard canvas backdrop + active side sheet.
 */
export function renderCardComposite(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperSettings,
  trace: TraceSettings,
  card: CardSettings,
  options?: {
    side?: CardSide;
    includeBackdrop?: boolean;
    includeGuide?: boolean;
    includeTrace?: boolean;
  }
): void {
  const side = options?.side ?? card.activeSide;
  const includeBackdrop = options?.includeBackdrop ?? true;
  if (includeBackdrop) {
    drawCardBackdrop(ctx, width, height);
  }

  const rect = computeCardSheetRect(width, height, card.shape);
  drawCardSheet(ctx, rect, paper, trace, card, side, {
    includeGuide: options?.includeGuide ?? card.showGuide,
    includeTrace: (options?.includeTrace ?? true) && card.showTrace,
    transparentEyelet: !includeBackdrop,
  });

  if (!includeBackdrop) return;

  // Subtle side + shape + style caption in studio margin
  const shapeMeta = CARD_SHAPES.find((s) => s.id === card.shape);
  const styleMeta = CARD_STYLES.find((s) => s.id === (card.style ?? 'classic'));
  ctx.save();
  ctx.fillStyle = 'rgba(245, 232, 210, 0.52)';
  ctx.font = '500 12px "Noto Serif TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const kindLabel = card.kind === 'postcard' ? '明信片' : '手寫卡片';
  const stylePart =
    styleMeta && styleMeta.id !== 'classic' ? ` · ${styleMeta.label}` : '';
  const sideLabel = side === 'front' ? '正面（封面）' : '背面（內頁 / 通訊面）';
  ctx.fillText(
    `${kindLabel}${stylePart} · ${shapeMeta?.label ?? ''} · ${sideLabel}`,
    width * 0.5,
    height - 10
  );
  ctx.restore();
}
