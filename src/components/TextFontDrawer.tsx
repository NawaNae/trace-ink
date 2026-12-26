import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Columns2,
  Eye,
  FileText,
  FolderOpen,
  Languages,
  Monitor,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Type,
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
import type {
  CustomFontRecord,
  PaperSettings,
  TraceMode,
  TraceSettings,
} from '../types';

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

interface TextFontDrawerProps {
  trace: TraceSettings;
  paper: PaperSettings;
  customFonts: CustomFontRecord[];
  onChangeTrace: (next: TraceSettings) => void;
  onChangePaper: (next: PaperSettings) => void;
  onImportFontFile: (file: File) => Promise<void>;
  onAddSystemFont: (familyName: string) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
  onToast?: (msg: string) => void;
}

export const TextFontDrawer: React.FC<TextFontDrawerProps> = ({
  trace,
  paper,
  customFonts,
  onChangeTrace,
  onChangePaper,
  onImportFontFile,
  onAddSystemFont,
  onDeleteCustomFont,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'text' | 'classics' | 'fonts'>('text');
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

  return (
    <div className="space-y-4">
      {/* Mode Switcher */}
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

      {/* Sub-navigation */}
      <div className="flex border-b border-stone-200 text-xs font-medium">
        <button
          type="button"
          onClick={() => setSubTab('text')}
          className={`flex-1 py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'text'
              ? 'border-stone-900 text-stone-900'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> 文本與臨摹
        </button>
        <button
          type="button"
          onClick={() => setSubTab('classics')}
          className={`flex-1 py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'classics'
              ? 'border-stone-900 text-stone-900'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> 經典文庫
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fonts')}
          className={`flex-1 py-2 border-b-2 transition flex items-center justify-center gap-1 ${
            subTab === 'fonts'
              ? 'border-stone-900 text-stone-900'
              : 'border-transparent text-stone-500 hover:text-stone-700'
          }`}
        >
          <Type className="w-3.5 h-3.5" /> 多字體排序
        </button>
      </div>

      {/* TAB 1: Custom Text + OpenCC + Trace Styling */}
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

          {/* Trace Overlay Controls */}
          <div className="space-y-3 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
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
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-600 font-medium">字體佔格比例</span>
                <span className="font-mono text-stone-500">
                  {Math.round(trace.fontScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.02}
                value={trace.fontScale}
                onChange={(e) =>
                  onChangeTrace({ ...trace, fontScale: Number(e.target.value) })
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
