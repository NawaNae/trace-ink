import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Grid3X3,
  ImagePlus,
  Moon,
  MoveHorizontal,
  MoveVertical,
  Palette,
  RotateCcw,
  Scan,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  getHexLuminance,
  GRID_TYPES,
  PAPER_MATERIALS,
  paperHasGoldFlakes,
} from '../data/presets';
import type { PaperMaterial, PaperSettings, WorkspaceMode } from '../types';

interface PaperDrawerProps {
  workspaceMode?: WorkspaceMode;
  paper: PaperSettings;
  customBgPreviewUrl: string | null;
  onChange: (next: PaperSettings) => void;
  onPaperThemeHint?: (isDark: boolean, material: PaperMaterial) => void;
  onUploadCustomBg: (file: File) => Promise<void>;
  onClearCustomBg: () => Promise<void>;
}

const CUSTOM_BG_SWATCHES = [
  '#f6f1e5',
  '#efe4d0',
  '#e6efe8',
  '#e8eef6',
  '#f5e8eb',
  '#262626',
  '#1e293b',
  '#231f20',
];

export const PaperDrawer: React.FC<PaperDrawerProps> = ({
  workspaceMode = 'practice',
  paper,
  customBgPreviewUrl,
  onChange,
  onPaperThemeHint,
  onUploadCustomBg,
  onClearCustomBg,
}) => {
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const isCoupletMode = workspaceMode === 'couplet';
  const isCardMode = workspaceMode === 'card';
  const currentMeta = PAPER_MATERIALS.find((m) => m.id === paper.material);
  const isCurrentCoupletPaper = Boolean(currentMeta?.isCoupletPaper);
  const isCurrentRegularPaper = Boolean(currentMeta && !currentMeta.isCoupletPaper);

  const [expandCoupletInPractice, setExpandCoupletInPractice] = useState<boolean>(
    isCurrentCoupletPaper
  );
  const [expandRegularInCouplet, setExpandRegularInCouplet] = useState<boolean>(
    isCurrentRegularPaper
  );

  const selectMaterial = (material: PaperMaterial) => {
    const meta = PAPER_MATERIALS.find((m) => m.id === material);
    if (!meta) return;
    onChange({
      ...paper,
      material,
      gridColor: meta.defaultGridColor,
      // Couplet papers default cleanly to no grid (無格子)
      ...(meta.isCoupletPaper ? { gridType: 'none' } : {}),
    });
    onPaperThemeHint?.(meta.isDark, material);
  };

  const selectCustomColor = (hex: string) => {
    const isDark = getHexLuminance(hex) < 0.42;
    onChange({
      ...paper,
      material: 'custom',
      customBgColor: hex,
    });
    onPaperThemeHint?.(isDark, 'custom');
  };

  const handleBgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onUploadCustomBg(file);
  };

  const lightPapers = PAPER_MATERIALS.filter((m) => !m.isDark && !m.isCoupletPaper);
  const coupletPapers = PAPER_MATERIALS.filter((m) => m.isCoupletPaper);
  const darkPapers = PAPER_MATERIALS.filter((m) => m.isDark && !m.isCoupletPaper);
  const showGoldFlakeSlider = paperHasGoldFlakes(paper.material);

  const coupletPaperGrid = (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {coupletPapers.map((mat) => {
        const active = paper.material === mat.id;
        return (
          <button
            key={mat.id}
            type="button"
            onClick={() => selectMaterial(mat.id)}
            className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all ${
              active
                ? 'border-red-700 ring-2 ring-amber-400/50 bg-red-50/60'
                : 'border-stone-200 hover:border-red-300 bg-white'
            }`}
          >
            <span
              className="relative w-full h-7 rounded-lg border border-black/15 shadow-inner overflow-hidden"
              style={{ backgroundColor: mat.baseColor }}
            >
              {mat.hasGoldFlakes && (
                <span
                  className="absolute inset-0 opacity-75"
                  style={{
                    backgroundImage:
                      'radial-gradient(#f5d061 0.8px, transparent 0.8px), radial-gradient(#e5b842 1px, transparent 1px)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 6px 6px',
                  }}
                />
              )}
            </span>
            <span className="text-[11px] font-medium text-stone-700 truncate w-full text-center">
              {mat.label}
            </span>
          </button>
        );
      })}
    </div>
  );

  const regularPaperSections = (
    <div className="space-y-4">
      {/* Light Paper Materials */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Sun className="w-3.5 h-3.5 text-amber-600" /> 亮色真實紙紋（配深色墨）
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
    </div>
  );

  return (
    <div className="space-y-5">
      {isCoupletMode ? (
        <>
          {/* Couplet Mode Primary: Spring Couplet Red Papers */}
          <div>
            <span className="text-xs font-semibold text-red-700 uppercase tracking-wider flex items-center gap-1.5 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-red-600" /> 春聯紅紙（無格子）
            </span>
            {coupletPaperGrid}
          </div>

          {/* Adjustable Gold Flake Particle Size */}
          {showGoldFlakeSlider && (
            <div className="rounded-2xl p-3 bg-amber-50/70 border border-amber-300/60 space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" /> 碎金顆粒大小
                </span>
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
                  onChange({ ...paper, goldFlakeScale: Number(e.target.value) })
                }
                className="w-full accent-amber-600"
              />
              <p className="text-[10px] text-amber-800/80">
                自然大小交錯分佈（細金粉＋微碎金箔），已限制上限以免干擾筆畫
              </p>
            </div>
          )}

          {/* Collapsible Regular Papers in Couplet Mode */}
          <div className="rounded-2xl border border-stone-200/90 bg-stone-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setExpandRegularInCouplet((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-100/80 transition"
            >
              <span className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-600" />
                一般紙材（亮色 / 暗色宣紙 · 共用）
              </span>
              <span className="flex items-center gap-1 text-[11px] text-stone-400 font-normal">
                {expandRegularInCouplet ? '收合' : '展開'}
                {expandRegularInCouplet ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </span>
            </button>
            {expandRegularInCouplet && (
              <div className="px-3.5 pb-3.5 pt-1 border-t border-stone-200/70">
                {regularPaperSections}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Practice Mode Primary: Light & Dark Papers */}
          {regularPaperSections}

          {/* Adjustable Gold Flake Particle Size */}
          {showGoldFlakeSlider && (
            <div className="rounded-2xl p-3 bg-amber-50/70 border border-amber-300/60 space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" /> 碎金顆粒大小
                </span>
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
                  onChange({ ...paper, goldFlakeScale: Number(e.target.value) })
                }
                className="w-full accent-amber-600"
              />
              <p className="text-[10px] text-amber-800/80">
                自然大小交錯分佈（細金粉＋微碎金箔），已限制上限以免干擾筆畫
              </p>
            </div>
          )}

          {/* Collapsible Spring Couplet Red Papers in Practice Mode */}
          <div className="rounded-2xl border border-red-200/75 bg-red-50/35 overflow-hidden">
            <button
              type="button"
              onClick={() => setExpandCoupletInPractice((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-50/70 transition"
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-red-600" />
                春聯紅紙（無格子 · 共用紙材）
              </span>
              <span className="flex items-center gap-1 text-[11px] text-red-500/80 font-normal">
                {expandCoupletInPractice ? '收合' : '展開'}
                {expandCoupletInPractice ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </span>
            </button>
            {expandCoupletInPractice && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-red-200/60">
                {coupletPaperGrid}
              </div>
            )}
          </div>
        </>
      )}

      {/* Custom Background Color & Image */}
      <div
        className={`rounded-2xl p-3.5 border space-y-3 transition ${
          paper.material === 'custom'
            ? 'bg-amber-50/50 border-amber-500/70'
            : 'bg-stone-50 border-stone-200/80'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-amber-600" /> 自訂背景（純色 / 圖片）
          </span>
          {paper.material === 'custom' && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-600 text-white">
              使用中
            </span>
          )}
        </div>

        {/* Custom Color Swatches + Picker */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          {CUSTOM_BG_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => selectCustomColor(hex)}
              className={`w-6 h-6 rounded-full border transition ${
                paper.material === 'custom' &&
                (paper.customBgColor || '').toLowerCase() === hex
                  ? 'border-stone-900 scale-110 ring-2 ring-amber-400/60'
                  : 'border-stone-300'
              }`}
              style={{ backgroundColor: hex }}
              title={`自訂背景色 ${hex}`}
            />
          ))}
          <input
            type="color"
            value={paper.customBgColor || '#f6f1e5'}
            onChange={(e) => selectCustomColor(e.target.value)}
            className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
            title="挑選任意背景色"
          />
        </div>

        {/* Custom Background Image Upload */}
        <div className="space-y-2 pt-1 border-t border-stone-200/80">
          <input
            ref={bgFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleBgFileChange}
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bgFileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-700 transition"
            >
              <ImagePlus className="w-3.5 h-3.5 text-amber-600" />
              {customBgPreviewUrl ? '更換背景圖片' : '上傳自訂背景圖片'}
            </button>
            {customBgPreviewUrl && (
              <button
                type="button"
                onClick={onClearCustomBg}
                className="p-2 rounded-xl bg-white hover:bg-red-50 border border-stone-300 text-stone-500 hover:text-red-600 transition"
                title="移除背景圖片"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {customBgPreviewUrl && (
            <div className="space-y-2">
              <div
                onClick={() => onChange({ ...paper, material: 'custom' })}
                className="relative h-16 w-full rounded-xl overflow-hidden border border-stone-300 cursor-pointer"
                title="點擊套用自訂圖片背景"
              >
                <img
                  src={customBgPreviewUrl}
                  alt="自訂背景預覽"
                  className="w-full h-full object-cover"
                  style={{ opacity: paper.customBgImageOpacity ?? 1 }}
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-stone-600">背景圖片透明度</span>
                  <span className="font-mono text-stone-500">
                    {Math.round((paper.customBgImageOpacity ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={paper.customBgImageOpacity ?? 1}
                  onChange={(e) =>
                    onChange({
                      ...paper,
                      material: 'custom',
                      customBgImageOpacity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-stone-900"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Practice-only Grid, Scroll & Writing Direction Controls */}
      {!isCoupletMode && !isCardMode && (
        <>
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

      {/* Layout Mode: Paged vs Continuous Infinite Scroll */}
      <div className="space-y-2.5 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
        <span className="block text-xs font-semibold text-stone-500 uppercase tracking-wider">
          紙張捲動模式
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...paper, layoutMode: 'paged' })}
            className={`py-2 px-2 rounded-xl text-xs font-medium border transition ${
              (paper.layoutMode ?? 'paged') === 'paged'
                ? 'bg-stone-900 text-amber-50 border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            分頁模式
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...paper,
                layoutMode: 'scroll',
                scrollLineCells: paper.scrollLineCells ?? 5,
                verticalOrder:
                  paper.direction === 'vertical'
                    ? paper.verticalOrder ?? 'ltr'
                    : paper.verticalOrder,
              })
            }
            className={`py-2 px-2 rounded-xl text-xs font-medium border transition ${
              paper.layoutMode === 'scroll'
                ? 'bg-stone-900 text-amber-50 border-stone-900'
                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
            }`}
          >
            連續捲軸（無限延展）
          </button>
        </div>

        {paper.layoutMode === 'scroll' && (
          <div className="pt-1 space-y-2">
            {paper.autoWrapInMargins !== false ? (
              <div className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-xl px-2.5 py-1.5">
                已開啟「頁邊內自動換行」：將依目前頁邊距與字格大小自動計算每行字數（關閉自動換行即可手動鎖定字數）
              </div>
            ) : (
              <>
                <div className="flex justify-between text-xs">
                  <span className="text-stone-600 font-medium">
                    {paper.direction === 'horizontal'
                      ? '每列字數（無限往下）'
                      : (paper.verticalOrder ?? 'rtl') === 'ltr'
                        ? '每行字數（無限往右）'
                        : '每行字數（無限往左）'}
                  </span>
                  <span className="font-mono text-stone-700 font-semibold">
                    {paper.scrollLineCells ?? 5} 字
                  </span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={16}
                  step={1}
                  value={paper.scrollLineCells ?? 5}
                  onChange={(e) =>
                    onChange({ ...paper, scrollLineCells: Number(e.target.value) })
                  }
                  className="w-full accent-stone-900"
                />
                <div className="flex items-center gap-1.5">
                  {[4, 5, 6, 7, 8, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChange({ ...paper, scrollLineCells: n })}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-mono border transition ${
                        (paper.scrollLineCells ?? 5) === n
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Page Margins & Auto-Wrap inside Margins (Tablet Edge Ergonomics) */}
      <div className="space-y-3 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/70">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
            <Scan className="w-3.5 h-3.5 text-amber-600" /> 頁邊距與自動換行
          </span>
          {((paper.pageMarginTop ?? 0) > 0 ||
            (paper.pageMarginBottom ?? 0) > 0 ||
            (paper.pageMarginLeft ?? 0) > 0 ||
            (paper.pageMarginRight ?? 0) > 0) && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...paper,
                  pageMarginTop: 0,
                  pageMarginBottom: 0,
                  pageMarginLeft: 0,
                  pageMarginRight: 0,
                })
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-stone-200 text-[10px] font-semibold text-stone-600 hover:text-stone-900 transition"
            >
              <RotateCcw className="w-3 h-3" /> 重設
            </button>
          )}
        </div>

        <p className="text-[11px] text-stone-500 leading-relaxed">
          平板邊緣不好書寫時，可往內推擠字格與臨摹字，避免貼邊落筆。
        </p>

        {/* Quick Margin Presets */}
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: '預設', t: 0, b: 0, l: 0, r: 0 },
            { label: '舒適 32', t: 24, b: 24, l: 32, r: 32 },
            { label: '平板 64', t: 40, b: 40, l: 64, r: 64 },
            { label: '左右內縮', t: 20, b: 20, l: 96, r: 96 },
          ].map((preset) => {
            const active =
              (paper.pageMarginTop ?? 0) === preset.t &&
              (paper.pageMarginBottom ?? 0) === preset.b &&
              (paper.pageMarginLeft ?? 0) === preset.l &&
              (paper.pageMarginRight ?? 0) === preset.r;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onChange({
                    ...paper,
                    pageMarginTop: preset.t,
                    pageMarginBottom: preset.b,
                    pageMarginLeft: preset.l,
                    pageMarginRight: preset.r,
                  })
                }
                className={`py-1.5 px-1 rounded-xl text-[11px] font-semibold border transition ${
                  active
                    ? 'bg-stone-900 text-amber-50 border-stone-900'
                    : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* 4-Side Sliders: Top / Bottom / Left / Right */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {(
            [
              { key: 'pageMarginTop', label: '上頁邊' },
              { key: 'pageMarginBottom', label: '下頁邊' },
              { key: 'pageMarginLeft', label: '左頁邊' },
              { key: 'pageMarginRight', label: '右頁邊' },
            ] as const
          ).map(({ key, label }) => {
            const val = paper[key] ?? 0;
            return (
              <div key={key}>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-stone-600 font-medium">{label}</span>
                  <span className="font-mono text-stone-500">{val} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={4}
                  value={val}
                  onChange={(e) =>
                    onChange({ ...paper, [key]: Number(e.target.value) })
                  }
                  className="w-full accent-stone-900"
                />
              </div>
            );
          })}
        </div>

        {/* Auto-Wrap inside Page Margins Toggle */}
        <label className="flex items-start gap-2 pt-1.5 border-t border-stone-200/80 cursor-pointer">
          <input
            type="checkbox"
            checked={paper.autoWrapInMargins !== false}
            onChange={(e) =>
              onChange({ ...paper, autoWrapInMargins: e.target.checked })
            }
            className="mt-0.5 accent-amber-600"
          />
          <span className="text-[11px] text-stone-700 leading-snug">
            <span className="font-semibold">頁邊範圍內依字體大小自動換行</span>
            <span className="block text-[10px] text-stone-500 mt-0.5">
              自動依頁邊寬高與字級折行（支援字格、無格、捲軸與自由文字區塊）
            </span>
          </span>
        </label>
      </div>

      {/* Writing Direction & Progression Order */}
      <div className="space-y-2.5">
        <span className="block text-xs font-semibold text-stone-500 uppercase tracking-wider">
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
            <MoveVertical className="w-3.5 h-3.5" /> 直排書寫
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
            <MoveHorizontal className="w-3.5 h-3.5" /> 橫排書寫
          </button>
        </div>

        {/* Sub-direction: Horizontal LTR/RTL or Vertical RTL/LTR */}
        {paper.direction === 'horizontal' ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...paper, horizontalOrder: 'ltr' })}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-medium border transition ${
                (paper.horizontalOrder ?? 'ltr') === 'ltr'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
              }`}
            >
              橫書往右 →（預設）
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...paper, horizontalOrder: 'rtl' })}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-medium border transition ${
                paper.horizontalOrder === 'rtl'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
              }`}
            >
              ← 橫書往左（古體）
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...paper, verticalOrder: 'rtl' })}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-medium border transition ${
                (paper.verticalOrder ?? 'rtl') === 'rtl'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
              }`}
            >
              ← 直排往左（傳統）
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...paper, verticalOrder: 'ltr' })}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-medium border transition ${
                paper.verticalOrder === 'ltr'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
              }`}
            >
              直排往右 →（捲軸）
            </button>
          </div>
        )}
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
        </>
      )}
    </div>
  );
};
