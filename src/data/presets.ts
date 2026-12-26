import type {
  AppPreferences,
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
    defaultSize: 10,
    defaultPressure: 1.25,
    defaultHardness: 0.22,
    defaultOpacity: 0.96,
  },
  {
    type: 'jianhao',
    label: '兼毫毛筆',
    shortLabel: '兼毫',
    description: '剛柔並濟、回鋒彈性佳，適合楷書與行書臨摹',
    defaultSize: 8,
    defaultPressure: 1.1,
    defaultHardness: 0.42,
    defaultOpacity: 0.97,
  },
  {
    type: 'fountain',
    label: '平尖鋼筆',
    shortLabel: '鋼筆',
    description: '斜角筆尖粗細對比、支援筆傾角感應與墨色濃淡',
    defaultSize: 3.5,
    defaultPressure: 0.85,
    defaultHardness: 0.72,
    defaultOpacity: 0.94,
  },
  {
    type: 'flatPen',
    label: '美術平頭筆',
    shortLabel: '平頭筆',
    description: '寬扁斜尖、強烈粗細反差，適合藝術字與英文花體',
    defaultSize: 7,
    defaultPressure: 0.6,
    defaultHardness: 0.82,
    defaultOpacity: 0.96,
  },
  {
    type: 'brushPen',
    label: '秀麗軟筆',
    shortLabel: '秀麗筆',
    description: '彈性軟頭、收鋒俐落，適合硬筆書法與手寫字',
    defaultSize: 5.5,
    defaultPressure: 1.1,
    defaultHardness: 0.36,
    defaultOpacity: 0.98,
  },
  {
    type: 'gelPen',
    label: '硬筆簽字筆',
    shortLabel: '簽字筆',
    description: '線條均勻流暢、輕微壓感，日常練字首選',
    defaultSize: 2.5,
    defaultPressure: 0.4,
    defaultHardness: 0.9,
    defaultOpacity: 1.0,
  },
  {
    type: 'ballpoint',
    label: '油性原子筆',
    shortLabel: '原子筆',
    description: '極細流暢筆觸、帶些微油墨濃淡，適合筆記速寫',
    defaultSize: 2.0,
    defaultPressure: 0.55,
    defaultHardness: 0.88,
    defaultOpacity: 0.9,
  },
  {
    type: 'pencil',
    label: '2B 素描鉛筆',
    shortLabel: '鉛筆',
    description: '真實石墨顆粒感，傾斜手寫筆可側鋒排線陰影',
    defaultSize: 3.5,
    defaultPressure: 0.85,
    defaultHardness: 0.65,
    defaultOpacity: 0.82,
  },
  {
    type: 'chalk',
    label: '粉筆 / 炭條',
    shortLabel: '粉筆',
    description: '粗獷粉質顆粒紋理，特別適合黑板與暗色紙書寫',
    defaultSize: 8,
    defaultPressure: 0.9,
    defaultHardness: 0.5,
    defaultOpacity: 0.88,
  },
  {
    type: 'marker',
    label: '斜頭麥克筆',
    shortLabel: '麥克筆',
    description: '半透明俐落方頭筆觸，適合重點標註與現代字體',
    defaultSize: 10,
    defaultPressure: 0.3,
    defaultHardness: 0.92,
    defaultOpacity: 0.68,
  },
  {
    type: 'watercolor',
    label: '水彩暈染筆',
    shortLabel: '水彩筆',
    description: '半透明疊色、柔和水漬邊緣，適合彩墨創作',
    defaultSize: 14,
    defaultPressure: 1.1,
    defaultHardness: 0.12,
    defaultOpacity: 0.42,
  },
  {
    type: 'eraser',
    label: '橡皮擦',
    shortLabel: '橡皮擦',
    description: '預設為筆畫刪除，亦可切換圈選刪除或局部擦除',
    defaultSize: 20,
    defaultPressure: 0.4,
    defaultHardness: 0.8,
    defaultOpacity: 1.0,
  },
];

export interface InkColorPreset {
  name: string;
  hex: string;
  /** 'dark' inks are high-contrast on light paper; 'light' inks are high-contrast on dark paper */
  tone: 'dark' | 'light';
}

/** Dark inks designed for light paper (with multiple rich black / ink shades) */
export const DARK_INK_COLORS: InkColorPreset[] = [
  { name: '純粹極黑', hex: '#09090b', tone: 'dark' },
  { name: '松煙濃墨', hex: '#1c1917', tone: 'dark' },
  { name: '焦墨炭黑', hex: '#27272a', tone: 'dark' },
  { name: '玄鐵冷黑', hex: '#111827', tone: 'dark' },
  { name: '古茶暖黑', hex: '#292524', tone: 'dark' },
  { name: '青灰淡墨', hex: '#44403c', tone: 'dark' },
  { name: '藍黑墨水', hex: '#0f172a', tone: 'dark' },
  { name: '靛青鋼筆', hex: '#1e3a5f', tone: 'dark' },
  { name: '朱砂印泥', hex: '#b91c1c', tone: 'dark' },
  { name: '松花墨綠', hex: '#1b4332', tone: 'dark' },
  { name: '赭石古銅', hex: '#7c2d12', tone: 'dark' },
];

/** Light inks designed for dark paper */
export const LIGHT_INK_COLORS: InkColorPreset[] = [
  { name: '純白粉筆', hex: '#ffffff', tone: 'light' },
  { name: '月白宣墨', hex: '#f5f5f4', tone: 'light' },
  { name: '銀灰冷墨', hex: '#d4d4d8', tone: 'light' },
  { name: '泥金御墨', hex: '#d4a940', tone: 'light' },
  { name: '暖金秋韻', hex: '#f5c76b', tone: 'light' },
  { name: '米杏象牙', hex: '#fef3c7', tone: 'light' },
  { name: '珊瑚朱紅', hex: '#f87171', tone: 'light' },
  { name: '天青淡藍', hex: '#7dd3fc', tone: 'light' },
  { name: '竹青淺綠', hex: '#86efac', tone: 'light' },
  { name: '藕荷淡紫', hex: '#d8b4fe', tone: 'light' },
];

export const INK_COLORS: InkColorPreset[] = [
  ...DARK_INK_COLORS,
  ...LIGHT_INK_COLORS,
];

export const TRACE_COLORS: InkColorPreset[] = [
  { name: '淡墨灰', hex: '#78716c', tone: 'dark' },
  { name: '描紅朱', hex: '#dc2626', tone: 'dark' },
  { name: '靛藍帖', hex: '#2563eb', tone: 'dark' },
  { name: '茶褐古', hex: '#92400e', tone: 'dark' },
  { name: '月白字', hex: '#e7e5e4', tone: 'light' },
  { name: '淡金字', hex: '#d4b46a', tone: 'light' },
];

export interface PaperMaterialMeta {
  id: PaperMaterial;
  label: string;
  baseColor: string;
  defaultGridColor: string;
  isDark: boolean;
}

export const PAPER_MATERIALS: PaperMaterialMeta[] = [
  {
    id: 'xuan',
    label: '溫潤宣紙',
    baseColor: '#f6f1e5',
    defaultGridColor: '#c2594a',
    isDark: false,
  },
  {
    id: 'antiqueXuan',
    label: '仿古茶宣',
    baseColor: '#ebe0c9',
    defaultGridColor: '#9f4636',
    isDark: false,
  },
  {
    id: 'cloudPaper',
    label: '雲龍宣紙',
    baseColor: '#f8f5ec',
    defaultGridColor: '#b55245',
    isDark: false,
  },
  {
    id: 'goldXuan',
    label: '灑金宣紙',
    baseColor: '#f5ecd7',
    defaultGridColor: '#b84a39',
    isDark: false,
  },
  {
    id: 'white',
    label: '素雅棉紙',
    baseColor: '#fcfbf9',
    defaultGridColor: '#94a3b8',
    isDark: false,
  },
  {
    id: 'ivory',
    label: '象牙羅紋',
    baseColor: '#fbf7ee',
    defaultGridColor: '#78909c',
    isDark: false,
  },
  {
    id: 'kraft',
    label: '復古牛皮',
    baseColor: '#e2cea9',
    defaultGridColor: '#8d5b3e',
    isDark: false,
  },
  {
    id: 'darkSlate',
    label: '玄黑描金',
    baseColor: '#1b1d21',
    defaultGridColor: '#a6894b',
    isDark: true,
  },
  {
    id: 'obsidian',
    label: '墨玉純黑',
    baseColor: '#0e0f12',
    defaultGridColor: '#64748b',
    isDark: true,
  },
  {
    id: 'midnightIndigo',
    label: '磁青宣紙',
    baseColor: '#131f33',
    defaultGridColor: '#60a5fa',
    isDark: true,
  },
  {
    id: 'chalkboard',
    label: '經典黑板',
    baseColor: '#1a2e25',
    defaultGridColor: '#86efac',
    isDark: true,
  },
];

export function isPaperDark(material: PaperMaterial, customBgColor?: string): boolean {
  if (material === 'custom') {
    return getHexLuminance(customBgColor || '#f6f1e5') < 0.42;
  }
  return Boolean(PAPER_MATERIALS.find((m) => m.id === material)?.isDark);
}

/** Returns relative luminance (0..1) of a #RRGGBB hex color */
export function getHexLuminance(hex: string): number {
  if (typeof hex !== 'string') return 0.5;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0.5;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0.5;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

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
  size: 10,
  pressureStrength: 1.25,
  opacity: 0.96,
  hardness: 0.22,
  palmRejection: false,
  eraserMode: 'stroke',
};

export const DEFAULT_PAPER: PaperSettings = {
  material: 'xuan',
  gridType: 'mizi',
  gridSize: 84,
  gridColor: '#c2594a',
  gridOpacity: 0.36,
  direction: 'vertical',
  horizontalOrder: 'ltr',
  verticalOrder: 'rtl',
  layoutMode: 'paged',
  scrollLineCells: 5,
  customBgColor: '#f6f1e5',
  hasCustomBgImage: false,
  customBgImageOpacity: 1,
};

export const DEFAULT_TRACE: TraceSettings = {
  mode: 'overlay',
  title: '靜夜思',
  text: '床前明月光，\n疑是地上霜。\n舉頭望明月，\n低頭思故鄉。',
  conversion: 'original',
  opacity: 0.26,
  color: '#78716c',
  fontStack: ['lxgw-wenkai', 'iansui', 'klee-one', 'noto-serif-tc'],
  fontScale: 0.76,
  showUnderGrid: true,
};

export const DEFAULT_PREFS: AppPreferences = {
  themeMode: 'system',
  paperFollowsTheme: true,
  autoContrastBrush: true,
  stylusButtonAction: 'strokeEraser',
  wheelBehavior: 'scroll',
  allowStylusWriteInPanMode: true,
  lastLightPaper: 'xuan',
  lastDarkPaper: 'darkSlate',
  lightPaperBrushColor: '#1c1917',
  darkPaperBrushColor: '#f5f5f4',
};
