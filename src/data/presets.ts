import type {
  BrushSettings,
  BrushType,
  GridType,
  PaperMaterial,
  PaperSettings,
  TraceSettings,
} from '../types';

export interface BrushPresetMeta {
  type: BrushType;
  label: string;
  shortLabel: string;
  description: string;
  defaultSize: number;
  defaultPressure: number;
  defaultHardness: number;
  defaultOpacity: number;
}

export const BRUSH_PRESETS: BrushPresetMeta[] = [
  {
    type: 'fude',
    label: '軟毫毛筆',
    shortLabel: '毛筆',
    description: '高壓感、提按變化大、高速飛白與慢速暈墨',
    defaultSize: 22,
    defaultPressure: 1.45,
    defaultHardness: 0.15,
    defaultOpacity: 0.96,
  },
  {
    type: 'fountain',
    label: '平尖鋼筆',
    shortLabel: '鋼筆',
    description: '斜角筆尖粗細對比、支援筆傾角感應與墨色濃淡',
    defaultSize: 6.5,
    defaultPressure: 0.9,
    defaultHardness: 0.72,
    defaultOpacity: 0.94,
  },
  {
    type: 'brushPen',
    label: '秀麗軟筆',
    shortLabel: '秀麗筆',
    description: '彈性軟頭、收鋒俐落，適合硬筆書法與手寫字',
    defaultSize: 10,
    defaultPressure: 1.2,
    defaultHardness: 0.35,
    defaultOpacity: 0.98,
  },
  {
    type: 'gelPen',
    label: '硬筆簽字筆',
    shortLabel: '簽字筆',
    description: '線條均勻流暢、輕微壓感，日常練字首選',
    defaultSize: 3.8,
    defaultPressure: 0.45,
    defaultHardness: 0.9,
    defaultOpacity: 1.0,
  },
  {
    type: 'pencil',
    label: '2B 素描鉛筆',
    shortLabel: '鉛筆',
    description: '真實石墨顆粒感，傾斜手寫筆可側鋒排線陰影',
    defaultSize: 5.5,
    defaultPressure: 0.85,
    defaultHardness: 0.65,
    defaultOpacity: 0.82,
  },
  {
    type: 'watercolor',
    label: '水彩暈染筆',
    shortLabel: '水彩筆',
    description: '半透明疊色、柔和水漬邊緣，適合彩墨創作',
    defaultSize: 26,
    defaultPressure: 1.15,
    defaultHardness: 0.1,
    defaultOpacity: 0.42,
  },
  {
    type: 'eraser',
    label: '橡皮擦',
    shortLabel: '橡皮擦',
    description: '僅擦除筆跡，不影響紙面、格線與臨摹字',
    defaultSize: 24,
    defaultPressure: 0.4,
    defaultHardness: 0.8,
    defaultOpacity: 1.0,
  },
];

export interface InkColorPreset {
  name: string;
  hex: string;
}

export const INK_COLORS: InkColorPreset[] = [
  { name: '松煙濃墨', hex: '#1c1917' },
  { name: '青灰淡墨', hex: '#44403c' },
  { name: '朱砂印泥', hex: '#b91c1c' },
  { name: '靛青鋼筆', hex: '#1e3a5f' },
  { name: '松花墨綠', hex: '#1b4332' },
  { name: '赭石古銅', hex: '#7c2d12' },
  { name: '泥金御墨', hex: '#c89b3c' },
  { name: '月白粉筆', hex: '#f5f5f4' },
];

export const TRACE_COLORS: InkColorPreset[] = [
  { name: '淡墨灰', hex: '#78716c' },
  { name: '描紅朱', hex: '#dc2626' },
  { name: '靛藍帖', hex: '#2563eb' },
  { name: '茶褐古', hex: '#92400e' },
  { name: '月白字', hex: '#e7e5e4' },
];

export interface PaperMaterialMeta {
  id: PaperMaterial;
  label: string;
  baseColor: string;
  defaultGridColor: string;
  isDark?: boolean;
}

export const PAPER_MATERIALS: PaperMaterialMeta[] = [
  {
    id: 'xuan',
    label: '溫潤宣紙',
    baseColor: '#f6f1e5',
    defaultGridColor: '#c2594a',
  },
  {
    id: 'goldXuan',
    label: '灑金宣紙',
    baseColor: '#f5ecd7',
    defaultGridColor: '#b84a39',
  },
  {
    id: 'white',
    label: '素雅白紙',
    baseColor: '#ffffff',
    defaultGridColor: '#94a3b8',
  },
  {
    id: 'ivory',
    label: '象牙筆記紙',
    baseColor: '#fbf8f1',
    defaultGridColor: '#78909c',
  },
  {
    id: 'kraft',
    label: '復古牛皮紙',
    baseColor: '#e4d2b4',
    defaultGridColor: '#8d5b3e',
  },
  {
    id: 'darkSlate',
    label: '玄黑描金卡',
    baseColor: '#1b1d21',
    defaultGridColor: '#a6894b',
    isDark: true,
  },
];

export interface GridMeta {
  id: GridType;
  label: string;
  isCellGrid: boolean;
}

export const GRID_TYPES: GridMeta[] = [
  { id: 'mizi', label: '米字格', isCellGrid: true },
  { id: 'tianzi', label: '田字格 (四方)', isCellGrid: true },
  { id: 'jiugong', label: '九宮格', isCellGrid: true },
  { id: 'huigong', label: '回宮格', isCellGrid: true },
  { id: 'manuscript', label: '作文稿紙', isCellGrid: true },
  { id: 'lined', label: '筆記橫線', isCellGrid: false },
  { id: 'slanted', label: '斜線輔助', isCellGrid: false },
  { id: 'square', label: '方格紙', isCellGrid: false },
  { id: 'none', label: '無格白紙', isCellGrid: false },
];

export const DEFAULT_BRUSH: BrushSettings = {
  type: 'fude',
  color: '#1c1917',
  size: 22,
  pressureStrength: 1.45,
  opacity: 0.96,
  hardness: 0.15,
  palmRejection: false,
};

export const DEFAULT_PAPER: PaperSettings = {
  material: 'xuan',
  gridType: 'mizi',
  gridSize: 84,
  gridColor: '#c2594a',
  gridOpacity: 0.36,
  direction: 'vertical',
};

export const DEFAULT_TRACE: TraceSettings = {
  mode: 'overlay',
  title: '靜夜思',
  text: '床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。',
  conversion: 'original',
  opacity: 0.26,
  color: '#78716c',
  fontStack: ['lxgw-wenkai', 'iansui', 'klee-one', 'noto-serif-tc'],
  fontScale: 0.76,
  showUnderGrid: true,
};
