import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FilePlus2,
  FlipHorizontal2,
  Grid3X3,
  Hand,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Mail,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  ScrollText,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BrushDrawer } from './components/BrushDrawer';
import { CanvasStage, type ViewportState } from './components/CanvasStage';
import { CardDrawer } from './components/CardDrawer';
import { CoupletDrawer } from './components/CoupletDrawer';
import { GalleryShareModal } from './components/GalleryShareModal';
import { PaperDrawer } from './components/PaperDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SplitReferencePane } from './components/SplitReferencePane';
import {
  TextFontDrawer,
  type TextDrawerSubTab,
} from './components/TextFontDrawer';
import {
  BRUSH_PRESETS,
  CARD_SHAPES,
  DEFAULT_BRUSH,
  DEFAULT_CARD,
  DEFAULT_COUPLET,
  DEFAULT_PAPER,
  DEFAULT_PREFS,
  DEFAULT_TRACE,
  GRID_TYPES,
  PAPER_MATERIALS,
  getHexLuminance,
  isPaperDark,
} from './data/presets';
import {
  registerCustomFontFace,
  syncCustomFontsRegistry,
} from './data/fonts';
import {
  computeTotalTracePages,
  setCustomBackgroundImage,
} from './engine/paperRenderer';
import type {
  AppPreferences,
  ArtworkItem,
  BrushSettings,
  CardSettings,
  CardShape,
  CardSide,
  CoupletPiece,
  CoupletSettings,
  CoupletSlot,
  CustomFontRecord,
  EraserMode,
  ExportOptions,
  PaperMaterial,
  PaperSettings,
  StrokeRecord,
  TraceSettings,
  WorkspaceMode,
} from './types';
import { convertScript } from './utils/converter';
import {
  computeGridFitMetrics,
  isBlockInScope,
  resolveCurrentTraceScope,
} from './utils/gridFit';
import {
  createThumbnail,
  renderCardExportCanvas,
  renderCompositeCanvas,
  renderCoupletExportCanvas,
} from './utils/exportArtwork';
import {
  clearCustomBgImage,
  deleteArtwork,
  deleteCustomFont,
  listArtworks,
  listCustomFonts,
  loadCustomBgImage,
  loadPersistedSettings,
  saveArtwork,
  saveCustomBgImage,
  saveCustomFont,
  savePersistedSettings,
} from './utils/storage';

type ActivePanel = 'brush' | 'paper' | 'text' | 'couplet' | 'card' | 'settings' | null;

interface NawaHubApi {
  open: (anchorEl?: Element | null) => void;
  close: () => void;
  toggle: (anchorEl?: Element | null) => void;
  setTheme: (theme: 'auto' | 'light' | 'dark') => void;
  mountTrigger: (
    target: Element | string,
    options?: {
      compact?: boolean;
      label?: string;
      ariaLabel?: string;
      variant?: 'pill' | 'ghost';
      unstyled?: boolean;
      className?: string;
    }
  ) => Element | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_VIEWPORT: ViewportState = { zoom: 1, panX: 0, panY: 0 };

interface StrokeHistoryBucket {
  strokes: StrokeRecord[];
  undo: StrokeRecord[][];
  redo: StrokeRecord[][];
}

const EMPTY_BUCKET: StrokeHistoryBucket = { strokes: [], undo: [], redo: [] };

const createEmptyCoupletHistory = (): Record<CoupletSlot, StrokeHistoryBucket> => ({
  diamond: EMPTY_BUCKET,
  strip: EMPTY_BUCKET,
  right: EMPTY_BUCKET,
  left: EMPTY_BUCKET,
  top: EMPTY_BUCKET,
});

const createEmptyCardHistory = (): Record<CardSide, StrokeHistoryBucket> => ({
  front: EMPTY_BUCKET,
  back: EMPTY_BUCKET,
});

export function App() {
  const initialSettings = useMemo(() => loadPersistedSettings(), []);

  const [prefs, setPrefs] = useState<AppPreferences>(() => ({
    ...DEFAULT_PREFS,
    ...initialSettings?.prefs,
  }));

  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  // Listen to OS/browser dark mode preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const effectiveDarkUi =
    prefs.themeMode === 'system' ? systemDark : prefs.themeMode === 'dark';

  const [paper, setPaper] = useState<PaperSettings>(() => {
    const saved = { ...DEFAULT_PAPER, ...initialSettings?.paper };
    if (!initialSettings?.paper && DEFAULT_PREFS.paperFollowsTheme && systemDark) {
      const darkMeta = PAPER_MATERIALS.find((m) => m.id === 'darkSlate')!;
      return {
        ...saved,
        material: darkMeta.id,
        gridColor: darkMeta.defaultGridColor,
      };
    }
    return saved;
  });

  const [brush, setBrush] = useState<BrushSettings>(() => {
    const saved = {
      ...DEFAULT_BRUSH,
      ...initialSettings?.brush,
      eraserMode: initialSettings?.brush?.eraserMode ?? 'stroke',
    };
    if (!initialSettings?.brush && isPaperDark(paper.material)) {
      return { ...saved, color: DEFAULT_PREFS.darkPaperBrushColor };
    }
    return saved;
  });

  const [trace, setTrace] = useState<TraceSettings>(() => {
    const saved: TraceSettings = {
      ...DEFAULT_TRACE,
      autoFitGrid: true,
      showBlocks: true,
      blocks: [],
      ...initialSettings?.trace,
    };
    if (!initialSettings?.trace) {
      saved.fontScale = 0.8;
    }
    if (!initialSettings?.trace && isPaperDark(paper.material)) {
      return { ...saved, color: '#e7e5e4' };
    }
    return saved;
  });

  // Workspace Mode (臨摹練字 / 寫春聯 / 寫卡片明信片) & Couplet / Card State
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(
    () => initialSettings?.workspaceMode ?? 'practice'
  );
  const [couplet, setCouplet] = useState<CoupletSettings>(() => ({
    ...DEFAULT_COUPLET,
    ...initialSettings?.couplet,
  }));
  const [card, setCard] = useState<CardSettings>(() => ({
    ...DEFAULT_CARD,
    ...initialSettings?.card,
  }));

  // Per-slot Spring Couplet atomic stroke + undo/redo history
  const [coupletHistory, setCoupletHistory] = useState<
    Record<CoupletSlot, StrokeHistoryBucket>
  >(createEmptyCoupletHistory);
  const [coupletStageSizes, setCoupletStageSizes] = useState<
    Partial<Record<CoupletSlot, { width: number; height: number }>>
  >({});

  // Per-side Card / Postcard atomic stroke + undo/redo history (Front & Back)
  const [cardHistory, setCardHistory] = useState<
    Record<CardSide, StrokeHistoryBucket>
  >(createEmptyCardHistory);
  const [cardStageSizes, setCardStageSizes] = useState<
    Partial<Record<CardSide, { width: number; height: number }>>
  >({});

  const activeCoupletSlot: CoupletSlot =
    couplet.layout === 'diamond'
      ? 'diamond'
      : couplet.layout === 'strip'
        ? 'strip'
        : couplet.activePiece;

  // Multi-page atomic stroke + per-page snapshot undo/redo history
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [manualPageCount, setManualPageCount] = useState<number>(1);
  const [pagesHistory, setPagesHistory] = useState<
    Record<number, StrokeHistoryBucket>
  >({});
  const [clearMenuOpen, setClearMenuOpen] = useState<boolean>(false);

  // Viewport Pan/Zoom, Continuous Scroll offset & Anti-accidental-touch Lock
  const [viewport, setViewport] = useState<ViewportState>(DEFAULT_VIEWPORT);
  const [scrollPos, setScrollPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewportUnlocked, setViewportUnlocked] = useState<boolean>(false);

  // Free-Position Multi-Block Tracing Layout / Move Mode
  const [traceLayoutMode, setTraceLayoutMode] = useState<boolean>(false);
  const [selectedTraceBlockId, setSelectedTraceBlockId] = useState<string | null>(null);
  const [textDrawerTab, setTextDrawerTab] = useState<TextDrawerSubTab>('text');

  // Reset scroll position when switching layout mode or scroll axis direction
  useEffect(() => {
    setScrollPos({ x: 0, y: 0 });
    if (paper.layoutMode === 'scroll') {
      setPageIndex(0);
    }
  }, [paper.layoutMode, paper.direction, paper.verticalOrder]);

  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [modalState, setModalState] = useState<{
    open: boolean;
    tab: 'share' | 'gallery';
  }>({ open: false, tab: 'share' });
  const [artworks, setArtworks] = useState<ArtworkItem[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [customBgPreviewUrl, setCustomBgPreviewUrl] = useState<string | null>(null);
  const [bgRevision, setBgRevision] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [zenFullscreen, setZenFullscreen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [stageSize, setStageSize] = useState({ width: 900, height: 650 });
  const nawaHubSlotRef = useRef<HTMLDivElement | null>(null);

  // Mount shared NawaHub trigger into the top header (never covers the canvas)
  useEffect(() => {
    const hub = (window as unknown as { NawaHub?: NawaHubApi }).NawaHub;
    if (zenFullscreen) {
      hub?.close?.();
      return;
    }
    const slot = nawaHubSlotRef.current;
    if (!slot || !hub) return;
    slot.innerHTML = '';
    hub.mountTrigger(slot, {
      compact: true,
      ariaLabel: '開啟 Nawa 工作室、問題回報與 Buy Me a Coffee 選單',
    });
    return () => {
      slot.innerHTML = '';
    };
  }, [zenFullscreen]);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone)
    );
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Remember full previous drawing brush settings & independent eraser size
  const [lastDrawingBrush, setLastDrawingBrush] = useState<BrushSettings>(() =>
    brush.type === 'eraser' ? { ...DEFAULT_BRUSH, color: brush.color } : brush
  );
  const eraserSizeRef = useRef<number>(brush.type === 'eraser' ? brush.size : 24);
  const displayDrawingBrush = brush.type === 'eraser' ? lastDrawingBrush : brush;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Persist settings automatically
  useEffect(() => {
    savePersistedSettings({ brush, paper, trace, prefs, couplet, card, workspaceMode });
  }, [brush, paper, trace, prefs, couplet, card, workspaceMode]);

  const handleSwitchWorkspaceMode = useCallback(
    (nextMode: WorkspaceMode) => {
      if (nextMode === workspaceMode) return;
      setWorkspaceMode(nextMode);
      setViewport(DEFAULT_VIEWPORT);
      setActivePanel(null);
      setTraceLayoutMode(false);
      if (nextMode === 'couplet') {
        const currentMeta = PAPER_MATERIALS.find((m) => m.id === paper.material);
        if (!currentMeta?.isCoupletPaper && paper.material !== 'custom') {
          setPaper((p) => ({
            ...p,
            material: 'coupletGoldRed',
            gridType: 'none',
            gridColor: '#f3cf7a',
          }));
        }
        showToast('已進入寫春聯模式（共用所有紙張與自訂背景）');
      } else if (nextMode === 'card') {
        const currentMeta = PAPER_MATERIALS.find((m) => m.id === paper.material);
        if (currentMeta?.isCoupletPaper) {
          setPaper((p) => ({
            ...p,
            material: 'ivory',
            gridColor: '#78909c',
          }));
        }
        showToast('已進入卡片 / 明信片模式（支援正反面與多種造型）');
      } else {
        showToast('已返回臨摹練字模式');
      }
    },
    [workspaceMode, paper.material, showToast]
  );

  // Load saved artworks, custom fonts, and custom background image from IndexedDB
  useEffect(() => {
    listArtworks()
      .then(setArtworks)
      .catch(() => {});

    listCustomFonts()
      .then(async (records) => {
        syncCustomFontsRegistry(records);
        setCustomFonts(records);
        for (const r of records) {
          if (r.source === 'file' && r.data) {
            try {
              await registerCustomFontFace(r);
            } catch {
              // Ignore broken font record
            }
          }
        }
        setBgRevision((v) => v + 1);
      })
      .catch(() => {});

    loadCustomBgImage()
      .then((dataUrl) => {
        if (!dataUrl) return;
        setCustomBgPreviewUrl(dataUrl);
        const img = new Image();
        img.onload = () => {
          setCustomBackgroundImage(img);
          setBgRevision((v) => v + 1);
        };
        img.src = dataUrl;
      })
      .catch(() => {});
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element })
          .webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element;
    };

    const currentFs = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (currentFs) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } catch {
        // Ignore
      }
      setZenFullscreen(false);
      return;
    }

    if (zenFullscreen) {
      setZenFullscreen(false);
      return;
    }

    try {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
        return;
      }
      if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
        return;
      }
    } catch {
      // Fallback to zen fullscreen UI mode (e.g. iOS Safari)
    }
    setZenFullscreen(true);
    showToast('已進入極簡全螢幕模式');
  }, [zenFullscreen, showToast]);

  const handleImportFontFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      const baseName = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, '');
      const safeFamily = `LocalFont_${Date.now().toString(36)}`;
      const record: CustomFontRecord = {
        id: `local:${safeFamily}`,
        name: baseName || '本機字體',
        cssFamily: `"${safeFamily}"`,
        source: 'file',
        data: buffer,
        createdAt: Date.now(),
      };
      await registerCustomFontFace(record);
      await saveCustomFont(record);
      setCustomFonts((prev) => [record, ...prev]);
      setTrace((t) => ({
        ...t,
        fontStack: [record.id, ...t.fontStack.filter((id) => id !== record.id)],
      }));
      setBgRevision((v) => v + 1);
      showToast(`已載入本機字體：${record.name}`);
    },
    [showToast]
  );

  const handleAddSystemFont = useCallback(
    async (familyName: string) => {
      const clean = familyName.trim().replace(/^["']|["']$/g, '');
      if (!clean) return;
      const id = `sys:${clean}`;
      const existing = customFonts.find((f) => f.id === id);
      if (!existing) {
        const record: CustomFontRecord = {
          id,
          name: `${clean} (系統)`,
          cssFamily: `"${clean}"`,
          source: 'system',
          createdAt: Date.now(),
        };
        await registerCustomFontFace(record);
        await saveCustomFont(record);
        setCustomFonts((prev) => [record, ...prev]);
      }
      setTrace((t) => ({
        ...t,
        fontStack: [id, ...t.fontStack.filter((fid) => fid !== id)],
      }));
      setBgRevision((v) => v + 1);
      showToast(`已套用系統字體：${clean}`);
    },
    [customFonts, showToast]
  );

  const handleDeleteCustomFont = useCallback(
    async (id: string) => {
      await deleteCustomFont(id);
      setCustomFonts((prev) => {
        const next = prev.filter((f) => f.id !== id);
        syncCustomFontsRegistry(next);
        return next;
      });
      setTrace((t) => {
        const filtered = t.fontStack.filter((fid) => fid !== id);
        return {
          ...t,
          fontStack: filtered.length > 0 ? filtered : ['lxgw-wenkai'],
        };
      });
      setBgRevision((v) => v + 1);
      showToast('已移除本機字體');
    },
    [showToast]
  );

  const handleUploadCustomBg = useCallback(
    async (file: File) => {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      await saveCustomBgImage(dataUrl);
      setCustomBgPreviewUrl(dataUrl);
      const img = new Image();
      img.onload = () => {
        setCustomBackgroundImage(img);
        setBgRevision((v) => v + 1);
      };
      img.src = dataUrl;
      setPaper((p) => ({
        ...p,
        material: 'custom',
        hasCustomBgImage: true,
        customBgImageOpacity: p.customBgImageOpacity ?? 1,
      }));
      showToast('已套用自訂背景圖片');
    },
    [showToast]
  );

  const handleClearCustomBg = useCallback(async () => {
    await clearCustomBgImage();
    setCustomBgPreviewUrl(null);
    setCustomBackgroundImage(null);
    setPaper((p) => ({ ...p, hasCustomBgImage: false }));
    setBgRevision((v) => v + 1);
    showToast('已移除背景圖片');
  }, [showToast]);

  const currentPaperIsDark = isPaperDark(paper.material, paper.customBgColor);

  // Sync brush & trace color contrast whenever paper switches between light <-> dark
  const applyPaperContrastSwitch = useCallback(
    (targetDark: boolean, targetMaterial?: PaperMaterial) => {
      setPrefs((prev) => {
        const nextPrefs = { ...prev };
        if (targetMaterial) {
          if (targetDark) nextPrefs.lastDarkPaper = targetMaterial;
          else nextPrefs.lastLightPaper = targetMaterial;
        }
        return nextPrefs;
      });

      if (prefs.autoContrastBrush) {
        let nextColor: string | null = null;
        setBrush((b) => {
          const lum = getHexLuminance(b.color);
          if (targetDark && lum < 0.42) {
            const candidate =
              getHexLuminance(prefs.darkPaperBrushColor) >= 0.42
                ? prefs.darkPaperBrushColor
                : '#f5f5f4';
            nextColor = candidate;
            setPrefs((p) => ({ ...p, lightPaperBrushColor: b.color }));
            return { ...b, color: candidate };
          }
          if (!targetDark && lum > 0.58) {
            const candidate =
              getHexLuminance(prefs.lightPaperBrushColor) <= 0.58
                ? prefs.lightPaperBrushColor
                : '#1c1917';
            nextColor = candidate;
            setPrefs((p) => ({ ...p, darkPaperBrushColor: b.color }));
            return { ...b, color: candidate };
          }
          return b;
        });
        setLastDrawingBrush((prev) =>
          nextColor ? { ...prev, color: nextColor } : prev
        );
      }

      setTrace((t) => {
        const lum = getHexLuminance(t.color);
        if (targetDark && lum < 0.45) {
          return { ...t, color: '#e7e5e4' };
        }
        if (!targetDark && lum > 0.68) {
          return { ...t, color: '#78716c' };
        }
        return t;
      });
    },
    [prefs.autoContrastBrush, prefs.darkPaperBrushColor, prefs.lightPaperBrushColor]
  );

  // Remember preferred brush color per paper tone when user picks a color manually
  const handleBrushChange = useCallback(
    (next: BrushSettings) => {
      if (next.type === 'eraser') {
        eraserSizeRef.current = next.size;
      } else {
        setLastDrawingBrush(next);
        if (next.color !== brush.color) {
          const lum = getHexLuminance(next.color);
          if (currentPaperIsDark && lum >= 0.4) {
            setPrefs((p) => ({ ...p, darkPaperBrushColor: next.color }));
          } else if (!currentPaperIsDark && lum <= 0.6) {
            setPrefs((p) => ({ ...p, lightPaperBrushColor: next.color }));
          }
        }
      }
      setBrush(next);
    },
    [brush.color, currentPaperIsDark]
  );

  // When theme changes and paperFollowsTheme is enabled, switch paper light <-> dark automatically
  const prevEffectiveDarkRef = useRef<boolean>(effectiveDarkUi);
  useEffect(() => {
    if (prevEffectiveDarkRef.current === effectiveDarkUi) return;
    prevEffectiveDarkRef.current = effectiveDarkUi;

    if (!prefs.paperFollowsTheme) return;
    const currentlyDark = isPaperDark(paper.material);
    if (currentlyDark === effectiveDarkUi) return;

    const targetMatId = effectiveDarkUi
      ? prefs.lastDarkPaper
      : prefs.lastLightPaper;
    const meta =
      PAPER_MATERIALS.find((m) => m.id === targetMatId) ??
      PAPER_MATERIALS.find((m) => m.isDark === effectiveDarkUi)!;

    setPaper((p) => ({
      ...p,
      material: meta.id,
      gridColor: meta.defaultGridColor,
    }));
    applyPaperContrastSwitch(meta.isDark, meta.id);
  }, [
    effectiveDarkUi,
    prefs.paperFollowsTheme,
    prefs.lastDarkPaper,
    prefs.lastLightPaper,
    paper.material,
    applyPaperContrastSwitch,
  ]);

  // Converted display text (Original / Traditional TW / Simplified CN)
  const displayText = useMemo(
    () => convertScript(trace.text, trace.conversion),
    [trace.text, trace.conversion]
  );

  // Auto-Fit Grid & Ruled Card Metrics
  const gridFitMetrics = useMemo(
    () =>
      computeGridFitMetrics(
        workspaceMode,
        stageSize.width,
        stageSize.height,
        paper,
        card
      ),
    [workspaceMode, stageSize.width, stageSize.height, paper, card]
  );

  const activeTraceScope = resolveCurrentTraceScope(
    workspaceMode,
    card.activeSide
  );
  const activeScopedBlocksCount = useMemo(
    () =>
      (trace.blocks ?? []).filter((b) =>
        isBlockInScope(b.scope, activeTraceScope)
      ).length,
    [trace.blocks, activeTraceScope]
  );

  // Automatically derive grid-fitted fontScale & auto-fit TraceBlock sizes with zero cascading renders
  const effectiveTrace = useMemo<TraceSettings>(() => {
    if (workspaceMode === 'couplet' || trace.autoFitGrid === false) {
      return trace;
    }

    const nextFontScale =
      workspaceMode === 'practice'
        ? gridFitMetrics.recommendedFontScale
        : trace.fontScale;

    let nextBlocks = trace.blocks;
    if (trace.blocks && trace.blocks.length > 0 && gridFitMetrics.hasGrid) {
      let blocksChanged = false;
      const mapped = trace.blocks.map((b) => {
        if (!b.autoFitToGrid || !isBlockInScope(b.scope, activeTraceScope)) {
          return b;
        }
        if (
          b.fontSize !== gridFitMetrics.recommendedFontSize ||
          b.lineHeight !== gridFitMetrics.recommendedLineHeight ||
          b.letterSpacing !== gridFitMetrics.recommendedLetterSpacing
        ) {
          blocksChanged = true;
          return {
            ...b,
            fontSize: gridFitMetrics.recommendedFontSize,
            lineHeight: gridFitMetrics.recommendedLineHeight,
            letterSpacing: gridFitMetrics.recommendedLetterSpacing,
          };
        }
        return b;
      });
      if (blocksChanged) nextBlocks = mapped;
    }

    if (nextFontScale === trace.fontScale && nextBlocks === trace.blocks) {
      return trace;
    }
    return {
      ...trace,
      fontScale: nextFontScale,
      blocks: nextBlocks,
    };
  }, [workspaceMode, activeTraceScope, gridFitMetrics, trace]);

  const handleMoveTraceBlock = useCallback((id: string, x: number, y: number) => {
    setTrace((prev) => {
      const blocks = prev.blocks;
      if (!blocks) return prev;
      let changed = false;
      const next = blocks.map((b) => {
        if (b.id !== id) return b;
        if (b.x === x && b.y === y) return b;
        changed = true;
        return { ...b, x, y };
      });
      return changed ? { ...prev, blocks: next } : prev;
    });
  }, []);

  const handleToggleTraceLayoutMode = useCallback(
    (next?: boolean) => {
      setTraceLayoutMode((cur) => {
        const target = typeof next === 'boolean' ? next : !cur;
        if (target) {
          setViewportUnlocked(false);
          showToast('已進入調整臨摹位置模式：可直接拖曳文字區塊');
        } else if (cur) {
          showToast('已完成位置調整，恢復書寫模式');
        }
        return target;
      });
    },
    [showToast]
  );

  const handleSnapClassicToGrid = useCallback(() => {
    setTrace((prev) => ({
      ...prev,
      autoFitGrid: true,
      fontScale: gridFitMetrics.recommendedFontScale,
      blocks: prev.blocks?.map((b) =>
        b.autoFitToGrid && isBlockInScope(b.scope, activeTraceScope)
          ? {
              ...b,
              fontSize: gridFitMetrics.recommendedFontSize,
              lineHeight: gridFitMetrics.recommendedLineHeight,
              letterSpacing: gridFitMetrics.recommendedLetterSpacing,
            }
          : b
      ),
    }));
    showToast(`已貼合格子：${gridFitMetrics.label}`);
  }, [gridFitMetrics, activeTraceScope, showToast]);

  const handleOpenTraceBlocksPanel = useCallback(() => {
    setClearMenuOpen(false);
    setTextDrawerTab('blocks');
    setActivePanel('text');
  }, []);

  const traceTotalPages = useMemo(
    () =>
      computeTotalTracePages(
        stageSize.width,
        stageSize.height,
        paper,
        effectiveTrace,
        displayText
      ),
    [stageSize.width, stageSize.height, paper, effectiveTrace, displayText]
  );

  const coupletStrokes = useMemo<Record<CoupletSlot, StrokeRecord[]>>(
    () => ({
      diamond: coupletHistory.diamond.strokes,
      strip: coupletHistory.strip.strokes,
      right: coupletHistory.right.strokes,
      left: coupletHistory.left.strokes,
      top: coupletHistory.top.strokes,
    }),
    [coupletHistory]
  );

  const cardStrokes = useMemo<Record<CardSide, StrokeRecord[]>>(
    () => ({
      front: cardHistory.front.strokes,
      back: cardHistory.back.strokes,
    }),
    [cardHistory]
  );

  const totalPages = useMemo(() => {
    const maxStrokePage = Object.entries(pagesHistory).reduce(
      (max, [k, bucket]) =>
        bucket.strokes.length > 0 ? Math.max(max, Number(k) + 1) : max,
      1
    );
    return Math.max(1, manualPageCount, traceTotalPages, maxStrokePage);
  }, [manualPageCount, traceTotalPages, pagesHistory]);

  const safePageIndex = Math.min(pageIndex, Math.max(0, totalPages - 1));

  const isCoupletMode = workspaceMode === 'couplet';
  const isCardMode = workspaceMode === 'card';

  const activeBucket = isCoupletMode
    ? coupletHistory[activeCoupletSlot] ?? EMPTY_BUCKET
    : isCardMode
      ? cardHistory[card.activeSide] ?? EMPTY_BUCKET
      : pagesHistory[safePageIndex] ?? EMPTY_BUCKET;

  const currentStrokes = activeBucket.strokes;
  const currentUndoStack = activeBucket.undo;
  const currentRedoStack = activeBucket.redo;

  const hasAnyPracticeStrokes = useMemo(
    () => Object.values(pagesHistory).some((b) => b.strokes.length > 0),
    [pagesHistory]
  );
  const hasAnyCoupletStrokes =
    coupletHistory.diamond.strokes.length > 0 ||
    coupletHistory.strip.strokes.length > 0 ||
    coupletHistory.right.strokes.length > 0 ||
    coupletHistory.left.strokes.length > 0 ||
    coupletHistory.top.strokes.length > 0;
  const hasAnyCardStrokes =
    cardHistory.front.strokes.length > 0 || cardHistory.back.strokes.length > 0;

  const canClearAnything = isCoupletMode
    ? couplet.layout === 'set'
      ? hasAnyCoupletStrokes
      : currentStrokes.length > 0
    : isCardMode
      ? hasAnyCardStrokes
      : hasAnyPracticeStrokes ||
        manualPageCount > 1 ||
        pageIndex > 0 ||
        Math.abs(scrollPos.x) > 4 ||
        Math.abs(scrollPos.y) > 4;

  const handleCommitStroke = useCallback(
    (stroke: StrokeRecord) => {
      if (isCoupletMode) {
        setCoupletStageSizes((prev) => ({
          ...prev,
          [activeCoupletSlot]: { width: stageSize.width, height: stageSize.height },
        }));
        setCoupletHistory((prev) => {
          const cur = prev[activeCoupletSlot] ?? EMPTY_BUCKET;
          return {
            ...prev,
            [activeCoupletSlot]: {
              strokes: [...cur.strokes, stroke],
              undo: [...cur.undo.slice(-49), cur.strokes],
              redo: [],
            },
          };
        });
        return;
      }

      if (isCardMode) {
        const side = card.activeSide;
        setCardStageSizes((prev) => ({
          ...prev,
          [side]: { width: stageSize.width, height: stageSize.height },
        }));
        setCardHistory((prev) => {
          const cur = prev[side] ?? EMPTY_BUCKET;
          return {
            ...prev,
            [side]: {
              strokes: [...cur.strokes, stroke],
              undo: [...cur.undo.slice(-49), cur.strokes],
              redo: [],
            },
          };
        });
        return;
      }

      setPagesHistory((prev) => {
        const cur = prev[safePageIndex] ?? EMPTY_BUCKET;
        return {
          ...prev,
          [safePageIndex]: {
            strokes: [...cur.strokes, stroke],
            undo: [...cur.undo.slice(-49), cur.strokes],
            redo: [],
          },
        };
      });
    },
    [
      isCoupletMode,
      isCardMode,
      activeCoupletSlot,
      card.activeSide,
      stageSize.width,
      stageSize.height,
      safePageIndex,
    ]
  );

  const handleDeleteStrokes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      if (isCoupletMode) {
        setCoupletHistory((prev) => {
          const cur = prev[activeCoupletSlot] ?? EMPTY_BUCKET;
          const next = cur.strokes.filter((s) => !idSet.has(s.id));
          if (next.length === cur.strokes.length) return prev;
          return {
            ...prev,
            [activeCoupletSlot]: {
              strokes: next,
              undo: [...cur.undo.slice(-49), cur.strokes],
              redo: [],
            },
          };
        });
        return;
      }

      if (isCardMode) {
        const side = card.activeSide;
        setCardHistory((prev) => {
          const cur = prev[side] ?? EMPTY_BUCKET;
          const next = cur.strokes.filter((s) => !idSet.has(s.id));
          if (next.length === cur.strokes.length) return prev;
          return {
            ...prev,
            [side]: {
              strokes: next,
              undo: [...cur.undo.slice(-49), cur.strokes],
              redo: [],
            },
          };
        });
        return;
      }

      setPagesHistory((prev) => {
        const cur = prev[safePageIndex] ?? EMPTY_BUCKET;
        const next = cur.strokes.filter((s) => !idSet.has(s.id));
        if (next.length === cur.strokes.length) return prev;
        return {
          ...prev,
          [safePageIndex]: {
            strokes: next,
            undo: [...cur.undo.slice(-49), cur.strokes],
            redo: [],
          },
        };
      });
    },
    [isCoupletMode, isCardMode, activeCoupletSlot, card.activeSide, safePageIndex]
  );

  const handleUndo = useCallback(() => {
    if (isCoupletMode) {
      setCoupletHistory((prev) => {
        const cur = prev[activeCoupletSlot] ?? EMPTY_BUCKET;
        if (cur.undo.length === 0) return prev;
        const previous = cur.undo[cur.undo.length - 1];
        return {
          ...prev,
          [activeCoupletSlot]: {
            strokes: previous,
            undo: cur.undo.slice(0, -1),
            redo: [...cur.redo.slice(-49), cur.strokes],
          },
        };
      });
      return;
    }

    if (isCardMode) {
      const side = card.activeSide;
      setCardHistory((prev) => {
        const cur = prev[side] ?? EMPTY_BUCKET;
        if (cur.undo.length === 0) return prev;
        const previous = cur.undo[cur.undo.length - 1];
        return {
          ...prev,
          [side]: {
            strokes: previous,
            undo: cur.undo.slice(0, -1),
            redo: [...cur.redo.slice(-49), cur.strokes],
          },
        };
      });
      return;
    }

    setPagesHistory((prev) => {
      const cur = prev[safePageIndex] ?? EMPTY_BUCKET;
      if (cur.undo.length === 0) return prev;
      const previous = cur.undo[cur.undo.length - 1];
      return {
        ...prev,
        [safePageIndex]: {
          strokes: previous,
          undo: cur.undo.slice(0, -1),
          redo: [...cur.redo.slice(-49), cur.strokes],
        },
      };
    });
  }, [isCoupletMode, isCardMode, activeCoupletSlot, card.activeSide, safePageIndex]);

  const handleRedo = useCallback(() => {
    if (isCoupletMode) {
      setCoupletHistory((prev) => {
        const cur = prev[activeCoupletSlot] ?? EMPTY_BUCKET;
        if (cur.redo.length === 0) return prev;
        const next = cur.redo[cur.redo.length - 1];
        return {
          ...prev,
          [activeCoupletSlot]: {
            strokes: next,
            undo: [...cur.undo.slice(-49), cur.strokes],
            redo: cur.redo.slice(0, -1),
          },
        };
      });
      return;
    }

    if (isCardMode) {
      const side = card.activeSide;
      setCardHistory((prev) => {
        const cur = prev[side] ?? EMPTY_BUCKET;
        if (cur.redo.length === 0) return prev;
        const next = cur.redo[cur.redo.length - 1];
        return {
          ...prev,
          [side]: {
            strokes: next,
            undo: [...cur.undo.slice(-49), cur.strokes],
            redo: cur.redo.slice(0, -1),
          },
        };
      });
      return;
    }

    setPagesHistory((prev) => {
      const cur = prev[safePageIndex] ?? EMPTY_BUCKET;
      if (cur.redo.length === 0) return prev;
      const next = cur.redo[cur.redo.length - 1];
      return {
        ...prev,
        [safePageIndex]: {
          strokes: next,
          undo: [...cur.undo.slice(-49), cur.strokes],
          redo: cur.redo.slice(0, -1),
        },
      };
    });
  }, [isCoupletMode, isCardMode, activeCoupletSlot, card.activeSide, safePageIndex]);

  // Clear current page/couplet/card-side AND reset its undo/redo history so stylus undo never resurrects cleared artwork
  const handleClear = useCallback(() => {
    setClearMenuOpen(false);
    if (currentStrokes.length === 0) return;
    if (
      window.confirm(
        isCoupletMode
          ? '確定要清空目前這張春聯上的所有筆跡嗎？（清除後無法復原）'
          : isCardMode
            ? `確定要清空卡片${card.activeSide === 'front' ? '正面' : '背面'}的所有筆跡嗎？（清除後無法復原）`
            : '確定要清空本頁畫布上的所有筆跡嗎？（清除後無法復原）'
      )
    ) {
      if (isCoupletMode) {
        setCoupletHistory((prev) => ({
          ...prev,
          [activeCoupletSlot]: EMPTY_BUCKET,
        }));
        showToast('已清空目前春聯筆跡');
        return;
      }

      if (isCardMode) {
        setCardHistory((prev) => ({
          ...prev,
          [card.activeSide]: EMPTY_BUCKET,
        }));
        showToast(`已清空卡片${card.activeSide === 'front' ? '正面' : '背面'}筆跡`);
        return;
      }

      setPagesHistory((prev) => ({
        ...prev,
        [safePageIndex]: EMPTY_BUCKET,
      }));
      if (paper.layoutMode === 'scroll') {
        setScrollPos({ x: 0, y: 0 });
      }
      showToast('已清空本頁筆跡');
    }
  }, [
    isCoupletMode,
    isCardMode,
    activeCoupletSlot,
    card.activeSide,
    currentStrokes.length,
    safePageIndex,
    paper.layoutMode,
    showToast,
  ]);

  // Clear ALL pages (or full couplet set / both card sides) and reset from scratch
  const handleClearAllPages = useCallback(() => {
    setClearMenuOpen(false);
    if (isCoupletMode) {
      if (!hasAnyCoupletStrokes) return;
      if (
        window.confirm(
          '確定要清除整套春聯（上聯、下聯、橫批、春條與斗方）的所有筆跡並重新開始嗎？此操作無法復原。'
        )
      ) {
        setCoupletHistory(createEmptyCoupletHistory());
        setViewport(DEFAULT_VIEWPORT);
        showToast('已清除全部春聯並重新開始');
      }
      return;
    }

    if (isCardMode) {
      if (!hasAnyCardStrokes) return;
      if (
        window.confirm(
          '確定要清除卡片正面與背面的所有筆跡並重新開始嗎？此操作無法復原。'
        )
      ) {
        setCardHistory(createEmptyCardHistory());
        setViewport(DEFAULT_VIEWPORT);
        showToast('已清除卡片正反兩面並重新開始');
      }
      return;
    }

    if (
      !hasAnyPracticeStrokes &&
      manualPageCount <= 1 &&
      pageIndex === 0 &&
      Math.abs(scrollPos.x) <= 4 &&
      Math.abs(scrollPos.y) <= 4
    ) {
      return;
    }

    if (
      window.confirm(
        '確定要清除所有頁面的筆跡並重設回第 1 頁重新開始嗎？此操作無法復原。'
      )
    ) {
      setPagesHistory({});
      setManualPageCount(1);
      setPageIndex(0);
      setScrollPos({ x: 0, y: 0 });
      setViewport(DEFAULT_VIEWPORT);
      showToast('已清除全部頁面並重新開始');
    }
  }, [
    isCoupletMode,
    isCardMode,
    hasAnyCoupletStrokes,
    hasAnyCardStrokes,
    hasAnyPracticeStrokes,
    manualPageCount,
    pageIndex,
    scrollPos.x,
    scrollPos.y,
    showToast,
  ]);

  const handlePageStep = useCallback(
    (delta: -1 | 1) => {
      setPageIndex((cur) => {
        const next = cur + delta;
        if (next < 0 || next >= totalPages) return cur;
        return next;
      });
    },
    [totalPages]
  );

  const handleAddPage = useCallback(() => {
    const nextTotal = totalPages + 1;
    setManualPageCount(nextTotal);
    setPageIndex(nextTotal - 1);
    setViewport(DEFAULT_VIEWPORT);
    showToast(`已新增第 ${nextTotal} 頁`);
  }, [totalPages, showToast]);

  // Keyboard shortcuts (Ctrl/Cmd + Z, Ctrl/Cmd + Y, PageUp/PageDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        handlePageStep(1);
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        handlePageStep(-1);
      } else if (e.key === 'Escape') {
        setClearMenuOpen(false);
        setTraceLayoutMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handlePageStep]);

  const handleGeneratePreview = useCallback(
    (options: ExportOptions): string | null => {
      const { width, height } = stageSize;
      if (width <= 0 || height <= 0) return null;
      if (isCoupletMode) {
        const canvas = renderCoupletExportCanvas(
          width,
          height,
          paper,
          trace,
          couplet,
          coupletStrokes,
          coupletStageSizes,
          options
        );
        return canvas.toDataURL('image/png');
      }
      if (isCardMode) {
        const canvas = renderCardExportCanvas(
          width,
          height,
          paper,
          effectiveTrace,
          card,
          cardStrokes,
          cardStageSizes,
          options
        );
        return canvas.toDataURL('image/png');
      }
      const sx = paper.layoutMode === 'scroll' ? scrollPos.x : 0;
      const sy = paper.layoutMode === 'scroll' ? scrollPos.y : 0;
      const canvas = renderCompositeCanvas(
        width,
        height,
        paper,
        effectiveTrace,
        displayText,
        currentStrokes,
        options,
        pageIndex,
        sx,
        sy
      );
      return canvas.toDataURL('image/png');
    },
    [
      stageSize,
      isCoupletMode,
      isCardMode,
      paper,
      trace,
      effectiveTrace,
      couplet,
      coupletStrokes,
      coupletStageSizes,
      card,
      cardStrokes,
      cardStageSizes,
      displayText,
      currentStrokes,
      pageIndex,
      scrollPos,
    ]
  );

  const handleSaveArtwork = useCallback(
    async (title: string, options: ExportOptions) => {
      const { width, height } = stageSize;
      const sx = paper.layoutMode === 'scroll' ? scrollPos.x : 0;
      const sy = paper.layoutMode === 'scroll' ? scrollPos.y : 0;
      const canvas = isCoupletMode
        ? renderCoupletExportCanvas(
            width,
            height,
            paper,
            trace,
            couplet,
            coupletStrokes,
            coupletStageSizes,
            options
          )
        : isCardMode
          ? renderCardExportCanvas(
              width,
              height,
              paper,
              effectiveTrace,
              card,
              cardStrokes,
              cardStageSizes,
              options
            )
          : renderCompositeCanvas(
              width,
              height,
              paper,
              effectiveTrace,
              displayText,
              currentStrokes,
              options,
              pageIndex,
              sx,
              sy
            );
      const dataUrl = canvas.toDataURL('image/png');
      const thumbnailUrl = createThumbnail(canvas);

      const brushMeta = BRUSH_PRESETS.find((b) => b.type === brush.type);
      const paperMeta = PAPER_MATERIALS.find((p) => p.id === paper.material);
      const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);
      const cardShapeMeta = CARD_SHAPES.find((s) => s.id === card.shape);

      const item: ArtworkItem = {
        id: crypto.randomUUID(),
        title,
        createdAt: Date.now(),
        dataUrl,
        thumbnailUrl,
        meta: {
          brushName: brushMeta?.shortLabel ?? brush.type,
          paperName: paperMeta?.label ?? paper.material,
          gridName: isCoupletMode
            ? couplet.layout === 'diamond'
              ? '45° 斗方春聯'
              : couplet.layout === 'strip'
                ? '四字直條春聯'
                : '三件套春聯'
            : isCardMode
              ? `${card.kind === 'postcard' ? '明信片' : '手寫卡片'} · ${cardShapeMeta?.label ?? card.shape}`
              : gridMeta?.label ?? paper.gridType,
          textSnippet: isCoupletMode
            ? couplet.layout === 'diamond'
              ? couplet.diamondText
              : couplet.layout === 'strip'
                ? couplet.stripText
                : `${couplet.topText} · ${couplet.rightText}`
            : isCardMode
              ? card.frontText || card.backText.slice(0, 24)
              : displayText.slice(0, 24),
          strokeCount: isCoupletMode
            ? couplet.layout === 'diamond'
              ? coupletStrokes.diamond.length
              : couplet.layout === 'strip'
                ? coupletStrokes.strip.length
                : coupletStrokes.right.length +
                  coupletStrokes.left.length +
                  coupletStrokes.top.length
            : isCardMode
              ? cardStrokes.front.length + cardStrokes.back.length
              : currentStrokes.length,
        },
      };

      await saveArtwork(item);
      setArtworks((prev) => [item, ...prev]);
    },
    [
      stageSize,
      isCoupletMode,
      isCardMode,
      brush.type,
      paper,
      trace,
      effectiveTrace,
      couplet,
      coupletStrokes,
      coupletStageSizes,
      card,
      cardStrokes,
      cardStageSizes,
      displayText,
      currentStrokes,
      pageIndex,
      scrollPos.x,
      scrollPos.y,
    ]
  );

  const handleDeleteArtwork = useCallback(
    async (id: string) => {
      await deleteArtwork(id);
      setArtworks((prev) => prev.filter((a) => a.id !== id));
      showToast('已刪除作品');
    },
    [showToast]
  );

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      showToast('正在安裝墨跡臨摹 App...');
      setInstallPrompt(null);
    }
  }, [installPrompt, showToast]);

  const lastDrawingBrushMeta =
    BRUSH_PRESETS.find((b) => b.type === displayDrawingBrush.type) ?? BRUSH_PRESETS[0];

  const togglePanel = (panel: ActivePanel) => {
    setClearMenuOpen(false);
    setActivePanel((cur) => (cur === panel ? null : panel));
  };

  const restoreLastDrawingBrush = useCallback(() => {
    setBrush((b) => ({
      ...lastDrawingBrush,
      palmRejection: b.palmRejection,
      eraserMode: b.eraserMode,
    }));
  }, [lastDrawingBrush]);

  const handleBrushDockClick = () => {
    setClearMenuOpen(false);
    if (traceLayoutMode) {
      setTraceLayoutMode(false);
    }
    if (brush.type === 'eraser') {
      restoreLastDrawingBrush();
      return;
    }
    togglePanel('brush');
  };

  const quickToggleEraser = () => {
    setClearMenuOpen(false);
    if (traceLayoutMode) {
      setTraceLayoutMode(false);
    }
    if (brush.type === 'eraser') {
      restoreLastDrawingBrush();
    } else {
      setLastDrawingBrush(brush);
      setBrush((b) => ({
        ...b,
        type: 'eraser',
        eraserMode: b.eraserMode || 'stroke',
        size: eraserSizeRef.current || 24,
      }));
    }
  };

  const adjustZoom = (delta: number) => {
    setViewport((vp) => {
      const nextZoom = Math.min(3.5, Math.max(0.6, Number((vp.zoom + delta).toFixed(2))));
      if (nextZoom <= 1.01) {
        return { zoom: nextZoom, panX: 0, panY: 0 };
      }
      const maxX = Math.max(0, (stageSize.width * (nextZoom - 1)) * 0.5) + 28;
      const maxY = Math.max(0, (stageSize.height * (nextZoom - 1)) * 0.5) + 28;
      return {
        zoom: nextZoom,
        panX: Math.max(-maxX, Math.min(maxX, vp.panX)),
        panY: Math.max(-maxY, Math.min(maxY, vp.panY)),
      };
    });
  };

  const adjustGridFontSize = (delta: number) => {
    setPaper((p) => ({
      ...p,
      gridSize: Math.min(156, Math.max(44, p.gridSize + delta)),
    }));
  };

  const dockBg = effectiveDarkUi
    ? 'bg-stone-900/95 border-stone-800 text-stone-100'
    : 'bg-white/95 border-stone-200/90 text-stone-800';
  const dockBtnInactive = effectiveDarkUi
    ? 'bg-stone-800 text-stone-200 border-stone-700 hover:bg-stone-700'
    : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100';

  const uiMarginTop = Math.max(0, prefs.uiMarginTop ?? 0);
  const uiMarginBottom = Math.max(0, prefs.uiMarginBottom ?? 0);
  const uiMarginLeft = Math.max(0, prefs.uiMarginLeft ?? 0);
  const uiMarginRight = Math.max(0, prefs.uiMarginRight ?? 0);

  const headerSafeStyle: React.CSSProperties | undefined =
    uiMarginTop > 0 || uiMarginLeft > 0 || uiMarginRight > 0
      ? {
          ...(uiMarginTop > 0
            ? { paddingTop: `calc(max(0.5rem, env(safe-area-inset-top)) + ${uiMarginTop}px)` }
            : {}),
          ...(uiMarginLeft > 0 ? { paddingLeft: `${uiMarginLeft + 10}px` } : {}),
          ...(uiMarginRight > 0 ? { paddingRight: `${uiMarginRight + 10}px` } : {}),
        }
      : undefined;

  const quickBarSafeStyle: React.CSSProperties | undefined =
    uiMarginLeft > 0 || uiMarginRight > 0
      ? {
          ...(uiMarginLeft > 0 ? { paddingLeft: `${uiMarginLeft + 10}px` } : {}),
          ...(uiMarginRight > 0 ? { paddingRight: `${uiMarginRight + 10}px` } : {}),
        }
      : undefined;

  const footerSafeStyle: React.CSSProperties | undefined =
    uiMarginBottom > 0 || uiMarginLeft > 0 || uiMarginRight > 0
      ? {
          ...(uiMarginBottom > 0
            ? {
                paddingBottom: `calc(max(0.5rem, env(safe-area-inset-bottom)) + ${uiMarginBottom}px)`,
              }
            : {}),
          ...(uiMarginLeft > 0 ? { paddingLeft: `${uiMarginLeft + 10}px` } : {}),
          ...(uiMarginRight > 0 ? { paddingRight: `${uiMarginRight + 10}px` } : {}),
        }
      : undefined;

  return (
    <div
      className={`h-dvh w-screen flex flex-col overflow-hidden ${
        effectiveDarkUi ? 'bg-stone-950 text-stone-100' : 'bg-stone-200 text-stone-900'
      }`}
    >
      {/* Compact Top Header (hidden in zen fullscreen) */}
      {!zenFullscreen && (
        <header
          style={headerSafeStyle}
          className="safe-top z-20 flex items-center justify-between gap-1.5 px-2 sm:px-4 py-2 bg-stone-900/95 text-stone-100 border-b border-stone-800 shrink-0 backdrop-blur-md"
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <img
              src="./favicon.svg"
              alt="墨跡臨摹"
              className="w-7 h-7 rounded-lg shadow-sm shrink-0"
            />
            <div className="min-w-0 hidden sm:block">
              <h1 className="text-sm font-semibold tracking-wide leading-tight truncate">
                墨跡臨摹
              </h1>
              <p className="text-[10px] text-stone-400 leading-tight hidden sm:block truncate">
                {isCoupletMode
                  ? couplet.layout === 'diamond'
                    ? '寫春聯 · 45° 斗方'
                    : couplet.layout === 'strip'
                      ? '寫春聯 · 四字直條'
                      : '寫春聯 · 三件套'
                  : isCardMode
                    ? `${card.kind === 'postcard' ? '明信片' : '手寫卡片'} · ${
                        CARD_SHAPES.find((s) => s.id === card.shape)?.label ?? ''
                      } · ${card.activeSide === 'front' ? '正面' : '背面'}`
                    : trace.mode === 'overlay'
                      ? '臨摹疊字'
                      : trace.mode === 'split'
                        ? '分割對臨'
                        : '自由書寫'}
                {!isCoupletMode && !isCardMode && trace.mode !== 'free' && trace.title
                  ? ` · ${trace.title}`
                  : ''}
              </p>
            </div>

            {/* Mode Switcher: 臨摹練字 / 寫春聯 / 卡片明信片 */}
            <div className="ml-0.5 sm:ml-2 flex items-center bg-stone-800 p-0.5 rounded-xl border border-stone-700/80 shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchWorkspaceMode('practice')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  !isCoupletMode && !isCardMode
                    ? 'bg-stone-100 text-stone-900 shadow-xs'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                臨摹
              </button>
              <button
                type="button"
                onClick={() => handleSwitchWorkspaceMode('couplet')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1 ${
                  isCoupletMode
                    ? 'bg-red-700 text-amber-50 shadow-xs'
                    : 'text-stone-300 hover:text-amber-200'
                }`}
              >
                <Sparkles className="w-3 h-3 hidden sm:inline" />
                春聯
              </button>
              <button
                type="button"
                onClick={() => handleSwitchWorkspaceMode('card')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1 ${
                  isCardMode
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-stone-300 hover:text-emerald-200'
                }`}
              >
                <Mail className="w-3 h-3 hidden sm:inline" />
                卡片
              </button>
            </div>
          </div>

          {/* Center/Right Quick Actions */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={currentUndoStack.length === 0}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 disabled:opacity-30 transition"
              title="復原 (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={currentRedoStack.length === 0}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 disabled:opacity-30 transition"
              title="重做 (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-white/10 text-stone-200 transition"
              title={isFullscreen ? '退出全螢幕' : '全螢幕'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <div className="hidden sm:block w-px h-5 bg-stone-700 mx-0.5" />

            <button
              type="button"
              onClick={() => setModalState({ open: true, tab: 'gallery' })}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-white/10 text-stone-200 transition flex items-center gap-1.5 text-xs"
              title="作品集"
            >
              <ImageIcon className="w-4 h-4" />
              <span className="hidden md:inline">作品集</span>
              {artworks.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-600/80 text-[10px] font-mono">
                  {artworks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setModalState({ open: true, tab: 'share' })}
              className={`px-2 sm:px-3 py-1.5 rounded-xl text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-sm ${
                isCoupletMode
                  ? 'bg-red-700 hover:bg-red-600'
                  : isCardMode
                    ? 'bg-emerald-700 hover:bg-emerald-600'
                    : 'bg-amber-600 hover:bg-amber-500'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isCoupletMode
                  ? '分享春聯'
                  : isCardMode
                    ? card.kind === 'postcard'
                      ? '分享明信片'
                      : '分享卡片'
                    : '儲存'}
              </span>
            </button>

            <div
              ref={nawaHubSlotRef}
              id="nawa-hub-slot"
              className="inline-flex items-center shrink-0 ml-0.5"
            />
          </div>
        </header>
      )}

      {/* Prominent Quick Workspace Bar: Pan/Zoom Lock, Zoom, Font/Grid Size, Pagination */}
      {!zenFullscreen && (
        <div
          style={quickBarSafeStyle}
          className={`z-10 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 border-b text-xs shrink-0 overflow-x-auto ${
            effectiveDarkUi
              ? 'bg-stone-900/90 border-stone-800 text-stone-200'
              : 'bg-stone-100/95 border-stone-200/90 text-stone-700'
          }`}
        >
        {/* Left: Anti-accidental-touch Move/Zoom Lock Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setViewportUnlocked((v) => {
                const next = !v;
                if (next) setTraceLayoutMode(false);
                return next;
              })
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-semibold border transition ${
              viewportUnlocked
                ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-xs'
                : effectiveDarkUi
                  ? 'bg-stone-800 text-stone-200 border-stone-700 hover:bg-stone-700'
                  : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
            }`}
            title="解鎖後可用單指拖曳移動與雙指縮放畫布，鎖定時可防止手掌誤觸"
          >
            {viewportUnlocked ? (
              <>
                <Hand className="w-3.5 h-3.5" />
                <span>移動中</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>書寫鎖定</span>
              </>
            )}
          </button>

          {/* Prominent Font / Grid Size Controls (Practice Mode) */}
          {!isCoupletMode && !isCardMode && (
            <div
              className={`flex items-center rounded-xl border overflow-hidden ${
                effectiveDarkUi
                  ? 'bg-stone-800 border-stone-700'
                  : 'bg-white border-stone-300'
              }`}
            >
              <button
                type="button"
                onClick={() => adjustGridFontSize(-8)}
                className="px-2 py-1 hover:bg-amber-500/15 font-semibold transition flex items-center gap-0.5"
                title="縮小字格與字體"
              >
                <span>字</span>
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-1.5 text-[11px] font-mono opacity-75">
                {paper.gridSize}
              </span>
              <button
                type="button"
                onClick={() => adjustGridFontSize(8)}
                className="px-2 py-1 hover:bg-amber-500/15 font-semibold transition flex items-center gap-0.5"
                title="放大字格與字體"
              >
                <span>字</span>
                <Plus className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Quick Free-Position Trace Layout Controls (Practice & Card Modes) */}
          {!isCoupletMode && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleOpenTraceBlocksPanel}
                className={`flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                  activePanel === 'text' && textDrawerTab === 'blocks'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : effectiveDarkUi
                      ? 'bg-stone-800 text-stone-200 border-stone-700 hover:bg-stone-700'
                      : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
                title="新增或編輯標題、內文、署名自由臨摹區塊"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>自由排版</span>
                {activeScopedBlocksCount > 0 && (
                  <span className="px-1 rounded-full bg-amber-500 text-stone-950 text-[9px] font-mono">
                    {activeScopedBlocksCount}
                  </span>
                )}
              </button>

              {(activeScopedBlocksCount > 0 || traceLayoutMode) && (
                <button
                  type="button"
                  onClick={() => handleToggleTraceLayoutMode()}
                  className={`flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                    traceLayoutMode
                      ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-xs'
                      : effectiveDarkUi
                        ? 'bg-stone-800 text-amber-300 border-amber-500/40 hover:bg-stone-700'
                        : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                  title="切換拖曳臨摹區塊位置模式（書寫時關閉以防誤拖）"
                >
                  {traceLayoutMode ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>完成位置</span>
                    </>
                  ) : (
                    <>
                      <Move className="w-3.5 h-3.5" />
                      <span>調整臨摹位置</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Prominent Canvas Zoom Controls */}
          <div
            className={`flex items-center rounded-xl border overflow-hidden ${
              effectiveDarkUi
                ? 'bg-stone-800 border-stone-700'
                : 'bg-white border-stone-300'
            }`}
          >
            <button
              type="button"
              onClick={() => adjustZoom(-0.2)}
              className="p-1.5 hover:bg-amber-500/15 transition"
              title="縮小畫布"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport(DEFAULT_VIEWPORT)}
              className="px-1.5 py-1 text-[11px] font-mono hover:bg-amber-500/15 transition"
              title="點擊重置為 100%"
            >
              {Math.round(viewport.zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.2)}
              className="p-1.5 hover:bg-amber-500/15 transition"
              title="放大畫布"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Spring Couplet Controls OR Paged/Scroll Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isCoupletMode ? (
            <>
              <div
                className={`flex items-center rounded-xl border overflow-hidden ${
                  effectiveDarkUi
                    ? 'bg-stone-800 border-stone-700'
                    : 'bg-white border-stone-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setCouplet((c) => ({ ...c, layout: 'diamond' }))
                  }
                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                    couplet.layout === 'diamond'
                      ? 'bg-red-700 text-amber-50'
                      : 'hover:bg-red-500/15'
                  }`}
                >
                  45° 斗方
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCouplet((c) => ({ ...c, layout: 'strip' }))
                  }
                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                    couplet.layout === 'strip'
                      ? 'bg-red-700 text-amber-50'
                      : 'hover:bg-red-500/15'
                  }`}
                >
                  四字直條
                </button>
                <button
                  type="button"
                  onClick={() => setCouplet((c) => ({ ...c, layout: 'set' }))}
                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                    couplet.layout === 'set'
                      ? 'bg-red-700 text-amber-50'
                      : 'hover:bg-red-500/15'
                  }`}
                >
                  三件套
                </button>
              </div>

              {couplet.layout === 'diamond' ? (
                <button
                  type="button"
                  onClick={() =>
                    setCouplet((c) => ({
                      ...c,
                      diamondRotated: !c.diamondRotated,
                    }))
                  }
                  className={`px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                    effectiveDarkUi
                      ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                      : 'bg-white border-stone-300 hover:bg-stone-50'
                  }`}
                  title="切換 45° 菱形或方正斗方"
                >
                  {couplet.diamondRotated ? '45° 菱形' : '方正 0°'}
                </button>
              ) : couplet.layout === 'set' ? (
                <div
                  className={`flex items-center rounded-xl border overflow-hidden ${
                    effectiveDarkUi
                      ? 'bg-stone-800 border-stone-700'
                      : 'bg-white border-stone-300'
                  }`}
                >
                  {(
                    [
                      { id: 'right', label: '上聯' },
                      { id: 'left', label: '下聯' },
                      { id: 'top', label: '橫批' },
                    ] as { id: CoupletPiece; label: string }[]
                  ).map((p) => {
                    const active = couplet.activePiece === p.id;
                    const hasStrokes = (coupletStrokes[p.id]?.length ?? 0) > 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setCouplet((c) => ({ ...c, activePiece: p.id }))
                        }
                        className={`px-2 py-1 text-[11px] font-semibold transition flex items-center gap-1 ${
                          active
                            ? 'bg-amber-600 text-white'
                            : 'hover:bg-amber-500/15'
                        }`}
                      >
                        <span>{p.label}</span>
                        {hasStrokes && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active ? 'bg-amber-100' : 'bg-red-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => togglePanel('couplet')}
                className={`px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                  activePanel === 'couplet'
                    ? 'bg-red-700 text-amber-50 border-red-700'
                    : effectiveDarkUi
                      ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                      : 'bg-white border-stone-300 hover:bg-stone-50'
                }`}
              >
                春聯字樣
              </button>
            </>
          ) : isCardMode ? (
            <>
              {/* Front / Back Quick Flip Switcher */}
              <div
                className={`flex items-center rounded-xl border overflow-hidden ${
                  effectiveDarkUi
                    ? 'bg-stone-800 border-stone-700'
                    : 'bg-white border-stone-300'
                }`}
              >
                {(
                  [
                    { id: 'front', label: '正面' },
                    { id: 'back', label: '背面' },
                  ] as { id: CardSide; label: string }[]
                ).map((s) => {
                  const active = card.activeSide === s.id;
                  const hasStrokes = (cardStrokes[s.id]?.length ?? 0) > 0;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setCard((c) => ({ ...c, activeSide: s.id }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold transition flex items-center gap-1 ${
                        active
                          ? 'bg-emerald-700 text-white'
                          : 'hover:bg-emerald-500/15'
                      }`}
                    >
                      <span>{s.label}</span>
                      {hasStrokes && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            active ? 'bg-emerald-200' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 1-Tap Flip Shortcut */}
              <button
                type="button"
                onClick={() =>
                  setCard((c) => ({
                    ...c,
                    activeSide: c.activeSide === 'front' ? 'back' : 'front',
                  }))
                }
                className={`p-1.5 rounded-xl border transition ${
                  effectiveDarkUi
                    ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                    : 'bg-white border-stone-300 hover:bg-stone-50'
                }`}
                title="翻面（切換正面 / 背面）"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>

              {/* Quick Shape Selector */}
              <select
                value={card.shape}
                onChange={(e) =>
                  setCard((c) => ({ ...c, shape: e.target.value as CardShape }))
                }
                className={`px-2 py-1 rounded-xl border text-[11px] font-semibold outline-none cursor-pointer ${
                  effectiveDarkUi
                    ? 'bg-stone-800 border-stone-700 text-stone-100'
                    : 'bg-white border-stone-300 text-stone-700'
                }`}
                title="快速切換卡片形狀"
              >
                {CARD_SHAPES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => togglePanel('card')}
                className={`px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                  activePanel === 'card'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : effectiveDarkUi
                      ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                      : 'bg-white border-stone-300 hover:bg-stone-50'
                }`}
              >
                卡片樣式
              </button>
            </>
          ) : (
            <>
              <div
                className={`flex items-center rounded-xl border overflow-hidden ${
                  effectiveDarkUi
                    ? 'bg-stone-800 border-stone-700'
                    : 'bg-white border-stone-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPaper((p) => ({ ...p, layoutMode: 'paged' }))}
                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                    (paper.layoutMode ?? 'paged') === 'paged'
                      ? 'bg-amber-600 text-white'
                      : 'hover:bg-amber-500/15'
                  }`}
                  title="分頁模式"
                >
                  分頁
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPaper((p) => ({
                      ...p,
                      layoutMode: 'scroll',
                      scrollLineCells: p.scrollLineCells ?? 5,
                      verticalOrder:
                        p.direction === 'vertical'
                          ? p.verticalOrder ?? 'ltr'
                          : p.verticalOrder,
                    }))
                  }
                  className={`px-2 py-1 text-[11px] font-semibold transition ${
                    paper.layoutMode === 'scroll'
                      ? 'bg-amber-600 text-white'
                      : 'hover:bg-amber-500/15'
                  }`}
                  title="連續無限捲動模式"
                >
                  捲軸
                </button>
              </div>

              {paper.layoutMode === 'scroll' ? (
                <>
                  <div
                    className={`flex items-center rounded-xl border overflow-hidden ${
                      effectiveDarkUi
                        ? 'bg-stone-800 border-stone-700'
                        : 'bg-white border-stone-300'
                    }`}
                    title="每行/列字數"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPaper((p) => ({
                          ...p,
                          autoWrapInMargins: false,
                          scrollLineCells: Math.max(3, (p.scrollLineCells ?? 5) - 1),
                        }))
                      }
                      className="px-1.5 py-1 hover:bg-amber-500/15 transition"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPaper((p) => ({
                          ...p,
                          autoWrapInMargins: !(p.autoWrapInMargins !== false),
                        }))
                      }
                      className="px-1.5 text-[11px] font-mono hover:bg-amber-500/15 transition"
                      title="點擊切換頁邊內自動換行 / 固定每行字數"
                    >
                      {paper.autoWrapInMargins !== false
                        ? '自動換行'
                        : `${paper.scrollLineCells ?? 5}字/行`}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPaper((p) => ({
                          ...p,
                          autoWrapInMargins: false,
                          scrollLineCells: Math.min(16, (p.scrollLineCells ?? 5) + 1),
                        }))
                      }
                      className="px-1.5 py-1 hover:bg-amber-500/15 transition"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  {(Math.abs(scrollPos.x) > 4 || Math.abs(scrollPos.y) > 4) && (
                    <button
                      type="button"
                      onClick={() => setScrollPos({ x: 0, y: 0 })}
                      className={`px-2 py-1 rounded-xl border text-[11px] font-semibold transition ${
                        effectiveDarkUi
                          ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                          : 'bg-white border-stone-300 hover:bg-stone-50'
                      }`}
                      title="捲回起點"
                    >
                      回起點
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div
                    className={`flex items-center rounded-xl border overflow-hidden ${
                      effectiveDarkUi
                        ? 'bg-stone-800 border-stone-700'
                        : 'bg-white border-stone-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePageStep(-1)}
                      disabled={pageIndex <= 0}
                      className="p-1.5 hover:bg-amber-500/15 disabled:opacity-30 transition"
                      title="上一頁 (PageUp)"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 text-[11px] font-mono">
                      {pageIndex + 1} / {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePageStep(1)}
                      disabled={pageIndex >= totalPages - 1}
                      className="p-1.5 hover:bg-amber-500/15 disabled:opacity-30 transition"
                      title="下一頁 (PageDown)"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddPage}
                    className={`p-1.5 rounded-xl border transition ${
                      effectiveDarkUi
                        ? 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                        : 'bg-white border-stone-300 hover:bg-stone-50'
                    }`}
                    title="新增空白頁"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {/* Main Workspace: Optional Split Reference + Dual-Layer Ink Canvas */}
      <main className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {zenFullscreen && (
          <button
            type="button"
            onClick={() => setZenFullscreen(false)}
            style={
              uiMarginTop > 0 || uiMarginRight > 0
                ? { top: `${12 + uiMarginTop}px`, right: `${12 + uiMarginRight}px` }
                : undefined
            }
            className="fixed top-3 right-3 z-50 px-3 py-1.5 rounded-full bg-stone-900/80 text-stone-100 hover:bg-stone-900 text-xs font-semibold flex items-center gap-1.5 shadow-lg backdrop-blur-md border border-white/15"
            title="退出全螢幕"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            退出全螢幕
          </button>
        )}

        {!isCoupletMode && !isCardMode && effectiveTrace.mode === 'split' && (
          <SplitReferencePane
            trace={effectiveTrace}
            paper={paper}
            displayText={displayText}
          />
        )}

        <CanvasStage
          workspaceMode={workspaceMode}
          couplet={couplet}
          card={card}
          brush={brush}
          paper={paper}
          trace={effectiveTrace}
          displayText={displayText}
          pageIndex={pageIndex}
          totalPages={totalPages}
          scrollPos={scrollPos}
          strokes={currentStrokes}
          viewport={viewport}
          viewportUnlocked={viewportUnlocked}
          allowStylusWriteInPanMode={prefs.allowStylusWriteInPanMode ?? true}
          stylusButtonAction={prefs.stylusButtonAction}
          wheelBehavior={prefs.wheelBehavior}
          bgRevision={bgRevision}
          traceLayoutMode={traceLayoutMode}
          selectedTraceBlockId={selectedTraceBlockId}
          gridFitFrameRect={gridFitMetrics.frameRect}
          onViewportChange={setViewport}
          onScrollPosChange={setScrollPos}
          onPageStep={handlePageStep}
          onCommitStroke={handleCommitStroke}
          onDeleteStrokes={handleDeleteStrokes}
          onUndo={handleUndo}
          onSizeChange={setStageSize}
          onSelectTraceBlock={setSelectedTraceBlockId}
          onMoveTraceBlock={handleMoveTraceBlock}
        />

        {/* Floating Banner when in Move / Layout Mode for Free-Position Trace Blocks */}
        {traceLayoutMode && !isCoupletMode && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-900/92 text-amber-50 border border-amber-400/60 shadow-xl backdrop-blur-md text-xs">
            <Move className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-medium whitespace-nowrap">
              拖曳調整臨摹位置中（暫停書寫）
            </span>
            <button
              type="button"
              onClick={handleOpenTraceBlocksPanel}
              className="px-2 py-0.5 rounded-full bg-stone-700 hover:bg-stone-600 text-stone-100 text-[11px] font-semibold transition shrink-0"
            >
              編輯區塊
            </button>
            <button
              type="button"
              onClick={() => handleToggleTraceLayoutMode(false)}
              className="px-2.5 py-0.5 rounded-full bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold transition shrink-0 flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              完成位置
            </button>
          </div>
        )}

        {/* Floating Eraser Sub-mode Pill when Eraser is Active */}
        {brush.type === 'eraser' && !activePanel && (
          <div className="absolute bottom-7 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 p-1 rounded-2xl bg-stone-900/92 text-stone-100 border border-stone-700/80 shadow-xl backdrop-blur-md">
            {(
              [
                { id: 'stroke', label: '筆畫刪除' },
                { id: 'lasso', label: '圈選刪除' },
                { id: 'pixel', label: '局部擦除' },
              ] as { id: EraserMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBrush((b) => ({ ...b, eraserMode: m.id }))}
                className={`px-2.5 sm:px-3 py-1 rounded-xl text-xs font-semibold transition ${
                  (brush.eraserMode || 'stroke') === m.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
            <div className="w-px h-4 bg-stone-700 mx-0.5" />
            <button
              type="button"
              onClick={restoreLastDrawingBrush}
              className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-amber-200 transition flex items-center gap-1 shrink-0"
              title={`切回上次選用的畫筆：${lastDrawingBrushMeta.label}`}
            >
              <PenTool className="w-3 h-3" />
              <span>回{lastDrawingBrushMeta.shortLabel}</span>
            </button>
          </div>
        )}

        {/* Slide-over (Desktop) / Bottom Sheet (Mobile) Settings Drawer */}
        {activePanel && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/25 md:bg-transparent"
              onClick={() => setActivePanel(null)}
            />
            <section
              className={`fixed md:absolute z-40 bottom-0 left-0 right-0 md:left-auto md:top-3 md:bottom-3 md:right-3 md:w-[360px]
                max-h-[80dvh] md:max-h-none backdrop-blur-xl rounded-t-3xl md:rounded-2xl shadow-2xl border
                flex flex-col overflow-hidden ${
                  activePanel === 'settings' && effectiveDarkUi
                    ? 'bg-stone-900/97 border-stone-700 text-stone-100'
                    : 'bg-white/97 border-stone-200/90 text-stone-900'
                }`}
            >
              {/* Drag handle on mobile */}
              <div className="flex justify-center pt-2 pb-0.5 md:hidden">
                <div className="w-10 h-1 rounded-full bg-stone-400/60" />
              </div>

              <div
                className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
                  activePanel === 'settings' && effectiveDarkUi
                    ? 'border-stone-800'
                    : 'border-stone-200/80'
                }`}
              >
                <h2 className="text-sm font-bold">
                  {activePanel === 'brush'
                    ? '筆刷、金蔥銀漆與壓感'
                    : activePanel === 'paper'
                      ? isCoupletMode
                        ? '春聯紙材與自訂背景'
                        : isCardMode
                          ? '卡片紙材與照片封面'
                          : '紙張、格線與排版'
                      : activePanel === 'couplet'
                        ? '寫春聯版式與字樣'
                        : activePanel === 'card'
                          ? '卡片、明信片與造型設計'
                          : activePanel === 'text'
                            ? '字帖、自由排版與多字體'
                            : '設定'}
                </h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="p-1.5 rounded-full hover:bg-stone-500/15 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                style={
                  uiMarginBottom > 0
                    ? {
                        paddingBottom: `calc(max(1rem, env(safe-area-inset-bottom)) + ${uiMarginBottom}px)`,
                      }
                    : undefined
                }
                className="flex-1 overflow-y-auto p-4 safe-bottom"
              >
                {activePanel === 'brush' && (
                  <BrushDrawer
                    brush={brush}
                    isDarkPaper={currentPaperIsDark}
                    lastDrawingBrushType={displayDrawingBrush.type}
                    onReturnToDrawingBrush={restoreLastDrawingBrush}
                    onChange={handleBrushChange}
                  />
                )}
                {activePanel === 'paper' && (
                  <PaperDrawer
                    workspaceMode={workspaceMode}
                    paper={paper}
                    customBgPreviewUrl={customBgPreviewUrl}
                    onChange={setPaper}
                    onPaperThemeHint={applyPaperContrastSwitch}
                    onUploadCustomBg={handleUploadCustomBg}
                    onClearCustomBg={handleClearCustomBg}
                  />
                )}
                {activePanel === 'couplet' && (
                  <CoupletDrawer
                    couplet={couplet}
                    paper={paper}
                    strokeCounts={{
                      diamond: coupletStrokes.diamond.length,
                      strip: coupletStrokes.strip.length,
                      right: coupletStrokes.right.length,
                      left: coupletStrokes.left.length,
                      top: coupletStrokes.top.length,
                    }}
                    onChangeCouplet={setCouplet}
                    onChangePaper={setPaper}
                    onOpenPaperDrawer={() => setActivePanel('paper')}
                  />
                )}
                {activePanel === 'card' && (
                  <CardDrawer
                    card={card}
                    paper={paper}
                    strokeCounts={{
                      front: cardStrokes.front.length,
                      back: cardStrokes.back.length,
                    }}
                    onChangeCard={setCard}
                    onChangePaper={setPaper}
                    onOpenPaperDrawer={() => setActivePanel('paper')}
                  />
                )}
                {activePanel === 'text' && (
                  <TextFontDrawer
                    workspaceMode={workspaceMode}
                    card={card}
                    trace={effectiveTrace}
                    paper={paper}
                    customFonts={customFonts}
                    gridFitMetrics={gridFitMetrics}
                    traceLayoutMode={traceLayoutMode}
                    selectedBlockId={selectedTraceBlockId}
                    activeSubTab={textDrawerTab}
                    onChangeSubTab={setTextDrawerTab}
                    onChangeTrace={setTrace}
                    onChangePaper={setPaper}
                    onChangeCard={setCard}
                    onToggleTraceLayoutMode={handleToggleTraceLayoutMode}
                    onSelectBlock={setSelectedTraceBlockId}
                    onSnapClassicToGrid={handleSnapClassicToGrid}
                    onImportFontFile={handleImportFontFile}
                    onAddSystemFont={handleAddSystemFont}
                    onDeleteCustomFont={handleDeleteCustomFont}
                    onToast={showToast}
                  />
                )}
                {activePanel === 'settings' && (
                  <SettingsDrawer
                    prefs={prefs}
                    brush={brush}
                    isDarkUi={effectiveDarkUi}
                    canInstallPwa={Boolean(installPrompt)}
                    isStandalone={isStandalone}
                    onChangePrefs={setPrefs}
                    onChangeBrush={handleBrushChange}
                    onInstallPwa={handleInstallPwa}
                    onResetViewport={() => {
                      setViewport(DEFAULT_VIEWPORT);
                      showToast('已重置畫布縮放與位置');
                    }}
                  />
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Backdrop to dismiss Clear Quick Menu */}
      {clearMenuOpen && (
        <div
          className="fixed inset-0 z-25"
          onClick={() => setClearMenuOpen(false)}
        />
      )}

      {/* Mobile-Friendly Bottom Control Dock */}
      <footer
        style={footerSafeStyle}
        className={`safe-bottom relative z-30 backdrop-blur-md border-t px-2.5 sm:px-3 py-2 shrink-0 ${dockBg}`}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Quick Brush Status & Button (always shows remembered pen; tap while erasing to return immediately) */}
          <button
            type="button"
            onClick={handleBrushDockClick}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl text-xs font-semibold border transition ${
              activePanel === 'brush'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : brush.type !== 'eraser'
                  ? effectiveDarkUi
                    ? 'bg-stone-800 text-stone-100 border-amber-500/50 hover:bg-stone-700'
                    : 'bg-amber-50/70 text-stone-900 border-amber-400/80 hover:bg-amber-50'
                  : dockBtnInactive
            }`}
            title={
              brush.type === 'eraser'
                ? `點擊立即切回：${lastDrawingBrushMeta.label}`
                : `目前筆刷：${lastDrawingBrushMeta.label}（點擊開啟設定）`
            }
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/25 shrink-0"
              style={{ backgroundColor: displayDrawingBrush.color }}
            />
            <PenTool className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
            <span className="truncate">{lastDrawingBrushMeta.shortLabel}</span>
          </button>

          {/* Independent Quick Eraser Toggle (remembers full previous pen settings) */}
          <button
            type="button"
            onClick={quickToggleEraser}
            className={`px-2.5 py-2 rounded-2xl border transition shrink-0 flex items-center gap-1 text-xs font-semibold ${
              brush.type === 'eraser'
                ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-xs'
                : dockBtnInactive
            }`}
            title={
              brush.type === 'eraser'
                ? `再次點擊切回 ${lastDrawingBrushMeta.label}`
                : '切換獨立橡皮擦（保留原本筆刷設定）'
            }
          >
            <Eraser className="w-4 h-4" />
            <span className="hidden sm:inline">
              {brush.type === 'eraser'
                ? brush.eraserMode === 'lasso'
                  ? '圈選刪'
                  : brush.eraserMode === 'pixel'
                    ? '局部擦'
                    : '筆畫擦'
                : '橡皮擦'}
            </span>
          </button>

          {/* Paper & Grid Button */}
          <button
            type="button"
            onClick={() => togglePanel('paper')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl text-xs font-semibold border transition ${
              activePanel === 'paper'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : dockBtnInactive
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isCoupletMode || isCardMode
                ? paper.material === 'custom'
                  ? '自訂紙面'
                  : (PAPER_MATERIALS.find((m) => m.id === paper.material)?.label ?? '紙張')
                : (GRID_TYPES.find((g) => g.id === paper.gridType)?.label ?? '紙格')}
            </span>
          </button>

          {/* Text / Couplet / Card Button */}
          {isCoupletMode ? (
            <button
              type="button"
              onClick={() => togglePanel('couplet')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl text-xs font-semibold border transition ${
                activePanel === 'couplet'
                  ? 'bg-red-700 text-amber-50 border-red-700 shadow-sm'
                  : dockBtnInactive
              }`}
            >
              <ScrollText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">春聯</span>
            </button>
          ) : isCardMode ? (
            <button
              type="button"
              onClick={() => togglePanel('card')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl text-xs font-semibold border transition ${
                activePanel === 'card'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                  : dockBtnInactive
              }`}
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">卡片</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                togglePanel('text');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl text-xs font-semibold border transition ${
                activePanel === 'text'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                  : dockBtnInactive
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">字帖</span>
            </button>
          )}

          {/* Clear / Delete Quick Menu Button (Grouped in Bottom Quick Dock: Current Page + Multi-page Reset) */}
          <div className="relative shrink-0">
            {clearMenuOpen && (
              <div
                className={`absolute bottom-full right-0 mb-2 w-56 rounded-2xl border shadow-2xl p-1.5 space-y-1 backdrop-blur-xl z-40 ${
                  effectiveDarkUi
                    ? 'bg-stone-900/98 border-stone-700 text-stone-100'
                    : 'bg-white/98 border-stone-200 text-stone-800'
                }`}
              >
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={currentStrokes.length === 0}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold transition disabled:opacity-35 ${
                    effectiveDarkUi
                      ? 'hover:bg-red-950/70 text-red-300'
                      : 'hover:bg-red-50 text-red-600'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <div className="min-w-0">
                    <div>
                      {isCoupletMode
                        ? '刪除目前春聯筆跡'
                        : isCardMode
                          ? `刪除卡片${card.activeSide === 'front' ? '正面' : '背面'}筆跡`
                          : '刪除整頁筆跡'}
                    </div>
                    <div className="text-[10px] opacity-70 font-normal">
                      {isCoupletMode
                        ? '僅清空目前這張春聯'
                        : isCardMode
                          ? `僅清空目前${card.activeSide === 'front' ? '正面' : '背面'}`
                          : paper.layoutMode === 'scroll'
                            ? '清空捲軸上的所有筆跡'
                            : `僅清空第 ${safePageIndex + 1} 頁`}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleClearAllPages}
                  disabled={!canClearAnything}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-semibold transition disabled:opacity-35 ${
                    effectiveDarkUi
                      ? 'hover:bg-red-900/70 text-amber-300'
                      : 'hover:bg-amber-50 text-amber-800'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <div className="min-w-0">
                    <div>
                      {isCoupletMode
                        ? '清空整套春聯重開'
                        : isCardMode
                          ? '清空正反兩面重開'
                          : '多頁全部清除重開'}
                    </div>
                    <div className="text-[10px] opacity-70 font-normal">
                      {isCoupletMode
                        ? '清除斗方與三件套所有筆跡'
                        : isCardMode
                          ? '清除卡片正面與背面所有筆跡'
                          : `清空全部 ${totalPages} 頁並重設回第 1 頁`}
                    </div>
                  </div>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setActivePanel(null);
                setClearMenuOpen((v) => !v);
              }}
              disabled={!canClearAnything}
              className={`px-2.5 py-2 rounded-2xl border transition flex items-center gap-1 text-xs font-semibold disabled:opacity-35 ${
                clearMenuOpen
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : effectiveDarkUi
                    ? 'bg-stone-800 text-red-300 border-stone-700 hover:bg-red-950/60 hover:border-red-800'
                    : 'bg-stone-50 text-red-600 border-stone-200 hover:bg-red-50 hover:border-red-300'
              }`}
              title="清除選單（刪除整頁筆跡 / 多頁全部清除重開）"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">清除</span>
            </button>
          </div>

          {/* Mobile-style Settings Button */}
          <button
            type="button"
            onClick={() => togglePanel('settings')}
            className={`p-2 sm:px-3 sm:py-2 rounded-2xl border transition shrink-0 flex items-center gap-1 text-xs font-semibold ${
              activePanel === 'settings'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : dockBtnInactive
            }`}
            title="詳細設定"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">設定</span>
          </button>
        </div>
      </footer>

      {/* Save / Share / Gallery Modal */}
      <GalleryShareModal
        open={modalState.open}
        initialTab={modalState.tab}
        isCoupletMode={isCoupletMode}
        isCoupletSet={isCoupletMode && couplet.layout === 'set'}
        isCardMode={isCardMode}
        isPostcard={card.kind === 'postcard'}
        isScrollMode={!isCoupletMode && !isCardMode && paper.layoutMode === 'scroll'}
        customFonts={customFonts}
        onClose={() => setModalState((m) => ({ ...m, open: false }))}
        artworks={artworks}
        defaultTitle={
          isCoupletMode
            ? couplet.layout === 'diamond'
              ? `春聯斗方_${couplet.diamondText || '福'}`
              : couplet.layout === 'strip'
                ? `直條春聯_${couplet.stripText || '恭賀新喜'}`
                : `新春春聯_${couplet.topText || '迎春接福'}`
            : isCardMode
              ? `${card.kind === 'postcard' ? '明信片' : '手寫卡片'}_${
                  card.frontText.trim().slice(0, 8) ||
                  (CARD_SHAPES.find((s) => s.id === card.shape)?.shortLabel ?? '卡片')
                }`
              : trace.title || '墨跡作品'
        }
        onGeneratePreview={handleGeneratePreview}
        onSaveArtwork={handleSaveArtwork}
        onDeleteArtwork={handleDeleteArtwork}
        onToast={showToast}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div
          style={uiMarginBottom > 0 ? { bottom: `${80 + uiMarginBottom}px` } : undefined}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-60 px-4 py-2 rounded-full bg-stone-900/90 text-amber-50 text-xs font-medium shadow-lg backdrop-blur-md border border-white/10"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
