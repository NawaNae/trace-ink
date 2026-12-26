import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, AlignVerticalJustifyStart, AlignHorizontalJustifyStart } from 'lucide-react';
import { buildFontFamilyString } from '../data/fonts';
import type { PaperSettings, TraceSettings } from '../types';

interface SplitReferencePaneProps {
  trace: TraceSettings;
  paper: PaperSettings;
  displayText: string;
}

export const SplitReferencePane: React.FC<SplitReferencePaneProps> = ({
  trace,
  paper,
  displayText,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [verticalPreview, setVerticalPreview] = useState(
    paper.direction === 'vertical'
  );
  const [fontSize, setFontSize] = useState(26);

  const fontFamily = buildFontFamilyString(trace.fontStack);

  return (
    <aside
      className={`flex flex-col bg-stone-50/95 border-stone-200/90 backdrop-blur-md transition-all duration-200 z-10
        ${collapsed ? 'h-10 md:h-full md:w-11' : 'h-[32dvh] md:h-full md:w-[34%] md:max-w-[400px]'}
        border-b md:border-b-0 md:border-r shrink-0`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-stone-200/80 bg-stone-100/70 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-amber-800 shrink-0" />
            <span className="text-xs font-medium text-stone-700 truncate">
              對臨範本 · {trace.title || '自訂文本'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 ml-auto">
          {!collapsed && (
            <>
              <button
                type="button"
                onClick={() => setVerticalPreview((v) => !v)}
                className="p-1 rounded-md text-stone-600 hover:bg-stone-200/70 transition"
                title={verticalPreview ? '切換橫排' : '切換直排'}
              >
                {verticalPreview ? (
                  <AlignHorizontalJustifyStart className="w-3.5 h-3.5" />
                ) : (
                  <AlignVerticalJustifyStart className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(16, s - 3))}
                className="px-1.5 py-0.5 text-xs rounded hover:bg-stone-200/70 text-stone-600"
                title="縮小字體"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(48, s + 3))}
                className="px-1.5 py-0.5 text-xs rounded hover:bg-stone-200/70 text-stone-600"
                title="放大字體"
              >
                A+
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded-md text-stone-600 hover:bg-stone-200/70 transition"
            title={collapsed ? '展開原文' : '收合原文'}
          >
            {collapsed ? (
              <ChevronDown className="w-4 h-4 md:-rotate-90" />
            ) : (
              <ChevronUp className="w-4 h-4 md:-rotate-90" />
            )}
          </button>
        </div>
      </div>

      {/* Reference Text Body */}
      {!collapsed && (
        <div
          className={`flex-1 overflow-auto p-4 md:p-5 select-text ${
            verticalPreview ? 'flex justify-end' : ''
          }`}
        >
          <div
            dir={!verticalPreview && paper.horizontalOrder === 'rtl' ? 'rtl' : 'ltr'}
            className={`text-stone-800 leading-relaxed tracking-wider whitespace-pre-wrap ${
              verticalPreview ? 'vertical-rl h-full py-1' : 'w-full'
            }`}
            style={{
              fontFamily,
              fontSize: `${fontSize}px`,
              lineHeight: 1.75,
            }}
          >
            {displayText || '請在「字帖」面板中輸入文本或選擇經典文學。'}
          </div>
        </div>
      )}
    </aside>
  );
};
