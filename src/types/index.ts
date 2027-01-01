export type BrushType =
  | 'xiaoKai'
  | 'zhongKai'
  | 'daKai'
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

export type InkFinish = 'standard' | 'metallic' | 'glitter';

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
  /** Pigment finish: standard ink, metallic lacquer (金漆/銀漆), or glitter sparkle (金蔥/銀蔥) */
  finish?: InkFinish;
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
  | 'coupletRed'
  | 'coupletGoldRed'
  | 'coupletCloudRed'
  | 'coupletWineRed'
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
  /** Scale multiplier for gold dust/flakes on flecked papers (0.5 - 1.6, default 1.0) */
  goldFlakeScale?: number;
  /** Extra writable page margins in CSS px (useful on tablets to avoid awkward edges) */
  pageMarginTop?: number;
  pageMarginBottom?: number;
  pageMarginLeft?: number;
  pageMarginRight?: number;
  /** Auto-wrap trace text & grid rows/columns within page margins based on font/grid size (default: true) */
  autoWrapInMargins?: boolean;
}

export type WorkspaceMode = 'practice' | 'couplet' | 'card';
export type CoupletLayout = 'diamond' | 'strip' | 'set';
export type CoupletPiece = 'right' | 'left' | 'top';
export type CoupletSlot = 'diamond' | 'strip' | CoupletPiece;

export type CardKind = 'postcard' | 'greeting';
export type CardSide = 'front' | 'back';
export type CardShape =
  | 'landscape'
  | 'portrait'
  | 'square'
  | 'rounded'
  | 'arch'
  | 'ticket'
  | 'scallop'
  | 'heart'
  | 'circle'
  | 'bookmark'
  | 'hexagon';
export type CardBorderStyle = 'none' | 'minimal' | 'classic' | 'dashed';
export type CardStyle =
  | 'classic'
  | 'christmas'
  | 'birthdayCake'
  | 'washiPastel'
  | 'washiBotanical'
  | 'washiStarryGold'
  | 'botanicalWreath'
  | 'starryNight'
  | 'sakuraDrift'
  | 'galleryMatte';
export type CardBackLayout = 'postcard' | 'lined' | 'vertical' | 'blank';
export type CardStampMotif = 'none' | 'blossom' | 'mountain' | 'heart' | 'sun' | 'seal';
export type CardBackPaper = 'same' | 'ivory';
export type CardExportMode = 'both' | 'front' | 'back';

export interface CardSettings {
  kind: CardKind;
  shape: CardShape;
  /** Artistic card theme / decorative background style (default: 'classic') */
  style?: CardStyle;
  /** Whether the selected artistic style also adds coordinated accents to the back side (default: true) */
  styleOnBack?: boolean;
  activeSide: CardSide;
  borderStyle: CardBorderStyle;
  backLayout: CardBackLayout;
  backPaper: CardBackPaper;
  stampMotif: CardStampMotif;
  showPostmark: boolean;
  postmarkText: string;
  showGuide: boolean;
  showTrace: boolean;
  frontText: string;
  backText: string;
}

export interface CardSheetRect {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface CoupletSettings {
  layout: CoupletLayout;
  activePiece: CoupletPiece;
  /** 45-degree diamond orientation for 1-character 斗方 (default true) */
  diamondRotated: boolean;
  /** Number of characters per vertical strip (上聯/下聯), typically 4, 5, or 7 */
  verticalCharCount: number;
  /** Number of characters on horizontal banner (橫批), typically 4 or 5 */
  horizontalCharCount: number;
  /** Number of characters on standalone vertical strip (四字春條), default 4 */
  stripCharCount: number;
  /** Horizontal reading order for 橫批 ('rtl' traditional or 'ltr') */
  horizontalOrder: HorizontalOrder;
  /** Show subtle decorative gold inner frame border */
  showBorder: boolean;
  /** Show faint alignment guide lines (default false = 無格子) */
  showGuide: boolean;
  /** Show faint reference trace characters */
  showTrace: boolean;
  /** Text for 1-char diamond 斗方 */
  diamondText: string;
  /** Text for standalone 4-char vertical strip (春條, e.g. 恭賀新喜) */
  stripText: string;
  /** Text for 上聯 (right vertical strip) */
  rightText: string;
  /** Text for 下聯 (left vertical strip) */
  leftText: string;
  /** Text for 橫批 (top horizontal banner) */
  topText: string;
}

export interface CoupletSheetRect {
  x: number;
  y: number;
  width: number;
  height: number;
  /** For rotated diamond, the side length of the square before 45° rotation */
  side?: number;
  centerX: number;
  centerY: number;
  rotated: boolean;
}

export type TraceMode = 'overlay' | 'split' | 'free';
export type ScriptConversion = 'original' | 'tw' | 'cn';

export type TraceBlockRole = 'title' | 'body' | 'signature' | 'custom';
export type TraceBlockAlign = 'left' | 'center' | 'right';
export type TraceBlockScope = 'all' | 'practice' | 'card-front' | 'card-back';

export interface TraceBlock {
  id: string;
  role: TraceBlockRole;
  /** Display label in UI (e.g. 標題 / 內文 / 署名 / 自訂) */
  label: string;
  /** Multiline tracing text */
  text: string;
  /** Per-block font ID from OPEN_SOURCE_FONTS or CustomFontRecord (empty = inherit trace.fontStack) */
  fontId: string;
  /** Per-block font size in CSS px */
  fontSize: number;
  /** Normalized horizontal center position (0..1) inside the active sheet/card frame */
  x: number;
  /** Normalized vertical center position (0..1) inside the active sheet/card frame */
  y: number;
  /** Writing direction of this block */
  direction: WritingDirection;
  /** Text alignment within the block */
  align: TraceBlockAlign;
  /** Letter spacing in em */
  letterSpacing: number;
  /** Line height multiplier */
  lineHeight: number;
  /** Optional per-block opacity override (0.05..1); when undefined inherits trace.opacity */
  opacity?: number;
  /** Optional per-block color override; when undefined inherits trace.color */
  color?: string;
  /** Whether this block is visible on canvas */
  visible: boolean;
  /** Prevent dragging in layout mode */
  locked?: boolean;
  /** When true, automatically re-fits fontSize/lineHeight when grid or ruled card changes */
  autoFitToGrid?: boolean;
  /** Workspace scope so practice blocks and card front/back blocks stay organized */
  scope?: TraceBlockScope;
}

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
  /** Auto-fit default font size inside paper grid cells & ruled card lines (defaults to true) */
  autoFitGrid?: boolean;
  /** Free-position multi-block tracing items (標題 / 內文 / 署名 / 自訂) */
  blocks?: TraceBlock[];
  /** Master visibility toggle for multi-block tracing overlay (defaults to true) */
  showBlocks?: boolean;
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
  /** Extra safe edge margins (CSS px) for UI bars/buttons to avoid tablet OS gesture misfires */
  uiMarginTop?: number;
  uiMarginBottom?: number;
  uiMarginLeft?: number;
  uiMarginRight?: number;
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
  /** Optional W3C PointerEvents Level 3 spherical altitude angle (radians, 0=flat, pi/2=upright) */
  altitudeAngle?: number;
  /** Optional W3C PointerEvents Level 3 spherical azimuth angle (radians, [0, 2*pi)) */
  azimuthAngle?: number;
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

export type ExportCropMode = 'paper' | 'full';
export type SealPosition = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
export type SealStyle = 'solid' | 'outline' | 'circle';

export interface ExportOptions {
  includeGrid: boolean;
  includeTrace: boolean;
  includeSeal: boolean;
  sealText: string;
  /** Seal font ID from OPEN_SOURCE_FONTS or customFonts (default: 'noto-serif-tc') */
  sealFontId?: string;
  /** Seal corner position (default: 'bottom-left') */
  sealPosition?: SealPosition;
  /** Seal size multiplier (0.6 - 1.6, default: 1.0) */
  sealScale?: number;
  /** Seal visual style: solid (白文紅底), outline (朱文紅框), circle (圓印) */
  sealStyle?: SealStyle;
  /** Normalized horizontal offset (-0.5..0.5 of exported canvas width) for fine-tuning or dragging the seal */
  sealOffsetX?: number;
  /** Normalized vertical offset (-0.5..0.5 of exported canvas height) for fine-tuning or dragging the seal */
  sealOffsetY?: number;
  /** Apply authentic carved-stone seal texture and elongated antique proportions (default: true) */
  sealAntique?: boolean;
  /** Export with transparent background (default: true) */
  transparentBackground?: boolean;
  /** Export framing: 'paper' (paper/sheet bounds only) vs 'full' (entire viewport) */
  cropMode?: ExportCropMode;
  /** Automatically trim excessive empty whitespace around content */
  smartCrop?: boolean;
  /** Output resolution scale multiplier (1, 1.5, 2, 3; default: 2) */
  outputScale?: number;
  /** In infinite scroll mode, export the full scroll extent instead of only the visible viewport */
  fullScrollExport?: boolean;
  /** In couplet set mode, export the full 3-piece assembled door view vs only active strip */
  coupletExportFullSet?: boolean;
  /** In card/postcard mode, export front+back combined, front only, or back only */
  cardExportMode?: CardExportMode;
}
