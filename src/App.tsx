import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Eraser,
  Grid3X3,
  Image as ImageIcon,
  PenTool,
  Redo2,
  RotateCcw,
  Share2,
  Undo2,
  X,
} from 'lucide-react';
import { BrushDrawer } from './components/BrushDrawer';
import { CanvasStage } from './components/CanvasStage';
import { GalleryShareModal } from './components/GalleryShareModal';
import { PaperDrawer } from './components/PaperDrawer';
import { SplitReferencePane } from './components/SplitReferencePane';
import { TextFontDrawer } from './components/TextFontDrawer';
import {
  BRUSH_PRESETS,
  DEFAULT_BRUSH,
  DEFAULT_PAPER,
  DEFAULT_TRACE,
  GRID_TYPES,
  PAPER_MATERIALS,
} from './data/presets';
import type {
  ArtworkItem,
  BrushSettings,
  ExportOptions,
  PaperSettings,
  StrokeRecord,
  TraceSettings,
} from './types';
import { convertScript } from './utils/converter';
import { createThumbnail, renderCompositeCanvas } from './utils/exportArtwork';
import {
  deleteArtwork,
  listArtworks,
  loadPersistedSettings,
  saveArtwork,
  savePersistedSettings,
} from './utils/storage';

type ActivePanel = 'brush' | 'paper' | 'text' | null;

export function App() {
  const initialSettings = useMemo(() => loadPersistedSettings(), []);

  const [brush, setBrush] = useState<BrushSettings>(() => ({
    ...DEFAULT_BRUSH,
    ...initialSettings?.brush,
  }));
  const [paper, setPaper] = useState<PaperSettings>(() => ({
    ...DEFAULT_PAPER,
    ...initialSettings?.paper,
  }));
  const [trace, setTrace] = useState<TraceSettings>(() => ({
    ...DEFAULT_TRACE,
    ...initialSettings?.trace,
  }));

  const [strokes, setStrokes] = useState<StrokeRecord[]>([]);
  const [redoStack, setRedoStack] = useState<StrokeRecord[]>([]);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [modalState, setModalState] = useState<{
    open: boolean;
    tab: 'share' | 'gallery';
  }>({ open: false, tab: 'share' });
  const [artworks, setArtworks] = useState<ArtworkItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const stageSizeRef = useRef({ width: 900, height: 650 });
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist user preferences automatically
  useEffect(() => {
    savePersistedSettings({ brush, paper, trace });
  }, [brush, paper, trace]);

  // Load saved artworks from IndexedDB
  useEffect(() => {
    listArtworks()
      .then(setArtworks)
      .catch(() => {});
  }, []);

  // Converted display text (Original / Traditional TW / Simplified CN)
  const displayText = useMemo(
    () => convertScript(trace.text, trace.conversion),
    [trace.text, trace.conversion]
  );

  const handleCommitStroke = useCallback((stroke: StrokeRecord) => {
    setStrokes((prev) => [...prev, stroke]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setStrokes((s) => [...s, next]);
      return prev.slice(0, -1);
    });
  }, []);

  const handleClear = useCallback(() => {
    if (strokes.length === 0) return;
    if (window.confirm('確定要清空目前畫布上的所有筆跡嗎？')) {
      setStrokes([]);
      setRedoStack([]);
      showToast('已清空畫布');
    }
  }, [strokes.length, showToast]);

  // Keyboard shortcuts (Ctrl/Cmd + Z, Ctrl/Cmd + Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Smart color hint when switching between dark slate paper and light papers
  const handlePaperThemeHint = useCallback((isDark: boolean) => {
    if (isDark) {
      setBrush((b) =>
        b.color.toLowerCase() === '#1c1917' ? { ...b, color: '#c89b3c' } : b
      );
      setTrace((t) =>
        t.color.toLowerCase() === '#78716c' ? { ...t, color: '#e7e5e4' } : t
      );
    } else {
      setBrush((b) =>
        b.color.toLowerCase() === '#f5f5f4' ? { ...b, color: '#1c1917' } : b
      );
      setTrace((t) =>
        t.color.toLowerCase() === '#e7e5e4' ? { ...t, color: '#78716c' } : t
      );
    }
  }, []);

  const handleGeneratePreview = useCallback(
    (options: ExportOptions): string | null => {
      const { width, height } = stageSizeRef.current;
      if (width <= 0 || height <= 0) return null;
      const canvas = renderCompositeCanvas(
        width,
        height,
        paper,
        trace,
        displayText,
        strokes,
        options
      );
      return canvas.toDataURL('image/png');
    },
    [paper, trace, displayText, strokes]
  );

  const handleSaveArtwork = useCallback(
    async (title: string, options: ExportOptions) => {
      const { width, height } = stageSizeRef.current;
      const canvas = renderCompositeCanvas(
        width,
        height,
        paper,
        trace,
        displayText,
        strokes,
        options
      );
      const dataUrl = canvas.toDataURL('image/png');
      const thumbnailUrl = createThumbnail(canvas);

      const brushMeta = BRUSH_PRESETS.find((b) => b.type === brush.type);
      const paperMeta = PAPER_MATERIALS.find((p) => p.id === paper.material);
      const gridMeta = GRID_TYPES.find((g) => g.id === paper.gridType);

      const item: ArtworkItem = {
        id: crypto.randomUUID(),
        title,
        createdAt: Date.now(),
        dataUrl,
        thumbnailUrl,
        meta: {
          brushName: brushMeta?.shortLabel ?? brush.type,
          paperName: paperMeta?.label ?? paper.material,
          gridName: gridMeta?.label ?? paper.gridType,
          textSnippet: displayText.slice(0, 24),
          strokeCount: strokes.length,
        },
      };

      await saveArtwork(item);
      setArtworks((prev) => [item, ...prev]);
    },
    [brush.type, paper, trace, displayText, strokes]
  );

  const handleDeleteArtwork = useCallback(
    async (id: string) => {
      await deleteArtwork(id);
      setArtworks((prev) => prev.filter((a) => a.id !== id));
      showToast('已刪除作品');
    },
    [showToast]
  );

  const activeBrushMeta =
    BRUSH_PRESETS.find((b) => b.type === brush.type) ?? BRUSH_PRESETS[0];

  const togglePanel = (panel: ActivePanel) => {
    setActivePanel((cur) => (cur === panel ? null : panel));
  };

  const quickToggleEraser = () => {
    if (brush.type === 'eraser') {
      setBrush((b) => ({ ...b, type: 'fude', size: 22 }));
    } else {
      setBrush((b) => ({ ...b, type: 'eraser', size: 24 }));
    }
  };

  return (
    <div className="h-dvh w-screen flex flex-col bg-stone-200 text-stone-900 overflow-hidden">
      {/* Compact Top Header */}
      <header className="safe-top z-20 flex items-center justify-between px-3 sm:px-4 py-2 bg-stone-900/95 text-stone-100 border-b border-stone-800 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-red-700 flex items-center justify-center text-white font-serif font-bold text-sm shadow-sm shrink-0">
            墨
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold tracking-wide leading-tight truncate">
              墨跡臨摹
            </h1>
            <p className="text-[10px] text-stone-400 leading-tight hidden sm:block">
              Trace Ink · {trace.mode === 'overlay' ? '臨摹疊字' : trace.mode === 'split' ? '分割對臨' : '自由書寫'}
              {trace.mode !== 'free' && trace.title ? ` · ${trace.title}` : ''}
            </p>
          </div>
        </div>

        {/* Center/Right Quick Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="p-2 rounded-xl hover:bg-white/10 disabled:opacity-30 transition"
            title="復原 (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-2 rounded-xl hover:bg-white/10 disabled:opacity-30 transition"
            title="重做 (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={strokes.length === 0}
            className="p-2 rounded-xl hover:bg-red-500/20 text-stone-300 hover:text-red-300 disabled:opacity-30 transition"
            title="清空畫布"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-stone-700 mx-0.5 sm:mx-1" />

          <button
            type="button"
            onClick={() => setModalState({ open: true, tab: 'gallery' })}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-white/10 text-stone-200 transition flex items-center gap-1.5 text-xs"
            title="作品集"
          >
            <ImageIcon className="w-4 h-4" />
            <span className="hidden sm:inline">作品集</span>
            {artworks.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-600/80 text-[10px] font-mono">
                {artworks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setModalState({ open: true, tab: 'share' })}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>儲存分享</span>
          </button>
        </div>
      </header>

      {/* Main Workspace: Optional Split Reference + Dual-Layer Ink Canvas */}
      <main className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {trace.mode === 'split' && (
          <SplitReferencePane
            trace={trace}
            paper={paper}
            displayText={displayText}
          />
        )}

        <CanvasStage
          brush={brush}
          paper={paper}
          trace={trace}
          displayText={displayText}
          strokes={strokes}
          onCommitStroke={handleCommitStroke}
          onSizeChange={(s) => {
            stageSizeRef.current = s;
          }}
        />

        {/* Slide-over (Desktop) / Bottom Sheet (Mobile) Settings Drawer */}
        {activePanel && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/25 md:bg-transparent"
              onClick={() => setActivePanel(null)}
            />
            <section
              className="fixed md:absolute z-40 bottom-0 left-0 right-0 md:left-auto md:top-3 md:bottom-3 md:right-3 md:w-[350px]
                max-h-[78dvh] md:max-h-none bg-white/97 backdrop-blur-xl rounded-t-3xl md:rounded-2xl shadow-2xl border border-stone-200/90
                flex flex-col overflow-hidden"
            >
              {/* Drag handle on mobile */}
              <div className="flex justify-center pt-2 pb-0.5 md:hidden">
                <div className="w-10 h-1 rounded-full bg-stone-300" />
              </div>

              <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200/80 shrink-0">
                <h2 className="text-sm font-bold text-stone-800">
                  {activePanel === 'brush'
                    ? '筆刷與壓感設定'
                    : activePanel === 'paper'
                      ? '紙張材質與格線'
                      : '字帖、經典與多字體'}
                </h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 safe-bottom">
                {activePanel === 'brush' && (
                  <BrushDrawer brush={brush} onChange={setBrush} />
                )}
                {activePanel === 'paper' && (
                  <PaperDrawer
                    paper={paper}
                    onChange={setPaper}
                    onPaperThemeHint={handlePaperThemeHint}
                  />
                )}
                {activePanel === 'text' && (
                  <TextFontDrawer
                    trace={trace}
                    paper={paper}
                    onChangeTrace={setTrace}
                    onChangePaper={setPaper}
                  />
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Mobile-Friendly Bottom Control Dock */}
      <footer className="safe-bottom z-20 bg-white/95 backdrop-blur-md border-t border-stone-200/90 px-3 py-2 shrink-0">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          {/* Quick Brush Status & Button */}
          <button
            type="button"
            onClick={() => togglePanel('brush')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-2xl text-xs font-semibold border transition ${
              activePanel === 'brush'
                ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm'
                : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
            }`}
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
              style={{
                backgroundColor:
                  brush.type === 'eraser' ? '#f5f5f4' : brush.color,
              }}
            />
            <PenTool className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{activeBrushMeta.shortLabel}</span>
          </button>

          {/* Quick Eraser Toggle */}
          <button
            type="button"
            onClick={quickToggleEraser}
            className={`p-2.5 rounded-2xl border transition shrink-0 ${
              brush.type === 'eraser'
                ? 'bg-amber-100 text-amber-900 border-amber-400'
                : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
            }`}
            title="快速切換橡皮擦"
          >
            <Eraser className="w-4 h-4" />
          </button>

          {/* Paper & Grid Button */}
          <button
            type="button"
            onClick={() => togglePanel('paper')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-2xl text-xs font-semibold border transition ${
              activePanel === 'paper'
                ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm'
                : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {GRID_TYPES.find((g) => g.id === paper.gridType)?.label ?? '紙格'}
            </span>
          </button>

          {/* Text, Classics & Fonts Button */}
          <button
            type="button"
            onClick={() => togglePanel('text')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-2xl text-xs font-semibold border transition ${
              activePanel === 'text'
                ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm'
                : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">字帖・字體</span>
          </button>
        </div>
      </footer>

      {/* Save / Share / Gallery Modal */}
      <GalleryShareModal
        open={modalState.open}
        initialTab={modalState.tab}
        onClose={() => setModalState((m) => ({ ...m, open: false }))}
        artworks={artworks}
        defaultTitle={trace.title || '墨跡作品'}
        onGeneratePreview={handleGeneratePreview}
        onSaveArtwork={handleSaveArtwork}
        onDeleteArtwork={handleDeleteArtwork}
        onToast={showToast}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-60 px-4 py-2 rounded-full bg-stone-900/90 text-amber-50 text-xs font-medium shadow-lg backdrop-blur-md animate-fade-in">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
