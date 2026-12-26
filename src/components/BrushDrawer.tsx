import React from 'react';
import { Hand, PenTool, Sparkles } from 'lucide-react';
import { BRUSH_PRESETS, INK_COLORS } from '../data/presets';
import type { BrushSettings, BrushType } from '../types';

interface BrushDrawerProps {
  brush: BrushSettings;
  onChange: (next: BrushSettings) => void;
}

export const BrushDrawer: React.FC<BrushDrawerProps> = ({ brush, onChange }) => {
  const activeMeta =
    BRUSH_PRESETS.find((b) => b.type === brush.type) ?? BRUSH_PRESETS[0];

  const selectBrushType = (type: BrushType) => {
    const preset = BRUSH_PRESETS.find((b) => b.type === type);
    if (!preset) return;
    onChange({
      ...brush,
      type,
      size: preset.defaultSize,
      pressureStrength: preset.defaultPressure,
      hardness: preset.defaultHardness,
      opacity: preset.defaultOpacity,
    });
  };

  return (
    <div className="space-y-5">
      {/* Brush Mode Grid */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5" /> 筆刷與材質
          </span>
          <span className="text-[11px] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full">
            {activeMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-4 gap-2">
          {BRUSH_PRESETS.map((preset) => {
            const active = brush.type === preset.type;
            return (
              <button
                key={preset.type}
                type="button"
                onClick={() => selectBrushType(preset.type)}
                className={`px-2 py-2.5 rounded-xl text-xs font-medium border transition-all text-center ${
                  active
                    ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm scale-[1.01]'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400 hover:bg-stone-50'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-stone-500 leading-relaxed">
          {activeMeta.description}
        </p>
      </div>

      {/* Ink Colors */}
      {brush.type !== 'eraser' && (
        <div>
          <span className="block text-xs font-semibold text-stone-500 uppercase tracking-wider mb-2">
            墨色與筆色
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {INK_COLORS.map((c) => {
              const selected = brush.color.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => onChange({ ...brush, color: c.hex })}
                  title={c.name}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    selected
                      ? 'border-amber-600 scale-110 ring-2 ring-amber-400/50'
                      : 'border-stone-300 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}

            <label
              className="relative w-8 h-8 rounded-full border-2 border-dashed border-stone-400 flex items-center justify-center cursor-pointer overflow-hidden hover:border-stone-600"
              title="自訂顏色"
            >
              <Sparkles className="w-3.5 h-3.5 text-stone-600 pointer-events-none" />
              <input
                type="color"
                value={brush.color}
                onChange={(e) => onChange({ ...brush, color: e.target.value })}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* Sliders */}
      <div className="space-y-3.5 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-stone-600 font-medium">筆尖粗細</span>
            <span className="font-mono text-stone-500">{brush.size.toFixed(1)} px</span>
          </div>
          <input
            type="range"
            min={1.5}
            max={56}
            step={0.5}
            value={brush.size}
            onChange={(e) => onChange({ ...brush, size: Number(e.target.value) })}
            className="w-full accent-stone-900"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-stone-600 font-medium">壓感強度 (提按靈敏度)</span>
            <span className="font-mono text-stone-500">
              {Math.round(brush.pressureStrength * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={brush.pressureStrength}
            onChange={(e) =>
              onChange({ ...brush, pressureStrength: Number(e.target.value) })
            }
            className="w-full accent-stone-900"
          />
        </div>

        {brush.type !== 'eraser' && (
          <>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-600 font-medium">筆毫軟硬度 (軟筆 ↔ 硬筆)</span>
                <span className="font-mono text-stone-500">
                  {brush.hardness < 0.35
                    ? '極軟'
                    : brush.hardness < 0.7
                      ? '適中'
                      : '硬挺'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={brush.hardness}
                onChange={(e) =>
                  onChange({ ...brush, hardness: Number(e.target.value) })
                }
                className="w-full accent-stone-900"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-stone-600 font-medium">墨色濃淡 (不透明度)</span>
                <span className="font-mono text-stone-500">
                  {Math.round(brush.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.12}
                max={1}
                step={0.02}
                value={brush.opacity}
                onChange={(e) =>
                  onChange({ ...brush, opacity: Number(e.target.value) })
                }
                className="w-full accent-stone-900"
              />
            </div>
          </>
        )}
      </div>

      {/* Stylus Palm Rejection */}
      <label className="flex items-center justify-between p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 cursor-pointer">
        <div className="flex items-center gap-2.5">
          <Hand className="w-4 h-4 text-amber-800 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-stone-800">
              手寫筆防誤觸模式 (僅感應筆尖)
            </div>
            <div className="text-[11px] text-stone-500">
              開啟後將忽略手指觸控，適合 Apple Pencil / S-Pen 靠掌書寫
            </div>
          </div>
        </div>
        <input
          type="checkbox"
          checked={brush.palmRejection}
          onChange={(e) =>
            onChange({ ...brush, palmRejection: e.target.checked })
          }
          className="w-4 h-4 accent-stone-900 rounded"
        />
      </label>
    </div>
  );
};
