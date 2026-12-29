import React, { useState } from 'react';
import { Eraser, PenTool, Sparkles } from 'lucide-react';
import {
  BRUSH_PRESETS,
  DARK_INK_COLORS,
  LIGHT_INK_COLORS,
  METALLIC_INK_COLORS,
} from '../data/presets';
import type { BrushSettings, BrushType, EraserMode, InkFinish } from '../types';

interface BrushDrawerProps {
  brush: BrushSettings;
  isDarkPaper: boolean;
  lastDrawingBrushType?: BrushType;
  onReturnToDrawingBrush?: () => void;
  onChange: (next: BrushSettings) => void;
}

export const BrushDrawer: React.FC<BrushDrawerProps> = ({
  brush,
  isDarkPaper,
  lastDrawingBrushType,
  onReturnToDrawingBrush,
  onChange,
}) => {
  const [showOtherTone, setShowOtherTone] = useState(false);

  const drawingPresets = BRUSH_PRESETS.filter((b) => b.type !== 'eraser');
  const activeMeta =
    BRUSH_PRESETS.find((b) => b.type === brush.type) ?? drawingPresets[0];
  const lastPenMeta =
    drawingPresets.find((b) => b.type === lastDrawingBrushType) ?? drawingPresets[0];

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

  // High-contrast opposite palette first: dark paper -> light inks, light paper -> dark inks
  const primaryInks = isDarkPaper ? LIGHT_INK_COLORS : DARK_INK_COLORS;
  const secondaryInks = isDarkPaper ? DARK_INK_COLORS : LIGHT_INK_COLORS;

  const eraserModes: { id: EraserMode; label: string; desc: string }[] = [
    { id: 'stroke', label: '筆畫刪除', desc: '碰到整筆即刪除（預設）' },
    { id: 'lasso', label: '圈選刪除', desc: '畫圈包圍多筆一次刪除' },
    { id: 'pixel', label: '局部擦除', desc: '像傳統橡皮擦局部擦掉' },
  ];

  return (
    <div className="space-y-5">
      {/* Return banner when currently in independent Eraser mode */}
      {brush.type === 'eraser' && onReturnToDrawingBrush && (
        <div className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 bg-amber-50 border border-amber-300/80">
          <div className="text-xs text-amber-900">
            <span className="font-semibold">目前為橡皮擦模式</span>
            <span className="text-amber-700 ml-1">（上次：{lastPenMeta.shortLabel}）</span>
          </div>
          <button
            type="button"
            onClick={onReturnToDrawingBrush}
            className="px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition"
          >
            切回{lastPenMeta.shortLabel}
          </button>
        </div>
      )}

      {/* Brush Mode Grid (Eraser is an independent dock button) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5" /> 筆刷與材質 ({drawingPresets.length})
          </span>
          <span className="text-[11px] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full">
            {activeMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {drawingPresets.map((preset) => {
            const active = brush.type === preset.type;
            const isRemembered =
              brush.type === 'eraser' && lastDrawingBrushType === preset.type;
            return (
              <button
                key={preset.type}
                type="button"
                onClick={() => selectBrushType(preset.type)}
                className={`px-1.5 py-2 rounded-xl text-xs font-medium border transition-all text-center ${
                  active
                    ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-sm scale-[1.01]'
                    : isRemembered
                      ? 'bg-amber-50 text-amber-900 border-amber-400 ring-1 ring-amber-300'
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

      {/* Eraser Mode Selector (when Eraser is selected) */}
      {brush.type === 'eraser' && (
        <div className="space-y-2">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <Eraser className="w-3.5 h-3.5" /> 橡皮擦模式
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {eraserModes.map((m) => {
              const active = (brush.eraserMode || 'stroke') === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ ...brush, eraserMode: m.id })}
                  className={`p-2 rounded-xl border text-center transition ${
                    active
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.label}</div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-stone-500">
            {eraserModes.find((m) => m.id === (brush.eraserMode || 'stroke'))?.desc}
          </p>
        </div>
      )}

      {/* Ink Colors (Opposite-contrast palette recommended first) */}
      {brush.type !== 'eraser' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              {isDarkPaper ? '暗紙推薦淺墨' : '亮紙推薦深墨（多款黑墨）'}
            </span>
            <button
              type="button"
              onClick={() => setShowOtherTone((v) => !v)}
              className="text-[11px] text-amber-700 hover:text-amber-800 font-medium"
            >
              {showOtherTone
                ? '隱藏另一色系'
                : isDarkPaper
                  ? '顯示深色墨'
                  : '顯示淺色墨'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {primaryInks.map((c) => {
              const selected =
                brush.color.toLowerCase() === c.hex.toLowerCase() &&
                (brush.finish ?? 'standard') === 'standard';
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() =>
                    onChange({ ...brush, color: c.hex, finish: 'standard' })
                  }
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

          {/* Metallic & Glitter Pigments (金漆 / 銀漆 / 金蔥 / 銀蔥) */}
          <div className="pt-2.5 border-t border-stone-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" /> 金屬漆 · 金蔥銀蔥
              </span>
              <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                {(
                  [
                    { id: 'standard', label: '一般' },
                    { id: 'metallic', label: '金屬漆' },
                    { id: 'glitter', label: '閃亮蔥' },
                  ] as { id: InkFinish; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChange({ ...brush, finish: f.id })}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
                      (brush.finish ?? 'standard') === f.id
                        ? 'bg-stone-900 text-amber-100 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {METALLIC_INK_COLORS.map((c) => {
                const selected =
                  brush.color.toLowerCase() === c.hex.toLowerCase() &&
                  (brush.finish ?? 'standard') === (c.finish ?? 'metallic');
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...brush,
                        color: c.hex,
                        finish: c.finish ?? 'metallic',
                      })
                    }
                    title={c.name}
                    aria-label={c.name}
                    className={`relative w-8 h-8 rounded-full border-2 transition-transform ${
                      selected
                        ? 'border-amber-600 scale-110 ring-2 ring-amber-400/50'
                        : 'border-stone-300 hover:scale-105'
                    }`}
                    style={{
                      background: c.swatchGradient || c.hex,
                    }}
                  >
                    {c.finish === 'glitter' && (
                      <span className="pointer-events-none absolute -top-0.5 -right-0.5 text-[9px] leading-none text-amber-200 drop-shadow">
                        ✦
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {showOtherTone && (
            <div className="pt-2 border-t border-stone-200/80">
              <span className="block text-[11px] text-stone-400 mb-1.5">
                {isDarkPaper ? '深色墨系' : '淺色墨系'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {secondaryInks.map((c) => {
                  const selected =
                    brush.color.toLowerCase() === c.hex.toLowerCase() &&
                    (brush.finish ?? 'standard') === 'standard';
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() =>
                        onChange({ ...brush, color: c.hex, finish: 'standard' })
                      }
                      title={c.name}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        selected
                          ? 'border-amber-600 scale-110 ring-2 ring-amber-400/50'
                          : 'border-stone-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sliders */}
      <div className="space-y-3.5 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-stone-600 font-medium">
              {brush.type === 'eraser' ? '橡皮擦感應範圍' : '筆尖粗細'}
            </span>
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

        {brush.type !== 'eraser' && (
          <>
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
    </div>
  );
};
