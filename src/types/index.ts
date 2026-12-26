export type BrushType =
  | 'fude'
  | 'jianhao'
  | 'fountain'
  | 'flatPen'
  | 'brushPen'
  | 'gelPen'
  | 'ballpoint'
  | 'pencil'
  | 'chalk'
  | 'marker'
  | 'watercolor'
  | 'eraser';

export type EraserMode = 'stroke' | 'lasso' | 'pixel';

export type StylusButtonAction =
  | 'strokeEraser'
  | 'lassoEraser'
  | 'pixelEraser'
  | 'undo'
  | 'pan'
  | 'none';

export type ThemeMode = 'system' | 'light' | 'dark';

export type WheelBehavior = 'scroll' | 'page' | 'zoom';

export interface BrushSettings {
  type: BrushType;
  color: string;
  size: number;
  /** 0 = flat/no pressure, 1 = standard, 2 = ultra-sensitive */
  pressureStrength: number;
  /** 0.1 - 1.0 */
  opacity: number;
  /** 0 = very soft/expressive, 1 = very hard/stiff */
  hardness: number;
  /** When true, ignore touch input when a stylus is used (palm rejection) */
  palmRejection: boolean;
  /** Eraser mode when eraser is active (default: 'stroke') */
  eraserMode: EraserMode;
}

export type PaperMaterial =
  | 'xuan'
  | 'antiqueXuan'
  | 'cloudPaper'
  | 'goldXuan'
  | 'white'
  | 'ivory'
  | 'kraft'
  | 'darkSlate'
  | 'obsidian'
  | 'midnightIndigo'
  | 'chalkboard'
  | 'custom';

export type GridType =
  | 'none'
  | 'mizi'
  | 'tianzi'
  | 'jiugong'
  | 'huigong'
  | 'manuscript'
  | 'lined'
  | 'slanted'
  | 'square';

export type WritingDirection = 'horizontal' | 'vertical';
export type HorizontalOrder = 'ltr' | 'rtl';
export type VerticalOrder = 'rtl' | 'ltr';
export type LayoutMode = 'paged' | 'scroll';

export interface PaperSettings {
  material: PaperMaterial;
  gridType: GridType;
  /** Cell size or line height in CSS px */
  gridSize: number;
  gridColor: string;
  gridOpacity: number;
  direction: WritingDirection;
  /** Horizontal progression: 'ltr' (default, left-to-right) or 'rtl' (classical right-to-left) */
  horizontalOrder?: HorizontalOrder;
  /** Vertical column progression: 'rtl' (traditional right-to-left) or 'ltr' (left-to-right) */
  verticalOrder?: VerticalOrder;
  /** 'paged' (classic pages) or 'scroll' (continuous infinite scroll) */
  layoutMode?: LayoutMode;
  /** Number of characters per row/column in continuous scroll mode (default: 5) */
  scrollLineCells?: number;
  /** Custom background color when material === 'custom' */
  customBgColor?: string;
  /** Whether a custom background image is stored in IndexedDB */
  hasCustomBgImage?: boolean;
  /** Opacity of custom background image (0.1 - 1.0) */
  customBgImageOpacity?: number;
}

export type TraceMode = 'overlay' | 'split' | 'free';
export type ScriptConversion = 'original' | 'tw' | 'cn';

export interface TraceSettings {
  mode: TraceMode;
  text: string;
  title: string;
  conversion: ScriptConversion;
  opacity: number;
  color: string;
  /** Ordered list of font IDs for multi-font CSS fallback priority */
  fontStack: string[];
  /** Scale multiplier relative to grid cell size (0.5 - 0.95) */
  fontScale: number;
  /** Render trace characters underneath the grid lines */
  showUnderGrid: boolean;
}

export interface CustomFontRecord {
  id: string;
  name: string;
  cssFamily: string;
  source: 'file' | 'system';
  /** Stored only in IndexedDB for uploaded font files */
  data?: ArrayBuffer;
  createdAt: number;
}

export interface AppPreferences {
  themeMode: ThemeMode;
  paperFollowsTheme: boolean;
  autoContrastBrush: boolean;
  stylusButtonAction: StylusButtonAction;
  wheelBehavior: WheelBehavior;
  /** When true, stylus (pointerType === 'pen') can still write even in pan/move mode */
  allowStylusWriteInPanMode: boolean;
  lastLightPaper: PaperMaterial;
  lastDarkPaper: PaperMaterial;
  lightPaperBrushColor: string;
  darkPaperBrushColor: string;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  time: number;
  pointerType: string;
}

export interface StrokeRecord {
  id: string;
  points: StrokePoint[];
  brush: BrushSettings;
}

export interface ArtworkItem {
  id: string;
  title: string;
  createdAt: number;
  dataUrl: string;
  thumbnailUrl: string;
  meta: {
    brushName: string;
    paperName: string;
    gridName: string;
    textSnippet: string;
    strokeCount: number;
  };
}

export interface ExportOptions {
  includeGrid: boolean;
  includeTrace: boolean;
  includeSeal: boolean;
  sealText: string;
}
