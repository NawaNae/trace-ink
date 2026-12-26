import React from 'react';
import { Grid3X3, Moon, MoveHorizontal, MoveVertical, Sun } from 'lucide-react';
import { GRID_TYPES, PAPER_MATERIALS } from '../data/presets';
import type { PaperMaterial, PaperSettings } from '../types';

interface PaperDrawerProps {
  paper: PaperSettings;
  onChange: (next: PaperSettings) => void;
  onPaperThemeHint?: (isDark: boolean, material: PaperMaterial) => void;
}

export const PaperDrawer: React.FC<PaperDrawerProps> = ({
  paper,
  onChange,
  onPaperThemeHint,
}) => {
  const selectMaterial = (material: PaperMaterial) => {
    const meta = PAPER_MATERIALS.find((m) => m.id === material);
    if (!meta) return;
    onChange({
      ...paper,
      material,
      gridColor: meta.defaultGridColor,
    });
    onPaperThemeHint?.(meta.isDark, material);
  };

  const lightPapers = PAPER_MATERIALS.filter((m) => !m.isDark);
  const darkPapers = PAPER_MATERIALS.filter((m) => m.isDark);

  return (
    <div className="space-y-5">
      {/* Light Paper Materials */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Sun className="w-3.5 h-3.5 text-amber-600" /> 亮色紙張（配深色墨）
        </span>
        <div className="grid grid-cols-3 gap-2">
          {lightPapers.map((mat) => {
            const active = paper.material === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => selectMaterial(mat.id)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                  active
                    ? 'border-stone-900 ring-2 ring-amber-500/30 bg-amber-50/50'
                    : 'border-stone-200 hover:border-stone-400 bg-white'
                }`}
              >
                <span
                  className="w-full h-7 rounded-lg border border-black/10 shadow-inner"
                  style={{ backgroundColor: mat.baseColor }}
                />
                <span className="text-[11px] font-medium text-stone-700 truncate w-full text-center">
                  {mat.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dark Paper Materials */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Moon className="w-3.5 h-3.5 text-indigo-500" /> 暗色紙張（配淺色 / 金墨）
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {darkPapers.map((mat) => {
            const active = paper.material === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => selectMaterial(mat.id)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
                  active
                    ? 'border-amber-600 ring-2 ring-amber-500/30 bg-amber-50/50'
                    : 'border-stone-200 hover:border-stone-400 bg-white'
                }`}
              >
                <span
                  className="w-full h-7 rounded-lg border border-white/15 shadow-inner"
                  style={{ backgroundColor: mat.baseColor }}
                />
                <span className="text-[11px] font-medium text-stone-700 truncate w-full text-center">
                  {mat.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid Types */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Grid3X3 className="w-3.5 h-3.5" /> 格線樣式
        </span>
        <div className="grid grid-cols-3 gap-2">
          {GRID_TYPES.map((g) => {
            const active = paper.gridType === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onChange({ ...paper, gridType: g.id })}
                className={`px-2 py-2 rounded-xl text-xs font-medium border transition-all ${
                  active
                    ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Writing Direction */}
      <div>
        <span className="block text-xs font-semibold text-stone-500 uppercase tracking-wider mb-2">
          書寫排版方向
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...paper, direction: 'vertical' })}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition ${
              paper.direction === 'vertical'
                ? 'bg-stone-900 text-amber-50 border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            <MoveVertical className="w-3.5 h-3.5" /> 直排（右至左）
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...paper, direction: 'horizontal' })}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition ${
              paper.direction === 'horizontal'
                ? 'bg-stone-900 text-amber-50 border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            <MoveHorizontal className="w-3.5 h-3.5" /> 橫排（左至右）
          </button>
        </div>
      </div>

      {/* Grid Size & Opacity */}
      <div className="space-y-3.5 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-stone-600 font-medium">字格 / 行距大小</span>
            <span className="font-mono text-stone-500">{paper.gridSize} px</span>
          </div>
          <input
            type="range"
            min={44}
            max={156}
            step={4}
            value={paper.gridSize}
            onChange={(e) =>
              onChange({ ...paper, gridSize: Number(e.target.value) })
            }
            className="w-full accent-stone-900"
          />
        </div>

        {paper.gridType !== 'none' && (
          <>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-600 font-medium">格線透明度</span>
                <span className="font-mono text-stone-500">
                  {Math.round(paper.gridOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.9}
                step={0.04}
                value={paper.gridOpacity}
                onChange={(e) =>
                  onChange({ ...paper, gridOpacity: Number(e.target.value) })
                }
                className="w-full accent-stone-900"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-stone-600 font-medium">格線顏色</span>
              <div className="flex items-center gap-2">
                {['#c2594a', '#94a3b8', '#4b5563', '#2e7d32', '#a6894b', '#60a5fa'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ ...paper, gridColor: c })}
                    className={`w-6 h-6 rounded-full border ${
                      paper.gridColor.toLowerCase() === c
                        ? 'border-stone-900 scale-110'
                        : 'border-stone-300'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={paper.gridColor}
                  onChange={(e) => onChange({ ...paper, gridColor: e.target.value })}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                  title="自訂格線色"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
