export type BrushType =
  | 'fude'
  | 'fountain'
  | 'brushPen'
  | 'gelPen'
  | 'pencil'
  | 'watercolor'
  | 'eraser';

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
}

export type PaperMaterial =
  | 'xuan'
  | 'white'
  | 'kraft'
  | 'ivory'
  | 'goldXuan'
  | 'darkSlate';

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

export interface PaperSettings {
  material: PaperMaterial;
  gridType: GridType;
  /** Cell size or line height in CSS px */
  gridSize: number;
  gridColor: string;
  gridOpacity: number;
  direction: WritingDirection;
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
  /** Scale multiplier relative to grid cell size (0.55 - 0.95) */
  fontScale: number;
  /** Render trace characters underneath the grid lines */
  showUnderGrid: boolean;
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
