import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Grid3X3,
  Languages,
  LayoutGrid,
  Lock,
  Monitor,
  Move,
  MoveHorizontal,
  MoveVertical,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import {
  CLASSIC_CATEGORY_LABELS,
  CLASSIC_WORKS,
  type ClassicCategory,
  type ClassicWork,
} from '../data/classics';
import { getFontOptionById, OPEN_SOURCE_FONTS } from '../data/fonts';
import { TRACE_COLORS } from '../data/presets';
import {
  createDefaultTraceBlock,
  getTraceRoleMeta,
  TRACE_BLOCK_ROLES,
  TRACE_LAYOUT_TEMPLATES,
  type TraceLayoutTemplate,
} from '../data/tracePresets';
import type {
  CardSettings,
  CustomFontRecord,
  PaperSettings,
  TraceBlock,
  TraceBlockAlign,
  TraceBlockRole,
  TraceMode,
  TraceSettings,
  WorkspaceMode,
} from '../types';
import {
  isBlockInScope,
  resolveCurrentTraceScope,
  type GridFitMetrics,
} from '../utils/gridFit';

interface LocalFontData {
  family: string;
  fullName: string;
  postscriptName: string;
}

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFontData[]>;
  }
}

export type TextDrawerSubTab = 'text' | 'blocks' | 'classics' | 'fonts';

interface TextFontDrawerProps {
  workspaceMode?: WorkspaceMode;
  card?: CardSettings;
  trace: TraceSettings;
  paper: PaperSettings;
  customFonts: CustomFontRecord[];
  gridFitMetrics: GridFitMetrics;
  traceLayoutMode: boolean;
  selectedBlockId: string | null;
  activeSubTab: TextDrawerSubTab;
  onChangeSubTab: (tab: TextDrawerSubTab) => void;
  onChangeTrace: (next: TraceSettings) => void;
  onChangePaper: (next: PaperSettings) => void;
  onChangeCard?: (next: CardSettings) => void;
  onToggleTraceLayoutMode: (next?: boolean) => void;
  onSelectBlock: (id: string | null) => void;
  onSnapClassicToGrid: () => void;
  onImportFontFile: (file: File) => Promise<void>;
  onAddSystemFont: (familyName: string) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
  onToast?: (msg: string) => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export const TextFontDrawer: React.FC<TextFontDrawerProps> = ({
  workspaceMode = 'practice',
  card,
  trace,
  paper,
  customFonts,
  gridFitMetrics,
  traceLayoutMode,
  selectedBlockId,
  activeSubTab: subTab,
  onChangeSubTab: setSubTab,
  onChangeTrace,
  onChangePaper,
  onChangeCard,
  onToggleTraceLayoutMode,
  onSelectBlock,
  onSnapClassicToGrid,
  onImportFontFile,
  onAddSystemFont,
  onDeleteCustomFont,
  onToast,
}) => {
  const isCardMode = workspaceMode === 'card';
  const [classicCategory, setClassicCategory] =
    useState<ClassicCategory>('poetry');
  const [classicQuery, setClassicQuery] = useState('');
  const [expandedWorkIds, setExpandedWorkIds] = useState<Record<string, boolean>>({});

  // Local / System font states
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [systemFontNameInput, setSystemFontNameInput] = useState('');
  const [systemFontsList, setSystemFontsList] = useState<string[] | null>(null);
  const [systemFontQuery, setSystemFontQuery] = useState('');
  const [loadingSystemFonts, setLoadingSystemFonts] = useState(false);

  const hasLocalFontApi =
    typeof window !== 'undefined' && typeof window.queryLocalFonts === 'function';

  const activeScope = resolveCurrentTraceScope(
    workspaceMode,
    card?.activeSide ?? 'front'
  );
  const allBlocks = useMemo(() => trace.blocks ?? [], [trace.blocks]);
  const scopedBlocks = useMemo(
    () => allBlocks.filter((b) => isBlockInScope(b.scope, activeScope)),
    [allBlocks, activeScope]
  );

  const selectedBlock = useMemo(
    () =>
      scopedBlocks.find((b) => b.id === selectedBlockId) ??
      scopedBlocks[0] ??
      null,
    [scopedBlocks, selectedBlockId]
  );

  const autoFitGridEnabled = trace.autoFitGrid !== false;
  const showBlocks = trace.showBlocks !== false;
  const classicScaleDiffers =
    Math.abs(trace.fontScale - gridFitMetrics.recommendedFontScale) > 0.015;

  const updateBlocks = (updater: (prev: TraceBlock[]) => TraceBlock[]) => {
    const nextBlocks = updater(allBlocks);
    onChangeTrace({
      ...trace,
      blocks: nextBlocks,
      showBlocks: true,
    });
  };

  const updateBlock = (id: string, patch: Partial<TraceBlock>) => {
    updateBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const handleAddBlock = (role: TraceBlockRole) => {
    const sameRoleCount = scopedBlocks.filter((b) => b.role === role).length;
    const newBlock = createDefaultTraceBlock(role, {
      metrics: gridFitMetrics,
      scope: activeScope,
      preferredDirection: paper.direction,
      existingCount: sameRoleCount,
    });
    updateBlocks((prev) => [...prev, newBlock]);
    onSelectBlock(newBlock.id);
    onToast?.(`已新增「${newBlock.label}」區塊，可點擊調整臨摹位置拖曳`);
  };

  const handleDuplicateBlock = (block: TraceBlock) => {
    const copyId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tb_${Date.now().toString(36)}`;
    const clone: TraceBlock = {
      ...block,
      id: copyId,
      label: `${block.label} 複製`,
      x: clamp(Number((block.x + 0.04).toFixed(3)), 0.05, 0.95),
      y: clamp(Number((block.y + 0.05).toFixed(3)), 0.05, 0.95),
      locked: false,
    };
    updateBlocks((prev) => [...prev, clone]);
    onSelectBlock(clone.id);
  };

  const handleDeleteBlock = (id: string) => {
    const remaining = allBlocks.filter((b) => b.id !== id);
    onChangeTrace({ ...trace, blocks: remaining });
    if (selectedBlockId === id) {
      const nextScoped = remaining.filter((b) =>
        isBlockInScope(b.scope, activeScope)
      );
      onSelectBlock(nextScoped[0]?.id ?? null);
    }
  };

  const handleClearScopedBlocks = () => {
    if (scopedBlocks.length === 0) return;
    const remaining = allBlocks.filter(
      (b) => !isBlockInScope(b.scope, activeScope)
    );
    onChangeTrace({ ...trace, blocks: remaining });
    onSelectBlock(null);
    if (traceLayoutMode) onToggleTraceLayoutMode(false);
    onToast?.('已清空目前畫布的所有自由區塊');
  };

  const handleApplyTemplate = (tpl: TraceLayoutTemplate) => {
    const generated = tpl.build(gridFitMetrics, activeScope);
    const otherScopeBlocks = allBlocks.filter(
      (b) => !isBlockInScope(b.scope, activeScope)
    );
    const nextBlocks = tpl.replacesClassicTrace
      ? [...otherScopeBlocks, ...generated]
      : [...allBlocks, ...generated];

    onChangeTrace({
      ...trace,
      blocks: nextBlocks,
      showBlocks: true,
      ...(tpl.replacesClassicTrace && !isCardMode ? { mode: 'free' } : {}),
    });

    if (tpl.replacesClassicTrace && isCardMode && card && onChangeCard) {
      onChangeCard({ ...card, showTrace: false });
    }

    onSelectBlock(generated[0]?.id ?? null);
    onToast?.(`已套用「${tpl.name}」`);
  };

  const handleSnapBlockToGrid = (block: TraceBlock) => {
    updateBlock(block.id, {
      fontSize: gridFitMetrics.recommendedFontSize,
      lineHeight: gridFitMetrics.recommendedLineHeight,
      letterSpacing: gridFitMetrics.recommendedLetterSpacing,
      autoFitToGrid: true,
    });
    onToast?.(
      `「${block.label}」已貼合格子（${gridFitMetrics.recommendedFontSize}px）`
    );
  };

  const handleSnapAllBodyBlocksToGrid = () => {
    updateBlocks((prev) =>
      prev.map((b) => {
        if (!isBlockInScope(b.scope, activeScope)) return b;
        if (b.role === 'body' || b.autoFitToGrid) {
          return {
            ...b,
            fontSize: gridFitMetrics.recommendedFontSize,
            lineHeight: gridFitMetrics.recommendedLineHeight,
            letterSpacing: gridFitMetrics.recommendedLetterSpacing,
            autoFitToGrid: true,
          };
        }
        return b;
      })
    );
    onToast?.(`已將內文區塊貼合格子（${gridFitMetrics.recommendedFontSize}px）`);
  };

  const nudgeSelectedBlock = (dx: number, dy: number) => {
    if (!selectedBlock || selectedBlock.locked) return;
    updateBlock(selectedBlock.id, {
      x: Number(clamp(selectedBlock.x + dx, 0.02, 0.98).toFixed(3)),
      y: Number(clamp(selectedBlock.y + dy, 0.02, 0.98).toFixed(3)),
    });
  };

  const moveFont = (index: number, delta: -1 | 1) => {
    const next = [...trace.fontStack];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChangeTrace({ ...trace, fontStack: next });
  };

  const removeFont = (id: string) => {
    if (trace.fontStack.length <= 1) return;
    onChangeTrace({
      ...trace,
      fontStack: trace.fontStack.filter((f) => f !== id),
    });
  };

  const addFont = (id: string, toTop = false) => {
    if (trace.fontStack.includes(id)) return;
    onChangeTrace({
      ...trace,
      fontStack: toTop ? [id, ...trace.fontStack] : [...trace.fontStack, id],
    });
  };

  const handleApplyWork = (
    title: string,
    content: string,
    direction: 'horizontal' | 'vertical'
  ) => {
    onChangeTrace({
      ...trace,
      title,
      text: content,
      mode: trace.mode === 'free' ? 'overlay' : trace.mode,
    });
    onChangePaper({
      ...paper,
      direction,
    });
  };

  const toggleExpandWork = (workId: string) => {
    setExpandedWorkIds((prev) => ({ ...prev, [workId]: !prev[workId] }));
  };

  const modeOptions: { id: TraceMode; label: string; icon: React.ReactNode }[] = [
    { id: 'overlay', label: '臨摹疊字', icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'split', label: '分割對臨', icon: <Columns2 className="w-3.5 h-3.5" /> },
    { id: 'free', label: '自由書寫', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  const isSimplified = trace.conversion === 'cn';

  // Search across ALL categories when query is non-empty; otherwise filter by selected category
  const trimmedQuery = classicQuery.trim().toLowerCase();
  const displayedWorks = useMemo(() => {
    if (!trimmedQuery) {
      return CLASSIC_WORKS.filter((w) => w.category === classicCategory).map(
        (work) => ({ work, matchingChapters: work.chapters ?? null })
      );
    }
    const results: Array<{
      work: ClassicWork;
      matchingChapters: ClassicWork['chapters'] | null;
    }> = [];

    for (const work of CLASSIC_WORKS) {
      const workMatches =
        work.title.toLowerCase().includes(trimmedQuery) ||
        work.author.toLowerCase().includes(trimmedQuery) ||
        work.content.toLowerCase().includes(trimmedQuery);

      if (work.chapters && work.chapters.length > 0) {
        const matchedChaps = work.chapters.filter(
          (ch) =>
            ch.label.toLowerCase().includes(trimmedQuery) ||
            ch.title.toLowerCase().includes(trimmedQuery) ||
            ch.content.toLowerCase().includes(trimmedQuery)
        );
        if (matchedChaps.length > 0) {
          results.push({ work, matchingChapters: matchedChaps });
        } else if (workMatches) {
          results.push({ work, matchingChapters: work.chapters });
        }
      } else if (workMatches) {
        results.push({ work, matchingChapters: null });
      }
    }
    return results;
  }, [trimmedQuery, classicCategory]);

  const handleLoadSystemFonts = async () => {
    if (!window.queryLocalFonts) return;
    setLoadingSystemFonts(true);
    try {
      const fonts = await window.queryLocalFonts();
      const unique = Array.from(new Set(fonts.map((f) => f.family))).sort((a, b) =>
        a.localeCompare(b, 'zh-Hant')
      );
      setSystemFontsList(unique);
      onToast?.(`已讀取 ${unique.length} 個系統字體`);
    } catch {
      onToast?.('無法讀取系統字體（可能未授權或瀏覽器不支援）');
    } finally {
      setLoadingSystemFonts(false);
    }
  };

  const filteredSystemFonts = useMemo(() => {
    if (!systemFontsList) return [];
    const q = systemFontQuery.trim().toLowerCase();
    const list = q
      ? systemFontsList.filter((name) => name.toLowerCase().includes(q))
      : systemFontsList;
    return list.slice(0, 60);
  }, [systemFontsList, systemFontQuery]);

  const handleFontFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onImportFontFile(file);
    } catch {
      onToast?.('字體檔載入失敗，請確認格式為 .ttf / .otf / .woff / .woff2');
    }
  };

  const scopeLabel =
    activeScope === 'card-front'
      ? '卡片正面'
      : activeScope === 'card-back'
        ? '卡片背面'
        : '練字畫布';

  const bgClassicTraceOn = isCardMode
    ? Boolean(card?.showTrace)
    : trace.mode === 'overlay';

  const toggleBgClassicTrace = () => {
    if (isCardMode && card && onChangeCard) {
      onChangeCard({ ...card, showTrace: !card.showTrace });
      return;
    }
    onChangeTrace({
      ...trace,
      mode: trace.mode === 'overlay' ? 'free' : 'overlay',
    });
  };

  return (
    <div className="space-y-4">
      {/* Classic Mode Switcher (Practice Mode) */}
      {!isCardMode && (
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 rounded-xl border border-stone-200/80">
          {modeOptions.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeTrace({ ...trace, mode: m.id })}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition ${
                trace.mode === m.id
                  ? 'bg-stone-900 text-amber-50 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>
      )}

      {/* Sub-navigation (4 clean tabs) */}
      <div className="grid grid-cols-4 border-b border-stone-200 text-[11px] font-medium">
        <button
          type="button"
          onClick={() => setSubTab('blocks')}
          className={`py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'blocks'
              ? 'border-amber-600 text-amber-800 font-semibold'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>自由排版</span>
          {scopedBlocks.length > 0 && (
            <span className="px-1 rounded-full bg-amber-600 text-white text-[9px] font-mono leading-tight">
              {scopedBlocks.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('text')}
          className={`py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'text'
              ? 'border-stone-900 text-stone-900 font-semibold'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>一般臨摹</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('classics')}
          className={`py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'classics'
              ? 'border-stone-900 text-stone-900 font-semibold'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>經典文庫</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fonts')}
          className={`py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'fonts'
              ? 'border-stone-900 text-stone-900 font-semibold'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <Type className="w-3.5 h-3.5 shrink-0" />
          <span>字體</span>
        </button>
      </div>

      {/* TAB 0: Free-Position Multi-Block Tracing Editor (標題 / 內文 / 署名 / 自訂) */}
      {subTab === 'blocks' && (
        <div className="space-y-3.5">
          {/* Primary Layout / Move Mode Toggle */}
          <div className="rounded-2xl p-3 bg-gradient-to-br from-amber-50 to-stone-50 border border-amber-200/90 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                  <Move className="w-3.5 h-3.5 text-amber-600" />
                  <span>{scopeLabel} · 自由臨摹區塊</span>
                </div>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  支援同時預覽標題、內文與署名，各有獨立字級、位置與字體
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeTrace({ ...trace, showBlocks: !showBlocks })
                }
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition shrink-0 flex items-center gap-1 ${
                  showBlocks
                    ? 'bg-stone-900 text-amber-50 border-stone-900'
                    : 'bg-white text-stone-500 border-stone-300'
                }`}
                title="切換顯示或隱藏所有自由臨摹區塊"
              >
                {showBlocks ? (
                  <>
                    <Eye className="w-3 h-3" /> 顯示
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3 h-3" /> 隱藏
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleTraceLayoutMode()}
              className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs ${
                traceLayoutMode
                  ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 ring-2 ring-amber-400/50'
                  : 'bg-stone-900 hover:bg-stone-800 text-amber-50'
              }`}
            >
              {traceLayoutMode ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>完成位置調整（返回書寫模式）</span>
                </>
              ) : (
                <>
                  <Move className="w-3.5 h-3.5" />
                  <span>調整臨摹位置（在畫布直接拖曳）</span>
                </>
              )}
            </button>

            {/* Grid-fit status + Classic background trace switch */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/60 text-[11px]">
              <span className="text-stone-600 truncate flex items-center gap-1">
                <Grid3X3 className="w-3 h-3 text-amber-700 shrink-0" />
                <span className="truncate">{gridFitMetrics.label}</span>
              </span>
              <button
                type="button"
                onClick={toggleBgClassicTrace}
                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 transition ${
                  bgClassicTraceOn
                    ? 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                    : 'bg-stone-100 border-stone-200 text-stone-400 hover:text-stone-600'
                }`}
                title="切換背景原本的單一臨摹字顯示"
              >
                原字帖：{bgClassicTraceOn ? '開' : '關'}
              </button>
            </div>
          </div>

          {/* Quick Add Block Buttons */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-stone-600">
                新增獨立臨摹區塊
              </span>
              {gridFitMetrics.hasGrid && scopedBlocks.length > 0 && (
                <button
                  type="button"
                  onClick={handleSnapAllBodyBlocksToGrid}
                  className="text-[10px] font-semibold text-amber-700 hover:text-amber-900 flex items-center gap-0.5"
                >
                  <Grid3X3 className="w-3 h-3" />
                  內文貼合格子
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TRACE_BLOCK_ROLES.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => handleAddBlock(role.id)}
                  className="flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl bg-white hover:bg-amber-50 border border-stone-200 hover:border-amber-400 text-xs font-semibold text-stone-800 transition shadow-2xs"
                >
                  <Plus className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>{role.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Quick Layout Presets */}
          <div>
            <span className="block text-[11px] font-semibold text-stone-600 mb-1.5">
              一鍵套用常用版型
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {TRACE_LAYOUT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="text-left p-2 rounded-xl bg-stone-50 hover:bg-amber-50/80 border border-stone-200 hover:border-amber-400 transition"
                >
                  <div className="text-[11px] font-semibold text-stone-800 leading-snug">
                    {tpl.name}
                  </div>
                  <div className="text-[10px] text-stone-500 line-clamp-1 mt-0.5">
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Active Blocks List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-600">
                目前區塊 ({scopedBlocks.length})
              </span>
              {scopedBlocks.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearScopedBlocks}
                  className="text-[10px] text-stone-400 hover:text-red-600 transition"
                >
                  清空全部
                </button>
              )}
            </div>

            {scopedBlocks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/70 p-4 text-center text-xs text-stone-500">
                尚未新增自由區塊。可點上方「＋標題 / ＋內文 / ＋署名」或一鍵套用版型！
              </div>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                {scopedBlocks.map((block) => {
                  const isSelected = selectedBlock?.id === block.id;
                  const roleMeta = getTraceRoleMeta(block.role);
                  const fontName = block.fontId
                    ? (getFontOptionById(block.fontId)?.name.split(' ')[0] ?? '自訂字體')
                    : '預設字體';

                  return (
                    <div
                      key={block.id}
                      onClick={() => onSelectBlock(block.id)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition ${
                        isSelected
                          ? 'bg-amber-50/90 border-amber-500 shadow-2xs'
                          : 'bg-white border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.2 rounded-md border text-[10px] font-semibold shrink-0 ${roleMeta.badgeClass}`}
                          >
                            {block.label || roleMeta.label}
                          </span>
                          <span className="text-[10px] font-mono text-stone-500 shrink-0">
                            {Math.round(block.fontSize)}px
                          </span>
                          <span className="text-[10px] text-stone-400 truncate">
                            {fontName}
                          </span>
                        </div>
                        <div className="text-xs text-stone-700 truncate mt-0.5">
                          {block.text.replace(/\n+/g, ' ') || '（空白）'}
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, { visible: !block.visible })
                          }
                          className="p-1 rounded-lg hover:bg-stone-200/80 text-stone-500"
                          title={block.visible ? '隱藏區塊' : '顯示區塊'}
                        >
                          {block.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 opacity-45" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, { locked: !block.locked })
                          }
                          className="p-1 rounded-lg hover:bg-stone-200/80 text-stone-500"
                          title={block.locked ? '解除位置鎖定' : '鎖定位置避免誤拖'}
                        >
                          {block.locked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-700" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 opacity-45" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateBlock(block)}
                          className="p-1 rounded-lg hover:bg-stone-200/80 text-stone-500"
                          title="複製區塊"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBlock(block.id)}
                          className="p-1 rounded-lg hover:bg-red-100 text-stone-400 hover:text-red-600"
                          title="刪除區塊"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Block Detailed Inspector */}
          {selectedBlock && (
            <div className="space-y-3 rounded-2xl p-3.5 bg-stone-50 border border-stone-200/90">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-800">
                  編輯區塊：{selectedBlock.label}
                </span>
                <div className="flex items-center gap-1">
                  {TRACE_BLOCK_ROLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        updateBlock(selectedBlock.id, {
                          role: r.id,
                          label: r.label,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                        selectedBlock.role === r.id
                          ? 'bg-stone-900 text-amber-50 border-stone-900'
                          : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {r.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Label + Text Content */}
              <div className="space-y-2">
                <input
                  type="text"
                  value={selectedBlock.label}
                  onChange={(e) =>
                    updateBlock(selectedBlock.id, { label: e.target.value })
                  }
                  placeholder="區塊名稱（如：主標題、內文、落款）"
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:outline-none focus:border-stone-500"
                />
                <textarea
                  rows={3}
                  value={selectedBlock.text}
                  onChange={(e) =>
                    updateBlock(selectedBlock.id, { text: e.target.value })
                  }
                  placeholder="輸入此區塊的臨摹文字（支援多行換行）..."
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-stone-500 resize-none"
                />
              </div>

              {/* Per-block Font Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  區塊專屬字體
                </label>
                <select
                  value={selectedBlock.fontId}
                  onChange={(e) =>
                    updateBlock(selectedBlock.id, { fontId: e.target.value })
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:outline-none focus:border-stone-500"
                >
                  <option value="">跟隨全域字體排序</option>
                  {customFonts.length > 0 && (
                    <optgroup label="已匯入本機 / 系統字體">
                      {customFonts.map((cf) => (
                        <option key={cf.id} value={cf.id}>
                          {cf.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="內建開源書法字體">
                    {OPEN_SOURCE_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Per-block Font Size + Snap to Grid */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-600 font-medium">字體大小</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-stone-700 font-semibold">
                      {Math.round(selectedBlock.fontSize)} px
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSnapBlockToGrid(selectedBlock)}
                      className="px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-semibold border border-amber-300 transition flex items-center gap-0.5"
                      title={`套用目前格子/行距建議字級（${gridFitMetrics.recommendedFontSize}px）`}
                    >
                      <Grid3X3 className="w-2.5 h-2.5" />
                      貼合格子 ({gridFitMetrics.recommendedFontSize}px)
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={12}
                  max={160}
                  step={1}
                  value={Math.round(selectedBlock.fontSize)}
                  onChange={(e) =>
                    updateBlock(selectedBlock.id, {
                      fontSize: Number(e.target.value),
                      autoFitToGrid: false,
                    })
                  }
                  className="w-full accent-stone-900"
                />
                {gridFitMetrics.hasGrid && (
                  <label className="flex items-center justify-between text-[11px] text-stone-600 cursor-pointer pt-0.5">
                    <span>切換格線 / 卡片時此區塊自動塞進格子</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedBlock.autoFitToGrid)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        if (checked) {
                          handleSnapBlockToGrid(selectedBlock);
                        } else {
                          updateBlock(selectedBlock.id, {
                            autoFitToGrid: false,
                          });
                        }
                      }}
                      className="w-3.5 h-3.5 accent-amber-600 rounded"
                    />
                  </label>
                )}
              </div>

              {/* Direction + Alignment */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex rounded-xl border border-stone-200 overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(selectedBlock.id, { direction: 'horizontal' })
                    }
                    className={`flex-1 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                      selectedBlock.direction === 'horizontal'
                        ? 'bg-stone-900 text-amber-50'
                        : 'text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <MoveHorizontal className="w-3 h-3" /> 橫排
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(selectedBlock.id, { direction: 'vertical' })
                    }
                    className={`flex-1 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                      selectedBlock.direction === 'vertical'
                        ? 'bg-stone-900 text-amber-50'
                        : 'text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <MoveVertical className="w-3 h-3" /> 直排
                  </button>
                </div>

                <div className="flex rounded-xl border border-stone-200 overflow-hidden bg-white">
                  {(
                    [
                      { id: 'left', icon: <AlignLeft className="w-3.5 h-3.5" />, label: '靠左' },
                      { id: 'center', icon: <AlignCenter className="w-3.5 h-3.5" />, label: '置中' },
                      { id: 'right', icon: <AlignRight className="w-3.5 h-3.5" />, label: '靠右' },
                    ] as { id: TraceBlockAlign; icon: React.ReactNode; label: string }[]
                  ).map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() =>
                        updateBlock(selectedBlock.id, { align: al.id })
                      }
                      title={al.label}
                      className={`flex-1 py-1.5 flex items-center justify-center transition ${
                        selectedBlock.align === al.id
                          ? 'bg-amber-600 text-white'
                          : 'text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      {al.icon}
                    </button>
                  ))}
                </div>
              </div>

              {/* Position Sliders & 4-Way Nudge */}
              <div className="space-y-2 pt-1.5 border-t border-stone-200/80">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-stone-600">位置座標與微調</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateBlock(selectedBlock.id, { x: 0.5 })}
                      className="px-1.5 py-0.5 rounded bg-white border border-stone-200 hover:border-stone-400 text-[10px] text-stone-700"
                    >
                      水平置中
                    </button>
                    <button
                      type="button"
                      onClick={() => updateBlock(selectedBlock.id, { y: 0.5 })}
                      className="px-1.5 py-0.5 rounded bg-white border border-stone-200 hover:border-stone-400 text-[10px] text-stone-700"
                    >
                      垂直置中
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-stone-500">
                      <span>左右 X</span>
                      <span className="font-mono">
                        {Math.round(selectedBlock.x * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.02}
                      max={0.98}
                      step={0.01}
                      value={selectedBlock.x}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, {
                          x: Number(e.target.value),
                        })
                      }
                      className="w-full accent-stone-900"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-stone-500">
                      <span>上下 Y</span>
                      <span className="font-mono">
                        {Math.round(selectedBlock.y * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.02}
                      max={0.98}
                      step={0.01}
                      value={selectedBlock.y}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, {
                          y: Number(e.target.value),
                        })
                      }
                      className="w-full accent-stone-900"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => nudgeSelectedBlock(-0.015, 0)}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-700"
                    title="左移"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedBlock(0, -0.015)}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-700"
                    title="上移"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedBlock(0, 0.015)}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-700"
                    title="下移"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeSelectedBlock(0.015, 0)}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-700"
                    title="右移"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Letter Spacing & Line Height */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-stone-200/80">
                <div>
                  <div className="flex justify-between text-[10px] text-stone-500">
                    <span>字距</span>
                    <span className="font-mono">
                      {selectedBlock.letterSpacing.toFixed(2)}em
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.05}
                    max={0.6}
                    step={0.02}
                    value={selectedBlock.letterSpacing}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, {
                        letterSpacing: Number(e.target.value),
                      })
                    }
                    className="w-full accent-stone-900"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-stone-500">
                    <span>行距</span>
                    <span className="font-mono">
                      {selectedBlock.lineHeight.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={2.4}
                    step={0.05}
                    value={selectedBlock.lineHeight}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, {
                        lineHeight: Number(e.target.value),
                      })
                    }
                    className="w-full accent-stone-900"
                  />
                </div>
              </div>

              {/* Per-block Opacity & Color Override */}
              <div className="space-y-2 pt-1 border-t border-stone-200/80">
                <div>
                  <div className="flex items-center justify-between text-[10px] text-stone-500 mb-0.5">
                    <span>區塊透明度</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono">
                        {Math.round(
                          (selectedBlock.opacity ?? trace.opacity) * 100
                        )}
                        %
                      </span>
                      {selectedBlock.opacity !== undefined && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(selectedBlock.id, {
                              opacity: undefined,
                            })
                          }
                          className="text-amber-700 hover:underline"
                        >
                          跟隨全域
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.03}
                    value={selectedBlock.opacity ?? trace.opacity}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, {
                        opacity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-stone-900"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-stone-500">區塊顏色</span>
                  <div className="flex items-center gap-1.5">
                    {selectedBlock.color && (
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(selectedBlock.id, { color: undefined })
                        }
                        className="text-[10px] text-amber-700 hover:underline mr-1"
                      >
                        跟隨全域
                      </button>
                    )}
                    {TRACE_COLORS.slice(0, 4).map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() =>
                          updateBlock(selectedBlock.id, { color: c.hex })
                        }
                        title={c.name}
                        className={`w-5 h-5 rounded-full border ${
                          (selectedBlock.color ?? trace.color).toLowerCase() ===
                          c.hex
                            ? 'border-stone-900 scale-110'
                            : 'border-stone-300'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedBlock.color || trace.color}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, { color: e.target.value })
                      }
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                      title="自訂區塊顏色"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: Custom Text + OpenCC + Trace Styling + Auto-Fit Grid */}
      {subTab === 'text' && (
        <div className="space-y-4">
          {/* OpenCC Script Conversion Toggle (繁 / 简) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5" /> 簡繁切換
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isSimplified}
              onClick={() =>
                onChangeTrace({
                  ...trace,
                  conversion: isSimplified ? 'tw' : 'cn',
                })
              }
              className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 hover:border-stone-300 transition cursor-pointer"
              title="切換繁體 / 簡體"
            >
              <span
                className={`text-xs font-semibold transition ${
                  !isSimplified ? 'text-stone-900' : 'text-stone-400'
                }`}
              >
                繁
              </span>
              <span
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  isSimplified ? 'bg-amber-600' : 'bg-stone-800'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transform transition-transform ${
                    isSimplified ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
              <span
                className={`text-xs font-semibold transition ${
                  isSimplified ? 'text-amber-700' : 'text-stone-400'
                }`}
              >
                简
              </span>
            </button>
          </div>

          {/* Custom Textarea */}
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1.5">
              自訂臨摹 / 對臨文本
            </label>
            <textarea
              rows={4}
              value={trace.text}
              onChange={(e) =>
                onChangeTrace({
                  ...trace,
                  text: e.target.value,
                  title: '自訂文本',
                })
              }
              placeholder="輸入任意中文、詩詞、經文或日文假名，即刻轉為臨摹字帖..."
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/20 focus:border-stone-500 resize-none"
            />
          </div>

          {/* Trace Overlay Controls + Auto-Fit Grid */}
          <div className="space-y-3 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
            {/* Auto-Fit to Grid / Ruled Card Toggle */}
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-2.5 space-y-1.5">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-semibold text-amber-950 flex items-center gap-1.5">
                  <Grid3X3 className="w-3.5 h-3.5 text-amber-700" />
                  自動塞進格子 / 卡片橫線
                </span>
                <input
                  type="checkbox"
                  checked={autoFitGridEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (checked) {
                      onSnapClassicToGrid();
                    } else {
                      onChangeTrace({ ...trace, autoFitGrid: false });
                    }
                  }}
                  className="w-4 h-4 accent-amber-600 rounded"
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-[10px] text-amber-900/80">
                <span className="truncate">{gridFitMetrics.label}</span>
                {(!autoFitGridEnabled || classicScaleDiffers) && (
                  <button
                    type="button"
                    onClick={onSnapClassicToGrid}
                    className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold shrink-0 transition"
                  >
                    貼合格子
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-600 font-medium">臨摹字透明度</span>
                <span className="font-mono text-stone-500">
                  {Math.round(trace.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.85}
                step={0.03}
                value={trace.opacity}
                onChange={(e) =>
                  onChangeTrace({ ...trace, opacity: Number(e.target.value) })
                }
                className="w-full accent-stone-900"
              />
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="text-stone-600 font-medium">
                  字體佔格比例
                  {autoFitGridEnabled && (
                    <span className="ml-1.5 text-[10px] text-amber-700 font-semibold">
                      (自動)
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-stone-500">
                    {Math.round(trace.fontScale * 100)}%
                  </span>
                  {(!autoFitGridEnabled || classicScaleDiffers) && (
                    <button
                      type="button"
                      onClick={onSnapClassicToGrid}
                      className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-semibold border border-amber-300 transition"
                    >
                      貼合格子
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.01}
                value={trace.fontScale}
                onChange={(e) =>
                  onChangeTrace({
                    ...trace,
                    fontScale: Number(e.target.value),
                    autoFitGrid: false,
                  })
                }
                className="w-full accent-stone-900"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-stone-600 font-medium">臨摹字顏色</span>
              <div className="flex items-center gap-2">
                {TRACE_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => onChangeTrace({ ...trace, color: c.hex })}
                    title={c.name}
                    className={`w-6 h-6 rounded-full border ${
                      trace.color.toLowerCase() === c.hex
                        ? 'border-stone-900 scale-110 ring-2 ring-amber-400/50'
                        : 'border-stone-300'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
                <input
                  type="color"
                  value={trace.color}
                  onChange={(e) =>
                    onChangeTrace({ ...trace, color: e.target.value })
                  }
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                  title="自訂臨摹字色"
                />
              </div>
            </div>

            <label className="flex items-center justify-between pt-2 border-t border-stone-200/80 cursor-pointer">
              <span className="text-xs text-stone-700 font-medium">
                臨摹字疊於格線後方
              </span>
              <input
                type="checkbox"
                checked={trace.showUnderGrid}
                onChange={(e) =>
                  onChangeTrace({ ...trace, showUnderGrid: e.target.checked })
                }
                className="w-4 h-4 accent-stone-900 rounded"
              />
            </label>
          </div>

          {/* Quick Jump to Multi-Block Layout */}
          <button
            type="button"
            onClick={() => setSubTab('blocks')}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200/90 text-xs font-semibold text-amber-950 transition"
          >
            <span className="flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-amber-700" />
              需要標題、內文、署名自由定位臨摹？
            </span>
            <ChevronRight className="w-4 h-4 text-amber-700 shrink-0" />
          </button>
        </div>
      )}

      {/* TAB 2: Classic Literature Library (Searchable + Expandable Chapters) */}
      {subTab === 'classics' && (
        <div className="space-y-3">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={classicQuery}
              onChange={(e) => setClassicQuery(e.target.value)}
              placeholder="搜尋篇名、作者、詩句或章節（如：道德經、上善若水、錯誤）"
              className="w-full rounded-xl border border-stone-300 bg-white pl-8 pr-8 py-2 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/15 focus:border-stone-500"
            />
            {classicQuery && (
              <button
                type="button"
                onClick={() => setClassicQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                title="清除搜尋"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Pills (hidden while searching across all) */}
          {!trimmedQuery && (
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CLASSIC_CATEGORY_LABELS) as ClassicCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setClassicCategory(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                      classicCategory === cat
                        ? 'bg-stone-900 text-amber-50'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {CLASSIC_CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>
          )}

          {/* Results List */}
          <div className="space-y-2 max-h-[44dvh] overflow-y-auto pr-1">
            {displayedWorks.length === 0 ? (
              <div className="py-8 text-center text-xs text-stone-400">
                找不到符合「{classicQuery}」的作品或章節
              </div>
            ) : (
              displayedWorks.map(({ work, matchingChapters }) => {
                const hasChapters = Boolean(work.chapters && work.chapters.length > 0);
                const isExpanded =
                  hasChapters && (Boolean(expandedWorkIds[work.id]) || Boolean(trimmedQuery));
                const isWorkSelected =
                  trace.title === work.title && trace.text === work.content;

                return (
                  <div
                    key={work.id}
                    className={`rounded-xl border transition overflow-hidden ${
                      isWorkSelected
                        ? 'bg-amber-50/90 border-amber-500/70 shadow-xs'
                        : 'bg-white border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="p-3">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (hasChapters) {
                              toggleExpandWork(work.id);
                            } else {
                              handleApplyWork(
                                work.title,
                                work.content,
                                work.recommendedDirection
                              );
                            }
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-1.5">
                            {hasChapters &&
                              (isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              ))}
                            <span className="text-sm font-semibold text-stone-800 truncate">
                              {work.title}
                            </span>
                            {hasChapters && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-medium shrink-0">
                                可展開 {work.chapters!.length} 章
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-stone-500 line-clamp-2 leading-relaxed">
                            {work.content.replace(/\n+/g, ' ')}
                          </p>
                        </button>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-[11px] text-stone-500">
                            {work.author}
                          </span>
                          {hasChapters && (
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyWork(
                                  work.title,
                                  work.content,
                                  work.recommendedDirection
                                )
                              }
                              className="px-2 py-0.5 rounded-lg bg-stone-900 hover:bg-stone-700 text-amber-50 text-[10px] font-medium transition"
                            >
                              全文臨摹
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expandable Chapters Selector */}
                    {hasChapters && isExpanded && matchingChapters && (
                      <div className="border-t border-stone-200/80 bg-stone-50/90 p-2.5 space-y-2">
                        {/* Quick Number Grid for large books like Dao De Jing (81 chapters) */}
                        {matchingChapters.length > 8 && !trimmedQuery && (
                          <div className="grid grid-cols-6 gap-1 max-h-36 overflow-y-auto pr-0.5">
                            {matchingChapters.map((ch, i) => {
                              const activeChap = trace.title === ch.title;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() =>
                                    handleApplyWork(
                                      ch.title,
                                      ch.content,
                                      work.recommendedDirection
                                    )
                                  }
                                  className={`py-1 rounded-lg text-[11px] font-mono font-medium border transition ${
                                    activeChap
                                      ? 'bg-amber-600 text-white border-amber-600'
                                      : 'bg-white text-stone-700 border-stone-200 hover:border-amber-500 hover:text-amber-700'
                                  }`}
                                  title={`${ch.title}：${ch.content.slice(0, 24)}...`}
                                >
                                  {i + 1}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Chapter Preview Cards */}
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {matchingChapters.map((ch) => {
                            const activeChap = trace.title === ch.title;
                            return (
                              <button
                                key={ch.id}
                                type="button"
                                onClick={() =>
                                  handleApplyWork(
                                    ch.title,
                                    ch.content,
                                    work.recommendedDirection
                                  )
                                }
                                className={`w-full text-left px-2.5 py-2 rounded-lg border transition ${
                                  activeChap
                                    ? 'bg-amber-100/80 border-amber-500/80'
                                    : 'bg-white border-stone-200/80 hover:border-stone-400'
                                }`}
                              >
                                <div className="text-xs font-semibold text-stone-800">
                                  {ch.label}
                                </div>
                                <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                                  {ch.content}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Multi-Font Priority Stack + Local / System Fonts */}
      {subTab === 'fonts' && (
        <div className="space-y-4">
          <p className="text-[11px] text-stone-500 leading-relaxed">
            排在越前面的字體越優先顯示，缺字時自動遞補下一字體。支援匯入本機字體檔（所有裝置皆可用）或讀取電腦已安裝字體。
          </p>

          {/* Local Font Import & System Font Reader */}
          <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-2.5">
            <div className="text-xs font-semibold text-stone-700">
              讀取本機字體
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                ref={fontInputRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                onChange={handleFontFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fontInputRef.current?.click()}
                className="flex-1 min-w-[130px] flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-stone-900 hover:bg-stone-700 text-amber-50 text-xs font-semibold transition"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                匯入字體檔 (.ttf/.otf)
              </button>

              {hasLocalFontApi && (
                <button
                  type="button"
                  onClick={handleLoadSystemFonts}
                  disabled={loadingSystemFonts}
                  className="flex-1 min-w-[130px] flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-xs font-semibold transition disabled:opacity-50"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  {loadingSystemFonts ? '讀取中...' : '讀取系統字體'}
                </button>
              )}
            </div>

            {/* Manual system font family input (fallback for Safari/Firefox/tablet) */}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={systemFontNameInput}
                onChange={(e) => setSystemFontNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && systemFontNameInput.trim()) {
                    onAddSystemFont(systemFontNameInput.trim());
                    setSystemFontNameInput('');
                  }
                }}
                placeholder="或輸入本機字體名（如：標楷體、DFKai-SB、Kaiti TC）"
                className="flex-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:outline-none focus:border-stone-500"
              />
              <button
                type="button"
                disabled={!systemFontNameInput.trim()}
                onClick={() => {
                  if (!systemFontNameInput.trim()) return;
                  onAddSystemFont(systemFontNameInput.trim());
                  setSystemFontNameInput('');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-semibold shrink-0 transition"
              >
                加入
              </button>
            </div>

            {/* Queried System Fonts Picker */}
            {systemFontsList && (
              <div className="space-y-1.5 pt-1 border-t border-stone-200/80">
                <input
                  type="text"
                  value={systemFontQuery}
                  onChange={(e) => setSystemFontQuery(e.target.value)}
                  placeholder={`篩選系統字體（共 ${systemFontsList.length} 種）...`}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800 focus:outline-none"
                />
                <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                  {filteredSystemFonts.map((fam) => (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => onAddSystemFont(fam)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-amber-500 text-left transition"
                    >
                      <span
                        className="text-xs text-stone-800 truncate"
                        style={{ fontFamily: `"${fam}"` }}
                      >
                        {fam} · 永和九年
                      </span>
                      <Plus className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Saved Custom / Local Fonts List */}
            {customFonts.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-stone-200/80">
                <span className="text-[11px] font-medium text-stone-500">
                  已匯入的本機 / 系統字體 ({customFonts.length})
                </span>
                {customFonts.map((cf) => {
                  const inStack = trace.fontStack.includes(cf.id);
                  return (
                    <div
                      key={cf.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-stone-800 truncate">
                          {cf.name}
                        </div>
                        <div
                          className="text-xs text-stone-500 truncate"
                          style={{ fontFamily: cf.cssFamily }}
                        >
                          永和九年，歲在癸丑
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!inStack && (
                          <button
                            type="button"
                            onClick={() => addFont(cf.id, true)}
                            className="p-1 rounded hover:bg-amber-100 text-amber-700"
                            title="加入至最優先"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteCustomFont(cf.id)}
                          className="p-1 rounded hover:bg-red-100 text-stone-400 hover:text-red-600"
                          title="刪除本機字體"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Font Stack */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-stone-600">
              目前優先順序 ({trace.fontStack.length})
            </span>
            {trace.fontStack.map((fontId, idx) => {
              const font = getFontOptionById(fontId);
              if (!font) return null;
              return (
                <div
                  key={font.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/80"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-stone-900 text-amber-50 text-[10px] flex items-center justify-center font-mono shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-stone-800 truncate">
                        {font.name}
                      </span>
                    </div>
                    <div
                      className="mt-0.5 text-sm text-stone-600 truncate pl-5"
                      style={{ fontFamily: font.cssFamily }}
                    >
                      {font.sample}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveFont(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded hover:bg-stone-200/80 disabled:opacity-30"
                      title="提高優先權"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFont(idx, 1)}
                      disabled={idx === trace.fontStack.length - 1}
                      className="p-1 rounded hover:bg-stone-200/80 disabled:opacity-30"
                      title="降低優先權"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFont(font.id)}
                      disabled={trace.fontStack.length <= 1}
                      className="p-1 rounded hover:bg-red-100 text-stone-500 hover:text-red-700 disabled:opacity-30"
                      title="移除"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Available Open-Source Fonts to Add */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-stone-600">
              可加入的免費開源字體
            </span>
            <div className="space-y-1.5 max-h-[26dvh] overflow-y-auto pr-1">
              {OPEN_SOURCE_FONTS.filter(
                (f) => !trace.fontStack.includes(f.id)
              ).map((font) => (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => addFont(font.id)}
                  className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-stone-200 hover:border-stone-400 transition text-left"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-stone-800 flex items-center gap-1.5">
                      <span className="truncate">{font.name}</span>
                      <span className="text-[10px] text-stone-400 shrink-0">
                        {font.license}
                      </span>
                    </div>
                    <div
                      className="text-sm text-stone-600 truncate mt-0.5"
                      style={{ fontFamily: font.cssFamily }}
                    >
                      {font.sample}
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-stone-500 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
