import type {
  AppPreferences,
  BrushSettings,
  BrushType,
  CardSettings,
  CardShape,
  CardStampMotif,
  CardStyle,
  CoupletSettings,
  GridType,
  InkFinish,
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
    type: 'xiaoKai',
    label: '小楷毛筆',
    shortLabel: '小楷',
    description: '緊實狼毫細鋒、提按俐落，適合小字抄經與精細筆畫',
    defaultSize: 6,
    defaultPressure: 1.15,
    defaultHardness: 0.48,
    defaultOpacity: 0.97,
  },
  {
    type: 'zhongKai',
    label: '中楷毛筆',
    shortLabel: '中楷',
    description: '經典軟毫筆腹、筆毫分絲自然，兼顧溫潤與飛白',
    defaultSize: 13,
    defaultPressure: 1.25,
    defaultHardness: 0.28,
    defaultOpacity: 0.96,
  },
  {
    type: 'daKai',
    label: '大楷毛筆',
    shortLabel: '大楷',
    description: '豐厚羊毫大筆腹、散毫飛白張力強，揮毫春聯榜書首選',
    defaultSize: 26,
    defaultPressure: 1.35,
    defaultHardness: 0.18,
    defaultOpacity: 0.96,
  },
  {
    type: 'jianhao',
    label: '兼毫毛筆',
    shortLabel: '兼毫',
    description: '剛柔並濟、回鋒彈性佳，適合楷書與行書臨摹',
    defaultSize: 10,
    defaultPressure: 1.12,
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
  /** Optional pigment finish for metallic lacquer or glitter sparkle inks */
  finish?: InkFinish;
  /** Preview swatch gradient for metallic/glitter pills */
  swatchGradient?: string;
}

/** Metallic & Glitter pigments (金漆、銀漆、金蔥、銀蔥等) */
export const METALLIC_INK_COLORS: InkColorPreset[] = [
  {
    name: '泥金金屬漆',
    hex: '#d4a238',
    tone: 'light',
    finish: 'metallic',
    swatchGradient: 'linear-gradient(135deg, #8b6214 0%, #f7dc79 45%, #c59128 100%)',
  },
  {
    name: '流光金蔥',
    hex: '#e0b23d',
    tone: 'light',
    finish: 'glitter',
    swatchGradient:
      'radial-gradient(circle at 30% 30%, #fffbe6 0%, #f5d061 32%, #b07c18 100%)',
  },
  {
    name: '月銀金屬漆',
    hex: '#cfd6e0',
    tone: 'light',
    finish: 'metallic',
    swatchGradient: 'linear-gradient(135deg, #6e7887 0%, #ffffff 48%, #9aa4b2 100%)',
  },
  {
    name: '星塵銀蔥',
    hex: '#d8dfe8',
    tone: 'light',
    finish: 'glitter',
    swatchGradient:
      'radial-gradient(circle at 30% 30%, #ffffff 0%, #dce3ec 36%, #7d8796 100%)',
  },
  {
    name: '古銅金屬漆',
    hex: '#c47d47',
    tone: 'light',
    finish: 'metallic',
    swatchGradient: 'linear-gradient(135deg, #6e3b18 0%, #f2bd91 48%, #9e5c2b 100%)',
  },
  {
    name: '玫瑰金蔥',
    hex: '#e29992',
    tone: 'light',
    finish: 'glitter',
    swatchGradient:
      'radial-gradient(circle at 32% 28%, #fff1f0 0%, #f0b1aa 40%, #99534d 100%)',
  },
  {
    name: '玄金閃墨',
    hex: '#1c1917',
    tone: 'dark',
    finish: 'glitter',
    swatchGradient:
      'radial-gradient(circle at 30% 30%, #f5d061 0%, #3b3124 34%, #09090b 100%)',
  },
];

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
  ...METALLIC_INK_COLORS,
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
  /** Spring couplet red paper family */
  isCoupletPaper?: boolean;
  /** Supports adjustable gold-flake particle size */
  hasGoldFlakes?: boolean;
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
    hasGoldFlakes: true,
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
    id: 'coupletRed',
    label: '一般紅春聯',
    baseColor: '#b8201e',
    defaultGridColor: '#f3cf7a',
    isDark: false,
    isCoupletPaper: true,
  },
  {
    id: 'coupletGoldRed',
    label: '萬年紅灑金',
    baseColor: '#a61b19',
    defaultGridColor: '#f3cf7a',
    isDark: false,
    isCoupletPaper: true,
    hasGoldFlakes: true,
  },
  {
    id: 'coupletCloudRed',
    label: '雲龍紅宣',
    baseColor: '#9c1b1d',
    defaultGridColor: '#f3cf7a',
    isDark: false,
    isCoupletPaper: true,
  },
  {
    id: 'coupletWineRed',
    label: '宮廷朱紅金',
    baseColor: '#7d151a',
    defaultGridColor: '#e6be68',
    isDark: true,
    isCoupletPaper: true,
    hasGoldFlakes: true,
  },
  {
    id: 'darkSlate',
    label: '玄黑描金',
    baseColor: '#1b1d21',
    defaultGridColor: '#a6894b',
    isDark: true,
    hasGoldFlakes: true,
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

export function paperHasGoldFlakes(material: PaperMaterial): boolean {
  return Boolean(PAPER_MATERIALS.find((m) => m.id === material)?.hasGoldFlakes);
}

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
  type: 'zhongKai',
  color: '#1c1917',
  finish: 'standard',
  size: 13,
  pressureStrength: 1.25,
  opacity: 0.96,
  hardness: 0.28,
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
  goldFlakeScale: 1.0,
  pageMarginTop: 0,
  pageMarginBottom: 0,
  pageMarginLeft: 0,
  pageMarginRight: 0,
  autoWrapInMargins: true,
};

export const DEFAULT_COUPLET: CoupletSettings = {
  layout: 'diamond',
  activePiece: 'right',
  diamondRotated: true,
  verticalCharCount: 7,
  horizontalCharCount: 4,
  stripCharCount: 4,
  horizontalOrder: 'rtl',
  showBorder: true,
  showGuide: false,
  showTrace: true,
  diamondText: '福',
  stripText: '恭賀新喜',
  rightText: '天增歲月人增壽',
  leftText: '春滿乾坤福滿門',
  topText: '迎春接福',
};

export const COUPLET_DIAMOND_PRESETS = ['福', '春', '滿', '吉', '旺', '壽', '祿', '喜'];

export const COUPLET_STRIP_PRESETS = [
  '恭賀新喜',
  '招財進寶',
  '大家恭喜',
  '萬事如意',
  '出入平安',
  '五福臨門',
  '開工大吉',
  '身體健康',
  '步步高升',
  '年年有餘',
];

export interface CoupletSetPreset {
  name: string;
  right: string;
  left: string;
  top: string;
}

export const COUPLET_SET_PRESETS: CoupletSetPreset[] = [
  {
    name: '迎春經典',
    right: '天增歲月人增壽',
    left: '春滿乾坤福滿門',
    top: '迎春接福',
  },
  {
    name: '爆竹辭歲',
    right: '爆竹一聲除舊歲',
    left: '桃符萬戶更新春',
    top: '萬象更新',
  },
  {
    name: '平安吉祥',
    right: '一帆風順年年好',
    left: '萬事如意步步高',
    top: '吉星高照',
  },
  {
    name: '五言雅聯',
    right: '春風迎新歲',
    left: '瑞雪兆豐年',
    top: '喜氣盈門',
  },
  {
    name: '四言簡聯',
    right: '出入平安',
    left: '吉祥如意',
    top: '恭賀新禧',
  },
];

export const DEFAULT_TRACE: TraceSettings = {
  mode: 'overlay',
  title: '靜夜思',
  text: '床前明月光，\n疑是地上霜。\n舉頭望明月，\n低頭思故鄉。',
  conversion: 'original',
  opacity: 0.26,
  color: '#78716c',
  fontStack: ['lxgw-wenkai', 'iansui', 'klee-one', 'noto-serif-tc'],
  fontScale: 0.8,
  showUnderGrid: true,
  autoFitGrid: true,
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
  uiMarginTop: 0,
  uiMarginBottom: 0,
  uiMarginLeft: 0,
  uiMarginRight: 0,
};

/* ==================== Card & Postcard Presets ==================== */

export interface CardShapeMeta {
  id: CardShape;
  label: string;
  shortLabel: string;
  /** Width / Height aspect ratio */
  aspect: number;
}

export const CARD_SHAPES: CardShapeMeta[] = [
  { id: 'landscape', label: '橫式明信片', shortLabel: '橫式', aspect: 1.48 },
  { id: 'portrait', label: '直式卡片', shortLabel: '直式', aspect: 0.69 },
  { id: 'square', label: '方形小卡', shortLabel: '方形', aspect: 1.0 },
  { id: 'rounded', label: '圓角暖卡', shortLabel: '圓角', aspect: 1.42 },
  { id: 'arch', label: '拱門卡片', shortLabel: '拱門', aspect: 0.72 },
  { id: 'ticket', label: '郵票齒孔', shortLabel: '齒孔', aspect: 1.46 },
  { id: 'scallop', label: '花邊蕾絲', shortLabel: '花邊', aspect: 1.38 },
  { id: 'heart', label: '愛心造型', shortLabel: '愛心', aspect: 1.08 },
  { id: 'circle', label: '圓形團卡', shortLabel: '圓形', aspect: 1.0 },
  { id: 'bookmark', label: '書籤長卡', shortLabel: '書籤', aspect: 0.36 },
  { id: 'hexagon', label: '六角形卡', shortLabel: '六角', aspect: 1.14 },
];

export interface CardStyleMeta {
  id: CardStyle;
  label: string;
  shortLabel: string;
  category: 'basic' | 'festive' | 'washi' | 'motif';
  description: string;
  suggestedFront?: string;
  suggestedBack?: string;
}

export const CARD_STYLES: CardStyleMeta[] = [
  {
    id: 'classic',
    label: '簡約素雅',
    shortLabel: '素雅',
    category: 'basic',
    description: '純粹留白紙質，自由揮毫與明信片皆宜',
  },
  {
    id: 'christmas',
    label: '聖誕賀卡',
    shortLabel: '聖誕',
    category: 'festive',
    description: '手繪松樹、冬青果實與雪花金星點綴',
    suggestedFront: '聖誕快樂',
    suggestedBack: '願冬日暖陽與星光，\n陪伴你度過溫馨佳節。',
  },
  {
    id: 'birthdayCake',
    label: '生日蛋糕卡',
    shortLabel: '生日蛋糕',
    category: 'festive',
    description: '溫馨雙層燭光蛋糕、彩旗與細緻彩屑',
    suggestedFront: '生日快樂',
    suggestedBack: '祝你生日快樂，\n所願皆成，喜樂常伴。',
  },
  {
    id: 'washiPastel',
    label: '粉彩紙膠帶',
    shortLabel: '粉彩膠帶',
    category: 'washi',
    description: '半透明手撕粉彩條紋與格紋紙膠帶拼貼',
    suggestedFront: '日常小確幸',
    suggestedBack: '把今天的好心情，\n輕輕貼進這張卡片裡。',
  },
  {
    id: 'washiBotanical',
    label: '花草紙膠帶',
    shortLabel: '花草膠帶',
    category: 'washi',
    description: '溫潤小花枝葉紙膠帶邊框與手撕牛皮貼',
    suggestedFront: '花開安好',
    suggestedBack: '願四季溫柔相待，\n微風與花香常伴左右。',
  },
  {
    id: 'washiStarryGold',
    label: '星夜金箔膠帶',
    shortLabel: '星夜膠帶',
    category: 'washi',
    description: '靛藍暮紫燙金星月紙膠帶拼貼背景',
    suggestedFront: '星河長明',
    suggestedBack: '願你眼裡有光，\n所行皆坦途，歲月生香。',
  },
  {
    id: 'botanicalWreath',
    label: '植萃花葉框',
    shortLabel: '植萃花葉',
    category: 'motif',
    description: '淡雅尤加利葉與小花枝枒留白構圖',
    suggestedFront: '靜好歲月',
    suggestedBack: '願日子清甜從容，\n萬事順遂平安。',
  },
  {
    id: 'starryNight',
    label: '星月夜語',
    shortLabel: '星月夜',
    category: 'motif',
    description: '彎月清輝、細線星宿與微雲詩意留白',
    suggestedFront: '晚安好夢',
    suggestedBack: '願今夜星月溫柔，\n帶走所有疲憊與煩憂。',
  },
  {
    id: 'sakuraDrift',
    label: '櫻花紛飛',
    shortLabel: '櫻花',
    category: 'motif',
    description: '淡粉水彩暈染、花枝與飄落櫻瓣',
    suggestedFront: '春暖花開',
    suggestedBack: '願如春日繁花，\n不負時光，美好如期而至。',
  },
  {
    id: 'galleryMatte',
    label: '美術館畫框',
    shortLabel: '畫框留白',
    category: 'motif',
    description: '優雅卡紙留白裱框與精緻菱角細線',
    suggestedFront: '見字如晤',
    suggestedBack: '一筆一劃皆是心意，\n願一切安好順心。',
  },
];

export const CARD_STAMP_OPTIONS: { id: CardStampMotif; label: string }[] = [
  { id: 'blossom', label: '櫻花郵票' },
  { id: 'mountain', label: '山水郵票' },
  { id: 'heart', label: '愛心郵票' },
  { id: 'sun', label: '朝日郵票' },
  { id: 'seal', label: '古典紅印' },
  { id: 'none', label: '空白郵框' },
];

export interface CardGreetingPreset {
  name: string;
  front: string;
  back: string;
}

export const CARD_GREETING_PRESETS: CardGreetingPreset[] = [
  {
    name: '見字如晤',
    front: '見字如晤',
    back: '願你一切安好，\n歲月溫柔，平安順心。',
  },
  {
    name: '聖誕快樂',
    front: '聖誕快樂',
    back: '願冬日暖陽與星光，\n陪伴你度過溫馨佳節。',
  },
  {
    name: '生日快樂',
    front: '生日快樂',
    back: '祝你生日快樂，\n所願皆成，喜樂常伴。',
  },
  {
    name: '感謝有你',
    front: '感謝有你',
    back: '謝謝一直以來的照顧，\n有你相伴格外溫暖。',
  },
  {
    name: '旅途問候',
    front: '旅途安好',
    back: '把此刻的風景寄給你，\n盼早日相聚敘舊。',
  },
  {
    name: '佳節祝福',
    front: '歲歲平安',
    back: '佳節愉快，\n願萬事勝意，闔家安康。',
  },
  {
    name: '心意告白',
    front: '滿心歡喜',
    back: '世界很大，\n能遇見你真好。',
  },
];

export const DEFAULT_CARD: CardSettings = {
  kind: 'postcard',
  shape: 'landscape',
  style: 'classic',
  styleOnBack: true,
  activeSide: 'front',
  borderStyle: 'minimal',
  backLayout: 'postcard',
  backPaper: 'same',
  stampMotif: 'blossom',
  showPostmark: true,
  postmarkText: '墨跡郵局',
  showGuide: false,
  showTrace: true,
  frontText: '見字如晤',
  backText: '願你一切安好，\n平安順心。',
};
