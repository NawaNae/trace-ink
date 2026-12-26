import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Columns2,
  Eye,
  FileText,
  Languages,
  Plus,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  CLASSIC_CATEGORY_LABELS,
  CLASSIC_WORKS,
  type ClassicCategory,
} from '../data/classics';
import { OPEN_SOURCE_FONTS } from '../data/fonts';
import { TRACE_COLORS } from '../data/presets';
import type {
  PaperSettings,
  TraceMode,
  TraceSettings,
} from '../types';

interface TextFontDrawerProps {
  trace: TraceSettings;
  paper: PaperSettings;
  onChangeTrace: (next: TraceSettings) => void;
  onChangePaper: (next: PaperSettings) => void;
}

export const TextFontDrawer: React.FC<TextFontDrawerProps> = ({
  trace,
  paper,
  onChangeTrace,
  onChangePaper,
}) => {
  const [subTab, setSubTab] = useState<'text' | 'classics' | 'fonts'>('text');
  const [classicCategory, setClassicCategory] =
    useState<ClassicCategory>('poetry');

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

  const addFont = (id: string) => {
    if (trace.fontStack.includes(id)) return;
    onChangeTrace({
      ...trace,
      fontStack: [...trace.fontStack, id],
    });
  };

  const modeOptions: { id: TraceMode; label: string; icon: React.ReactNode }[] = [
    { id: 'overlay', label: '臨摹疊字', icon: <Eye className="w-3.5 h-3.5" /> },
    { id: 'split', label: '分割對臨', icon: <Columns2 className="w-3.5 h-3.5" /> },
    { id: 'free', label: '自由書寫', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  const isSimplified = trace.conversion === 'cn';

  const filteredClassics = CLASSIC_WORKS.filter(
    (w) => w.category === classicCategory
  );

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

      {/* TAB 2: Classic Literature Library */}
      {subTab === 'classics' && (
        <div className="space-y-3">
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

          <div className="space-y-2 max-h-[42dvh] overflow-y-auto pr-1">
            {filteredClassics.map((work) => {
              const selected = trace.title === work.title && trace.text === work.content;
              return (
                <button
                  key={work.id}
                  type="button"
                  onClick={() => {
                    onChangeTrace({
                      ...trace,
                      title: work.title,
                      text: work.content,
                      mode: trace.mode === 'free' ? 'overlay' : trace.mode,
                    });
                    onChangePaper({
                      ...paper,
                      direction: work.recommendedDirection,
                    });
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    selected
                      ? 'bg-amber-50/90 border-amber-500/70 shadow-xs'
                      : 'bg-white border-stone-200 hover:border-stone-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-stone-800">
                      {work.title}
                    </span>
                    <span className="text-[11px] text-stone-500">
                      {work.author}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-500 line-clamp-2 leading-relaxed">
                    {work.content}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Multi-Font Priority Stack */}
      {subTab === 'fonts' && (
        <div className="space-y-4">
          <p className="text-[11px] text-stone-500 leading-relaxed">
            多層 <code className="bg-stone-100 px-1 rounded">font-family</code> 優先順序：排在越前面的開源字體越優先顯示，缺字時自動無縫遞補下一個字體。
          </p>

          {/* Active Font Stack */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-stone-600">
              目前優先順序 ({trace.fontStack.length})
            </span>
            {trace.fontStack.map((fontId, idx) => {
              const font = OPEN_SOURCE_FONTS.find((f) => f.id === fontId);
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
            <div className="space-y-1.5 max-h-[28dvh] overflow-y-auto pr-1">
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
