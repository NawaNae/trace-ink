import { GRID_TYPES } from '../data/presets';
import {
  computeCardSheetRect,
  getCardRuledLineSpacing,
} from '../engine/cardRenderer';
import {
  computeCellGridLayout,
  computeScrollGridMetrics,
  resolvePageMargins,
} from '../engine/paperRenderer';
import type {
  CardSettings,
  PaperSettings,
  TraceBlockRole,
  TraceBlockScope,
  WorkspaceMode,
} from '../types';

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type GridFitKind = 'cell' | 'lined' | 'verticalColumn' | 'square' | 'free';

export interface GridFitMetrics {
  /** Whether the active surface has structured grid cells or ruled lines */
  hasGrid: boolean;
  /** Classification of the grid/ruling */
  kind: GridFitKind;
  /** Actual pixel cell size or ruled line/column spacing */
  cellSize: number;
  /** Recommended pixel font size (~78-84% of cellSize / lineHeight) */
  recommendedFontSize: number;
  /** Target fill ratio relative to cellSize */
  fillRatio: number;
  /** Recommended classic trace.fontScale (0.5 - 0.95) for paperRenderer.ts */
  recommendedFontScale: number;
  /** Recommended CSS line-height multiplier so multiline blocks track ruled lines/cells */
  recommendedLineHeight: number;
  /** Recommended CSS letter-spacing in em */
  recommendedLetterSpacing: number;
  /** Concise Traditional Chinese label describing the detected grid & target size */
  label: string;
  /** Active sheet/card coordinate frame in stage CSS pixels */
  frameRect: RectBox;
  /** Optional normalized writing area (0..1 relative to frameRect) */
  writingAreaNorm?: RectBox;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Pure calculation for regular calligraphy tracing paper (paged or scroll,
 * cell grids, ruled lines, slanted lines, square grid, or blank paper).
 */
export function computePracticeGridFit(
  stageWidth: number,
  stageHeight: number,
  paper: PaperSettings
): GridFitMetrics {
  const safeW = Math.max(120, stageWidth || 900);
  const safeH = Math.max(120, stageHeight || 650);
  const margins = resolvePageMargins(safeW, safeH, paper);
  const frameRect: RectBox = margins.hasCustom
    ? {
        x: margins.left,
        y: margins.top,
        width: Math.max(80, safeW - margins.left - margins.right),
        height: Math.max(80, safeH - margins.top - margins.bottom),
      }
    : { x: 0, y: 0, width: safeW, height: safeH };
  const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
  const gridLabel = gridMeta?.label ?? '字格';

  if (gridMeta?.isCellGrid) {
    const isScroll = paper.layoutMode === 'scroll';
    const cellSize = isScroll
      ? computeScrollGridMetrics(safeW, safeH, paper).cellSize
      : computeCellGridLayout(safeW, safeH, paper).cellSize;

    // 回宮格 has an inner palace guide box, so slightly tighter ratio keeps strokes balanced
    const fillRatio = paper.gridType === 'huigong' ? 0.74 : 0.8;
    const recommendedFontSize = clamp(Math.round(cellSize * fillRatio), 16, 150);
    const gap = paper.gridType === 'manuscript' ? Math.round(cellSize * 0.24) : 0;
    const pitch = cellSize + gap;
    const recommendedLineHeight = Number(
      clamp(pitch / Math.max(1, recommendedFontSize), 1.08, 2.2).toFixed(2)
    );
    const recommendedLetterSpacing = Number(
      clamp((cellSize - recommendedFontSize) / Math.max(1, recommendedFontSize), 0, 0.5).toFixed(2)
    );

    return {
      hasGrid: true,
      kind: 'cell',
      cellSize,
      recommendedFontSize,
      fillRatio,
      recommendedFontScale: fillRatio,
      recommendedLineHeight,
      recommendedLetterSpacing,
      label: `${gridLabel} ${Math.round(cellSize)}px → 建議 ${recommendedFontSize}px`,
      frameRect,
    };
  }

  if (paper.gridType === 'lined' || paper.gridType === 'slanted') {
    const lineHeight =
      paper.gridType === 'slanted'
        ? Math.max(36, Math.round(paper.gridSize * 0.72))
        : Math.max(32, Math.round(paper.gridSize * 0.65));
    const fillRatio = 0.8;
    const recommendedFontSize = clamp(Math.round(lineHeight * fillRatio), 16, 110);
    // paperRenderer.ts computes `lineHeight * trace.fontScale * 0.84` for lined/slanted
    const recommendedFontScale = Number(
      clamp(fillRatio / 0.84, 0.5, 0.95).toFixed(2)
    );
    const recommendedLineHeight = Number(
      clamp(lineHeight / Math.max(1, recommendedFontSize), 1.1, 2.0).toFixed(2)
    );

    return {
      hasGrid: true,
      kind: 'lined',
      cellSize: lineHeight,
      recommendedFontSize,
      fillRatio,
      recommendedFontScale,
      recommendedLineHeight,
      recommendedLetterSpacing: 0.08,
      label: `${gridLabel}行距 ${Math.round(lineHeight)}px → 建議 ${recommendedFontSize}px`,
      frameRect,
    };
  }

  if (paper.gridType === 'square') {
    const step = Math.max(20, Math.round(paper.gridSize * 0.45));
    const fillRatio = 0.8;
    const recommendedFontSize = clamp(Math.round(step * fillRatio), 14, 96);
    // paperRenderer.ts uses lineHeight = max(44, round(gridSize * 0.92)) and fontSize = lineHeight * fontScale * 0.78
    const rendererLineHeight = Math.max(44, Math.round(paper.gridSize * 0.92));
    const recommendedFontScale = Number(
      clamp(recommendedFontSize / Math.max(1, rendererLineHeight * 0.78), 0.5, 0.95).toFixed(2)
    );
    const recommendedLineHeight = Number(
      clamp(step / Math.max(1, recommendedFontSize), 1.1, 2.0).toFixed(2)
    );

    return {
      hasGrid: true,
      kind: 'square',
      cellSize: step,
      recommendedFontSize,
      fillRatio,
      recommendedFontScale,
      recommendedLineHeight,
      recommendedLetterSpacing: Number(
        clamp((step - recommendedFontSize) / Math.max(1, recommendedFontSize), 0, 0.5).toFixed(2)
      ),
      label: `方格 ${Math.round(step)}px → 建議 ${recommendedFontSize}px`,
      frameRect,
    };
  }

  // Blank paper ('none')
  const baseLine = Math.max(44, Math.round(paper.gridSize * 0.92));
  const fillRatio = 0.78;
  const recommendedFontSize = clamp(Math.round(baseLine * fillRatio), 20, 120);
  return {
    hasGrid: false,
    kind: 'free',
    cellSize: baseLine,
    recommendedFontSize,
    fillRatio,
    recommendedFontScale: 0.8,
    recommendedLineHeight: 1.45,
    recommendedLetterSpacing: 0.12,
    label: `無格白紙 → 參考字級 ${recommendedFontSize}px`,
    frameRect,
  };
}

/**
 * Pure calculation for Card & Postcard mode.
 * Delegates directly to `getCardRuledLineSpacing` in `cardRenderer.ts` so
 * ruled-card line/column spacing, artistic style text areas, and default font sizing
 * stay 100% consistent across all card styles, shapes, and back layouts.
 */
export function computeCardGridFit(
  stageWidth: number,
  stageHeight: number,
  card: CardSettings
): GridFitMetrics {
  const safeW = Math.max(160, stageWidth || 900);
  const safeH = Math.max(160, stageHeight || 650);
  const cardRect = computeCardSheetRect(safeW, safeH, card.shape);
  const frameRect: RectBox = {
    x: cardRect.x,
    y: cardRect.y,
    width: cardRect.width,
    height: cardRect.height,
  };

  const fillRatio = 0.78;
  const ruled = getCardRuledLineSpacing(
    card,
    safeW,
    safeH,
    card.activeSide,
    fillRatio
  );

  const writingAreaNorm: RectBox = {
    x: clamp(
      (ruled.writingArea.x - cardRect.x) / Math.max(1, cardRect.width),
      0.02,
      0.95
    ),
    y: clamp(
      (ruled.writingArea.y - cardRect.y) / Math.max(1, cardRect.height),
      0.02,
      0.95
    ),
    width: clamp(
      ruled.writingArea.width / Math.max(1, cardRect.width),
      0.1,
      0.96
    ),
    height: clamp(
      ruled.writingArea.height / Math.max(1, cardRect.height),
      0.1,
      0.96
    ),
  };

  if (ruled.isRuled && ruled.spacing !== null) {
    const step = ruled.spacing;
    const recommendedFontSize = ruled.recommendedFontSize;
    const recommendedLineHeight = Number(
      clamp(step / Math.max(1, recommendedFontSize), 1.15, 1.85).toFixed(2)
    );

    if (ruled.orientation === 'vertical') {
      return {
        hasGrid: true,
        kind: 'verticalColumn',
        cellSize: step,
        recommendedFontSize,
        fillRatio,
        recommendedFontScale: fillRatio,
        recommendedLineHeight,
        recommendedLetterSpacing: 0.12,
        label: `花箋豎格 ${Math.round(step)}px → 建議 ${recommendedFontSize}px`,
        frameRect,
        writingAreaNorm,
      };
    }

    const isPostcard = card.backLayout === 'postcard';
    return {
      hasGrid: true,
      kind: 'lined',
      cellSize: step,
      recommendedFontSize,
      fillRatio,
      recommendedFontScale: fillRatio,
      recommendedLineHeight,
      recommendedLetterSpacing: isPostcard ? 0.06 : 0.08,
      label: isPostcard
        ? `明信片行距 ${Math.round(step)}px → 建議 ${recommendedFontSize}px`
        : `卡片橫線 ${Math.round(step)}px → 建議 ${recommendedFontSize}px`,
      frameRect,
      writingAreaNorm,
    };
  }

  const baseSize = ruled.recommendedFontSize;
  const isFront = card.activeSide === 'front';
  const label = isFront
    ? `卡片封面 → 建議字級 ${baseSize}px`
    : card.backLayout === 'postcard'
      ? `明信片書寫面 → 建議內文 ${baseSize}px`
      : `空白卡片背面 → 建議內文 ${baseSize}px`;

  return {
    hasGrid: false,
    kind: 'free',
    cellSize: Math.round(baseSize * 1.35),
    recommendedFontSize: baseSize,
    fillRatio: isFront ? 0.8 : fillRatio,
    recommendedFontScale: isFront ? 0.8 : fillRatio,
    recommendedLineHeight: isFront ? 1.4 : 1.45,
    recommendedLetterSpacing: isFront ? 0.1 : 0.08,
    label,
    frameRect,
    writingAreaNorm,
  };
}

/**
 * Unified grid-fit calculation across Practice and Card modes.
 */
export function computeGridFitMetrics(
  workspaceMode: WorkspaceMode,
  stageWidth: number,
  stageHeight: number,
  paper: PaperSettings,
  card: CardSettings
): GridFitMetrics {
  if (workspaceMode === 'card') {
    return computeCardGridFit(stageWidth, stageHeight, card);
  }
  return computePracticeGridFit(stageWidth, stageHeight, paper);
}

/**
 * Resolves the active TraceBlockScope for the current workspace view.
 */
export function resolveCurrentTraceScope(
  workspaceMode: WorkspaceMode,
  cardSide: CardSettings['activeSide']
): TraceBlockScope {
  if (workspaceMode === 'card') {
    return cardSide === 'front' ? 'card-front' : 'card-back';
  }
  return 'practice';
}

/**
 * Returns whether a block belongs to the active workspace view.
 */
export function isBlockInScope(
  blockScope: TraceBlockScope | undefined,
  activeScope: TraceBlockScope
): boolean {
  if (!blockScope || blockScope === 'all') return true;
  return blockScope === activeScope;
}

/**
 * Computes sensible role-based default font size anchored to the active grid/card metrics.
 */
export function getRoleRecommendedFontSize(
  role: TraceBlockRole,
  metrics: GridFitMetrics
): number {
  const base = metrics.recommendedFontSize;
  if (role === 'body') {
    return base;
  }
  if (role === 'title') {
    // On structured cell grids keep title slightly emphasized without overflowing wildly;
    // on free/card surfaces make title comfortably prominent
    const mult = metrics.hasGrid && metrics.kind === 'cell' ? 1.15 : 1.45;
    return clamp(Math.round(base * mult), 22, 148);
  }
  if (role === 'signature') {
    return clamp(Math.round(base * 0.68), 14, 68);
  }
  return base;
}
