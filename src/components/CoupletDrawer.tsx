import React from 'react';
import {
  Columns3,
  Diamond,
  Eye,
  Frame,
  Grid3X3,
  Palette,
  RectangleVertical,
  Sparkles,
} from 'lucide-react';
import {
  COUPLET_DIAMOND_PRESETS,
  COUPLET_SET_PRESETS,
  COUPLET_STRIP_PRESETS,
  PAPER_MATERIALS,
  paperHasGoldFlakes,
} from '../data/presets';
import type {
  CoupletPiece,
  CoupletSettings,
  CoupletSlot,
  PaperMaterial,
  PaperSettings,
} from '../types';

interface CoupletDrawerProps {
  couplet: CoupletSettings;
  paper: PaperSettings;
  strokeCounts: Record<CoupletSlot, number>;
  onChangeCouplet: (next: CoupletSettings) => void;
  onChangePaper: (next: PaperSettings) => void;
  onOpenPaperDrawer: () => void;
}

export const CoupletDrawer: React.FC<CoupletDrawerProps> = ({
  couplet,
  paper,
  strokeCounts,
  onChangeCouplet,
  onChangePaper,
  onOpenPaperDrawer,
}) => {
  const coupletPapers = PAPER_MATERIALS.filter((m) => m.isCoupletPaper);
  const showGoldSlider = paperHasGoldFlakes(paper.material);

  const selectQuickPaper = (material: PaperMaterial) => {
    const meta = PAPER_MATERIALS.find((m) => m.id === material);
    if (!meta) return;
    onChangePaper({
      ...paper,
      material,
      gridColor: meta.defaultGridColor,
      gridType: 'none',
    });
  };

  return (
    <div className="space-y-5">
      {/* Layout Type: 45° Diamond vs 4-Char Vertical Strip vs 3-Piece Set */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider block mb-2">
          春聯版式
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeCouplet({ ...couplet, layout: 'diamond' })}
            className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-xs font-semibold border transition ${
              couplet.layout === 'diamond'
                ? 'bg-red-700 text-amber-50 border-red-700 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:border-red-300'
            }`}
          >
            <Diamond className="w-3.5 h-3.5 shrink-0" /> 斗方單字
          </button>
          <button
            type="button"
            onClick={() => onChangeCouplet({ ...couplet, layout: 'strip' })}
            className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-xs font-semibold border transition ${
              couplet.layout === 'strip'
                ? 'bg-red-700 text-amber-50 border-red-700 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:border-red-300'
            }`}
          >
            <RectangleVertical className="w-3.5 h-3.5 shrink-0" /> 四字直條
          </button>
          <button
            type="button"
            onClick={() => onChangeCouplet({ ...couplet, layout: 'set' })}
            className={`flex items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-xs font-semibold border transition ${
              couplet.layout === 'set'
                ? 'bg-red-700 text-amber-50 border-red-700 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:border-red-300'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5 shrink-0" /> 三件套
          </button>
        </div>
      </div>

      {/* Diamond 1-char / 4-char Strip / 3-Piece Set Settings */}
      {couplet.layout === 'diamond' ? (
        <div className="space-y-3 bg-red-50/40 rounded-2xl p-3.5 border border-red-200/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-900">斗方角度與單字</span>
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-stone-200">
              <button
                type="button"
                onClick={() =>
                  onChangeCouplet({ ...couplet, diamondRotated: true })
                }
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                  couplet.diamondRotated
                    ? 'bg-red-700 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                45° 菱形
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeCouplet({ ...couplet, diamondRotated: false })
                }
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
                  !couplet.diamondRotated
                    ? 'bg-red-700 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                方正斗方
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={2}
              value={couplet.diamondText}
              onChange={(e) =>
                onChangeCouplet({ ...couplet, diamondText: e.target.value })
              }
              placeholder="福"
              className="w-16 text-center rounded-xl border border-stone-300 bg-white py-1.5 text-base font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-red-600/30"
            />
            <div className="flex-1 flex flex-wrap gap-1.5">
              {COUPLET_DIAMOND_PRESETS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() =>
                    onChangeCouplet({ ...couplet, diamondText: ch })
                  }
                  className={`w-7 h-7 rounded-lg text-xs font-bold border transition ${
                    couplet.diamondText === ch
                      ? 'bg-red-700 text-amber-50 border-red-700'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-red-300'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : couplet.layout === 'strip' ? (
        /* Standalone 4-Char Vertical Strip (春條) Settings */
        <div className="space-y-3 bg-red-50/40 rounded-2xl p-3.5 border border-red-200/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-900">
              直條春條（寬短四字式）
            </span>
            <span className="text-[11px] font-medium text-stone-500">
              {(strokeCounts.strip ?? 0) > 0 ? `${strokeCounts.strip} 筆` : '空白'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={6}
              value={couplet.stripText}
              onChange={(e) => {
                const val = e.target.value;
                const len = Array.from(val.replace(/\s+/g, '')).length;
                onChangeCouplet({
                  ...couplet,
                  stripText: val,
                  stripCharCount: Math.max(2, Math.min(6, len || 4)),
                });
              }}
              placeholder="恭賀新喜"
              className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-bold tracking-widest text-stone-800 focus:outline-none focus:ring-2 focus:ring-red-600/30"
            />
            <span className="text-[11px] text-stone-500 shrink-0">
              {couplet.stripCharCount} 字
            </span>
          </div>

          <div className="pt-1 border-t border-red-200/70">
            <span className="text-[11px] text-stone-500 block mb-1.5">
              常用四字春條範本
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COUPLET_STRIP_PRESETS.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() =>
                    onChangeCouplet({
                      ...couplet,
                      stripText: phrase,
                      stripCharCount: Array.from(phrase).length,
                    })
                  }
                  className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition ${
                    couplet.stripText === phrase
                      ? 'bg-red-700 text-amber-50 border-red-700'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-red-400'
                  }`}
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* 3-Piece Set Settings (上聯 / 下聯 / 橫批) */
        <div className="space-y-3 bg-red-50/40 rounded-2xl p-3.5 border border-red-200/70">
          <span className="text-xs font-semibold text-red-900 block">
            分別書寫三件套（點擊切換畫布）
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'right', label: '上聯 (右)' },
                { id: 'left', label: '下聯 (左)' },
                { id: 'top', label: '橫批 (上)' },
              ] as { id: CoupletPiece; label: string }[]
            ).map((p) => {
              const active = couplet.activePiece === p.id;
              const count = strokeCounts[p.id] ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onChangeCouplet({ ...couplet, activePiece: p.id })
                  }
                  className={`py-2 px-1.5 rounded-xl text-xs font-semibold border transition flex flex-col items-center gap-0.5 ${
                    active
                      ? 'bg-red-700 text-amber-50 border-red-700 shadow-xs'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-red-300'
                  }`}
                >
                  <span>{p.label}</span>
                  <span
                    className={`text-[10px] ${
                      active ? 'text-amber-200' : 'text-stone-400'
                    }`}
                  >
                    {count > 0 ? `${count} 筆` : '空白'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Editable texts for trace reference */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-600 w-10 shrink-0">
                上聯
              </span>
              <input
                type="text"
                value={couplet.rightText}
                onChange={(e) => {
                  const val = e.target.value;
                  const len = Array.from(val.replace(/\s+/g, '')).length;
                  onChangeCouplet({
                    ...couplet,
                    rightText: val,
                    verticalCharCount: Math.max(4, Math.min(11, len || couplet.verticalCharCount)),
                  });
                }}
                className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-600 w-10 shrink-0">
                下聯
              </span>
              <input
                type="text"
                value={couplet.leftText}
                onChange={(e) =>
                  onChangeCouplet({ ...couplet, leftText: e.target.value })
                }
                className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-600 w-10 shrink-0">
                橫批
              </span>
              <input
                type="text"
                value={couplet.topText}
                onChange={(e) => {
                  const val = e.target.value;
                  const len = Array.from(val.replace(/\s+/g, '')).length;
                  onChangeCouplet({
                    ...couplet,
                    topText: val,
                    horizontalCharCount: Math.max(2, Math.min(7, len || couplet.horizontalCharCount)),
                  });
                }}
                className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
              />
            </div>
          </div>

          {/* Horizontal banner direction */}
          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="text-stone-600 font-medium">橫批書寫方向</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() =>
                  onChangeCouplet({ ...couplet, horizontalOrder: 'rtl' })
                }
                className={`px-2 py-0.5 rounded-lg border transition ${
                  couplet.horizontalOrder === 'rtl'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-stone-600 border-stone-200'
                }`}
              >
                ← 傳統右起
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeCouplet({ ...couplet, horizontalOrder: 'ltr' })
                }
                className={`px-2 py-0.5 rounded-lg border transition ${
                  couplet.horizontalOrder === 'ltr'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-stone-600 border-stone-200'
                }`}
              >
                現代左起 →
              </button>
            </div>
          </div>

          {/* Classic Couplet Presets */}
          <div className="pt-1 border-t border-red-200/70">
            <span className="text-[11px] text-stone-500 block mb-1.5">
              經典春聯範本
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COUPLET_SET_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    onChangeCouplet({
                      ...couplet,
                      rightText: preset.right,
                      leftText: preset.left,
                      topText: preset.top,
                      verticalCharCount: Array.from(preset.right).length,
                      horizontalCharCount: Array.from(preset.top).length,
                    })
                  }
                  className="px-2 py-1 rounded-lg bg-white border border-stone-200 hover:border-red-400 text-[11px] font-medium text-stone-700 transition"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Visual Options (Gold Border / Faint Guide / Trace Text) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() =>
            onChangeCouplet({ ...couplet, showBorder: !couplet.showBorder })
          }
          className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-semibold transition ${
            couplet.showBorder
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-white text-stone-600 border-stone-200'
          }`}
        >
          <Frame className="w-3.5 h-3.5" />
          金邊裝飾
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeCouplet({ ...couplet, showGuide: !couplet.showGuide })
          }
          className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-semibold transition ${
            couplet.showGuide
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-white text-stone-600 border-stone-200'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          {couplet.showGuide ? '輔助線開' : '無格子'}
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeCouplet({ ...couplet, showTrace: !couplet.showTrace })
          }
          className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-semibold transition ${
            couplet.showTrace
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-white text-stone-600 border-stone-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          臨摹底字
        </button>
      </div>

      {/* Shared Paper Material Quick Picker */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-red-600" /> 春聯紙面（與紙張設定共用）
          </span>
          <button
            type="button"
            onClick={onOpenPaperDrawer}
            className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 flex items-center gap-1"
          >
            <Palette className="w-3 h-3" /> 換其他紙 / 自訂
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {coupletPapers.map((mat) => {
            const active = paper.material === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => selectQuickPaper(mat.id)}
                className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition ${
                  active
                    ? 'border-red-700 ring-2 ring-amber-400/50 bg-red-50/70'
                    : 'border-stone-200 hover:border-red-300 bg-white'
                }`}
              >
                <span
                  className="w-full h-6 rounded-md border border-black/15"
                  style={{ backgroundColor: mat.baseColor }}
                />
                <span className="text-[10px] font-medium text-stone-700 truncate w-full text-center">
                  {mat.label}
                </span>
              </button>
            );
          })}
        </div>

        {showGoldSlider && (
          <div className="rounded-xl p-2.5 bg-amber-50/70 border border-amber-300/60 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="font-semibold text-amber-900">碎金顆粒大小</span>
              <span className="font-mono text-amber-800">
                {Math.round((paper.goldFlakeScale ?? 1.0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={paper.goldFlakeScale ?? 1.0}
              onChange={(e) =>
                onChangePaper({ ...paper, goldFlakeScale: Number(e.target.value) })
              }
              className="w-full accent-amber-600"
            />
          </div>
        )}
      </div>
    </div>
  );
};
