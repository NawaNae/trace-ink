import type {
  TraceBlock,
  TraceBlockRole,
  TraceBlockScope,
  WritingDirection,
} from '../types';
import {
  getRoleRecommendedFontSize,
  type GridFitMetrics,
} from '../utils/gridFit';

export interface TraceBlockRoleMeta {
  id: TraceBlockRole;
  label: string;
  shortLabel: string;
  defaultText: string;
  defaultFontId: string;
  badgeClass: string;
}

export const TRACE_BLOCK_ROLES: TraceBlockRoleMeta[] = [
  {
    id: 'title',
    label: '標題',
    shortLabel: '標題',
    defaultText: '靜夜思',
    defaultFontId: 'ma-shan-zheng',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  {
    id: 'body',
    label: '內文',
    shortLabel: '內文',
    defaultText: '床前明月光，\n疑是地上霜。',
    defaultFontId: 'lxgw-wenkai',
    badgeClass: 'bg-stone-200 text-stone-800 border-stone-300',
  },
  {
    id: 'signature',
    label: '署名',
    shortLabel: '署名',
    defaultText: '歲次丙午仲春\n墨客敬書',
    defaultFontId: 'zhi-mang-xing',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  {
    id: 'custom',
    label: '自訂',
    shortLabel: '自訂',
    defaultText: '清風徐來',
    defaultFontId: 'lxgw-wenkai',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
];

export function getTraceRoleMeta(role: TraceBlockRole): TraceBlockRoleMeta {
  return TRACE_BLOCK_ROLES.find((r) => r.id === role) ?? TRACE_BLOCK_ROLES[3];
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Creates a single new TraceBlock with smart defaults for its role, active grid/card,
 * and writing direction so users get an immediately usable preview.
 */
export function createDefaultTraceBlock(
  role: TraceBlockRole,
  options: {
    metrics: GridFitMetrics;
    scope: TraceBlockScope;
    preferredDirection: WritingDirection;
    existingCount?: number;
  }
): TraceBlock {
  const { metrics, scope, preferredDirection, existingCount = 0 } = options;
  const meta = getTraceRoleMeta(role);
  const isCard = scope === 'card-front' || scope === 'card-back';
  const isVerticalCol = metrics.kind === 'verticalColumn';
  const direction: WritingDirection = isCard
    ? isVerticalCol
      ? 'vertical'
      : 'horizontal'
    : preferredDirection;

  const fontSize = getRoleRecommendedFontSize(role, metrics);
  const area = metrics.writingAreaNorm ?? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
  const jitter = (existingCount % 4) * 0.035;

  let x = area.x + area.width * 0.5;
  let y = area.y + area.height * 0.5;
  let align: TraceBlock['align'] = 'center';

  if (role === 'title') {
    if (direction === 'vertical') {
      x = Math.min(0.88, area.x + area.width * 0.84 - jitter);
      y = area.y + area.height * 0.36;
    } else {
      x = area.x + area.width * 0.5;
      y = Math.min(0.82, area.y + area.height * 0.16 + jitter);
    }
  } else if (role === 'body') {
    x = area.x + area.width * 0.5;
    y = Math.min(0.82, area.y + area.height * 0.52 + jitter * 0.5);
    align = direction === 'horizontal' && metrics.kind === 'lined' ? 'left' : 'center';
  } else if (role === 'signature') {
    if (direction === 'vertical') {
      x = Math.max(0.12, area.x + area.width * 0.16 + jitter);
      y = area.y + area.height * 0.7;
    } else {
      x = Math.min(0.86, area.x + area.width * 0.78);
      y = Math.min(0.9, area.y + area.height * 0.84 - jitter);
      align = 'right';
    }
  } else {
    x = Math.min(0.85, Math.max(0.15, 0.5 + ((existingCount % 3) - 1) * 0.08));
    y = Math.min(0.85, Math.max(0.15, 0.5 + jitter));
  }

  const shouldAutoFit = role === 'body' && metrics.hasGrid;
  const lineHeight = shouldAutoFit
    ? metrics.recommendedLineHeight
    : role === 'title'
      ? 1.25
      : 1.45;
  const letterSpacing = shouldAutoFit
    ? metrics.recommendedLetterSpacing
    : role === 'title'
      ? 0.16
      : 0.1;

  const defaultText =
    isCard && role === 'title'
      ? '生日快樂'
      : isCard && role === 'body'
        ? '願你歲歲平安，\n所願皆成，喜樂常伴。'
        : isCard && role === 'signature'
          ? '摯友 敬賀'
          : meta.defaultText;

  return {
    id: createId(),
    role,
    label: existingCount > 0 ? `${meta.label} ${existingCount + 1}` : meta.label,
    text: defaultText,
    fontId: meta.defaultFontId,
    fontSize,
    x: Number(x.toFixed(3)),
    y: Number(y.toFixed(3)),
    direction,
    align,
    letterSpacing,
    lineHeight,
    visible: true,
    locked: false,
    autoFitToGrid: shouldAutoFit,
    scope,
  };
}

export interface TraceLayoutTemplate {
  id: string;
  name: string;
  description: string;
  /** Whether applying this full template should hide the classic single-text overlay to prevent clutter */
  replacesClassicTrace: boolean;
  build: (metrics: GridFitMetrics, scope: TraceBlockScope) => TraceBlock[];
}

export const TRACE_LAYOUT_TEMPLATES: TraceLayoutTemplate[] = [
  {
    id: 'vertical-full',
    name: '標題＋內文＋署名（直排）',
    description: '傳統直式書法完整構圖：右題、中正文、左落款',
    replacesClassicTrace: true,
    build: (metrics, scope) => {
      const area = metrics.writingAreaNorm ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 };
      const bodySize = getRoleRecommendedFontSize('body', metrics);
      const titleSize = getRoleRecommendedFontSize('title', metrics);
      const sigSize = getRoleRecommendedFontSize('signature', metrics);
      const bodyLineHeight = metrics.hasGrid ? metrics.recommendedLineHeight : 1.5;

      return [
        {
          id: createId(),
          role: 'title',
          label: '標題',
          text: '靜夜思',
          fontId: 'ma-shan-zheng',
          fontSize: titleSize,
          x: Number((area.x + area.width * 0.86).toFixed(3)),
          y: Number((area.y + area.height * 0.34).toFixed(3)),
          direction: 'vertical',
          align: 'center',
          letterSpacing: 0.2,
          lineHeight: 1.3,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
        {
          id: createId(),
          role: 'body',
          label: '內文',
          text: '床前明月光，\n疑是地上霜。\n舉頭望明月，\n低頭思故鄉。',
          fontId: 'lxgw-wenkai',
          fontSize: bodySize,
          x: Number((area.x + area.width * 0.52).toFixed(3)),
          y: Number((area.y + area.height * 0.5).toFixed(3)),
          direction: 'vertical',
          align: 'left',
          letterSpacing: metrics.hasGrid ? metrics.recommendedLetterSpacing : 0.14,
          lineHeight: bodyLineHeight,
          visible: true,
          autoFitToGrid: metrics.hasGrid,
          scope,
        },
        {
          id: createId(),
          role: 'signature',
          label: '署名',
          text: '歲次丙午仲春\n墨客書',
          fontId: 'zhi-mang-xing',
          fontSize: sigSize,
          x: Number((area.x + area.width * 0.16).toFixed(3)),
          y: Number((area.y + area.height * 0.68).toFixed(3)),
          direction: 'vertical',
          align: 'left',
          letterSpacing: 0.1,
          lineHeight: 1.4,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
      ];
    },
  },
  {
    id: 'horizontal-full',
    name: '標題＋內文＋署名（橫排）',
    description: '現代橫式排版：上方主標、中間正文、右下署名',
    replacesClassicTrace: true,
    build: (metrics, scope) => {
      const area = metrics.writingAreaNorm ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 };
      const bodySize = getRoleRecommendedFontSize('body', metrics);
      const titleSize = getRoleRecommendedFontSize('title', metrics);
      const sigSize = getRoleRecommendedFontSize('signature', metrics);
      const bodyLineHeight = metrics.hasGrid ? metrics.recommendedLineHeight : 1.55;

      return [
        {
          id: createId(),
          role: 'title',
          label: '標題',
          text: '清風徐來',
          fontId: 'cwtex-kai',
          fontSize: titleSize,
          x: Number((area.x + area.width * 0.5).toFixed(3)),
          y: Number((area.y + area.height * 0.18).toFixed(3)),
          direction: 'horizontal',
          align: 'center',
          letterSpacing: 0.22,
          lineHeight: 1.25,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
        {
          id: createId(),
          role: 'body',
          label: '內文',
          text: '靜心習字，筆走龍蛇，\n一撇一捺，皆見從容。',
          fontId: 'lxgw-wenkai',
          fontSize: bodySize,
          x: Number((area.x + area.width * 0.5).toFixed(3)),
          y: Number((area.y + area.height * 0.52).toFixed(3)),
          direction: 'horizontal',
          align: 'center',
          letterSpacing: metrics.hasGrid ? metrics.recommendedLetterSpacing : 0.1,
          lineHeight: bodyLineHeight,
          visible: true,
          autoFitToGrid: metrics.hasGrid,
          scope,
        },
        {
          id: createId(),
          role: 'signature',
          label: '署名',
          text: '—— 丙午春 謹書',
          fontId: 'zhi-mang-xing',
          fontSize: sigSize,
          x: Number((area.x + area.width * 0.76).toFixed(3)),
          y: Number((area.y + area.height * 0.82).toFixed(3)),
          direction: 'horizontal',
          align: 'right',
          letterSpacing: 0.08,
          lineHeight: 1.35,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
      ];
    },
  },
  {
    id: 'greeting-card',
    name: '賀卡祝福版型',
    description: '手寫賀卡 / 明信片專用：祝福主標＋貼心內文＋署名',
    replacesClassicTrace: true,
    build: (metrics, scope) => {
      const area = metrics.writingAreaNorm ?? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
      const bodySize = getRoleRecommendedFontSize('body', metrics);
      const titleSize = getRoleRecommendedFontSize('title', metrics);
      const sigSize = getRoleRecommendedFontSize('signature', metrics);
      const bodyLineHeight = metrics.hasGrid ? metrics.recommendedLineHeight : 1.5;

      return [
        {
          id: createId(),
          role: 'title',
          label: '祝福標題',
          text: '生日快樂',
          fontId: 'long-cang',
          fontSize: titleSize,
          x: Number((area.x + area.width * 0.5).toFixed(3)),
          y: Number((area.y + area.height * 0.2).toFixed(3)),
          direction: 'horizontal',
          align: 'center',
          letterSpacing: 0.2,
          lineHeight: 1.25,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
        {
          id: createId(),
          role: 'body',
          label: '祝福內文',
          text: '願你歲歲平安，\n所願皆成，喜樂常伴。',
          fontId: 'lxgw-wenkai',
          fontSize: bodySize,
          x: Number((area.x + area.width * 0.5).toFixed(3)),
          y: Number((area.y + area.height * 0.54).toFixed(3)),
          direction: 'horizontal',
          align: 'center',
          letterSpacing: metrics.hasGrid ? metrics.recommendedLetterSpacing : 0.08,
          lineHeight: bodyLineHeight,
          visible: true,
          autoFitToGrid: metrics.hasGrid,
          scope,
        },
        {
          id: createId(),
          role: 'signature',
          label: '祝福署名',
          text: '摯友 敬賀',
          fontId: 'zhi-mang-xing',
          fontSize: sigSize,
          x: Number((area.x + area.width * 0.78).toFixed(3)),
          y: Number((area.y + area.height * 0.84).toFixed(3)),
          direction: 'horizontal',
          align: 'right',
          letterSpacing: 0.1,
          lineHeight: 1.35,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
      ];
    },
  },
  {
    id: 'colophon-art',
    name: '傳統落款版型',
    description: '大字主幅配左側小字年款與署名，適合題字創作',
    replacesClassicTrace: true,
    build: (metrics, scope) => {
      const area = metrics.writingAreaNorm ?? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
      const titleSize = Math.min(
        156,
        Math.round(getRoleRecommendedFontSize('title', metrics) * 1.25)
      );
      const sigSize = getRoleRecommendedFontSize('signature', metrics);

      return [
        {
          id: createId(),
          role: 'title',
          label: '主幅大字',
          text: '寧靜致遠',
          fontId: 'ma-shan-zheng',
          fontSize: titleSize,
          x: Number((area.x + area.width * 0.56).toFixed(3)),
          y: Number((area.y + area.height * 0.48).toFixed(3)),
          direction: 'vertical',
          align: 'center',
          letterSpacing: 0.18,
          lineHeight: 1.25,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
        {
          id: createId(),
          role: 'signature',
          label: '落款署名',
          text: '丙午年春月\n書於晴窗',
          fontId: 'zhi-mang-xing',
          fontSize: sigSize,
          x: Number((area.x + area.width * 0.2).toFixed(3)),
          y: Number((area.y + area.height * 0.68).toFixed(3)),
          direction: 'vertical',
          align: 'left',
          letterSpacing: 0.1,
          lineHeight: 1.45,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
      ];
    },
  },
  {
    id: 'title-and-signature-overlay',
    name: '搭配原字帖：標題＋署名',
    description: '保留原本格字臨摹，僅在邊緣加上標題與署名預覽',
    replacesClassicTrace: false,
    build: (metrics, scope) => {
      const area = metrics.writingAreaNorm ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 };
      const titleSize = getRoleRecommendedFontSize('title', metrics);
      const sigSize = getRoleRecommendedFontSize('signature', metrics);

      return [
        {
          id: createId(),
          role: 'title',
          label: '標題',
          text: '臨帖習作',
          fontId: 'cwtex-kai',
          fontSize: titleSize,
          x: Number((area.x + area.width * 0.5).toFixed(3)),
          y: Number((area.y + area.height * 0.08).toFixed(3)),
          direction: 'horizontal',
          align: 'center',
          letterSpacing: 0.2,
          lineHeight: 1.2,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
        {
          id: createId(),
          role: 'signature',
          label: '署名',
          text: '丙午仲春 臨',
          fontId: 'zhi-mang-xing',
          fontSize: sigSize,
          x: Number((area.x + area.width * 0.16).toFixed(3)),
          y: Number((area.y + area.height * 0.86).toFixed(3)),
          direction: 'horizontal',
          align: 'left',
          letterSpacing: 0.08,
          lineHeight: 1.3,
          visible: true,
          autoFitToGrid: false,
          scope,
        },
      ];
    },
  },
];
