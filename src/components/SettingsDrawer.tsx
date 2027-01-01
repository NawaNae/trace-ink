import React from 'react';
import {
  Coffee,
  Contrast,
  Download,
  Eraser,
  Hand,
  Home,
  MessageCircle,
  Monitor,
  Moon,
  MousePointerClick,
  PenTool,
  RotateCcw,
  Scan,
  Smartphone,
  Star,
  Sun,
  Bug,
} from 'lucide-react';
import type {
  AppPreferences,
  BrushSettings,
  EraserMode,
  StylusButtonAction,
  ThemeMode,
  WheelBehavior,
} from '../types';

interface SettingsDrawerProps {
  prefs: AppPreferences;
  brush: BrushSettings;
  isDarkUi: boolean;
  canInstallPwa: boolean;
  isStandalone: boolean;
  onChangePrefs: (next: AppPreferences) => void;
  onChangeBrush: (next: BrushSettings) => void;
  onInstallPwa: () => void;
  onResetViewport: () => void;
}

/** Mobile-style iOS/Android toggle switch */
const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
      checked ? 'bg-amber-600' : 'bg-stone-300 dark:bg-stone-700'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 mt-0.5 ${
        checked ? 'translate-x-5.5' : 'translate-x-0.5'
      }`}
    />
  </button>
);

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  prefs,
  brush,
  isDarkUi,
  canInstallPwa,
  isStandalone,
  onChangePrefs,
  onChangeBrush,
  onInstallPwa,
  onResetViewport,
}) => {
  const cardCls = isDarkUi
    ? 'bg-stone-800/80 border-stone-700/80 divide-stone-700/70'
    : 'bg-stone-50 border-stone-200/80 divide-stone-200/70';
  const labelCls = isDarkUi ? 'text-stone-100' : 'text-stone-800';
  const subCls = isDarkUi ? 'text-stone-400' : 'text-stone-500';
  const sectionHeaderCls = isDarkUi
    ? 'text-[11px] font-semibold uppercase tracking-wider text-stone-400 px-1 mb-1.5'
    : 'text-[11px] font-semibold uppercase tracking-wider text-stone-500 px-1 mb-1.5';

  const themeOptions: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: 'system', label: '跟隨系統', icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: 'light', label: '亮色', icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'dark', label: '暗色', icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  const eraserOptions: { id: EraserMode; label: string }[] = [
    { id: 'stroke', label: '筆畫刪除' },
    { id: 'lasso', label: '圈選刪除' },
    { id: 'pixel', label: '局部擦除' },
  ];

  const stylusActions: { id: StylusButtonAction; label: string }[] = [
    { id: 'strokeEraser', label: '筆畫橡皮擦 (預設)' },
    { id: 'lassoEraser', label: '圈選刪除筆畫' },
    { id: 'pixelEraser', label: '局部橡皮擦' },
    { id: 'undo', label: '復原上一筆 (Undo)' },
    { id: 'pan', label: '拖曳移動畫布' },
    { id: 'none', label: '無動作' },
  ];

  const wheelOptions: { id: WheelBehavior; label: string }[] = [
    { id: 'scroll', label: '依方向捲動 / 翻頁' },
    { id: 'page', label: '直接翻頁' },
    { id: 'zoom', label: '縮放畫布' },
  ];

  return (
    <div className="space-y-5">
      {/* Section 1: Theme & Paper Contrast */}
      <div>
        <div className={sectionHeaderCls}>外觀與亮暗色系</div>
        <div className={`rounded-2xl border divide-y overflow-hidden ${cardCls}`}>
          {/* Theme Mode */}
          <div className="p-3.5 space-y-2.5">
            <div className={`text-xs font-semibold ${labelCls}`}>主題模式</div>
            <div
              className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
                isDarkUi ? 'bg-stone-900/80' : 'bg-stone-200/70'
              }`}
            >
              {themeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePrefs({ ...prefs, themeMode: opt.id })}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                    prefs.themeMode === opt.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : isDarkUi
                        ? 'text-stone-300 hover:text-white'
                        : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paper Follows Theme */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className={`text-xs font-semibold ${labelCls}`}>
                紙張亮暗跟隨主題
              </div>
              <div className={`text-[11px] ${subCls}`}>
                系統或主題切換亮暗時，自動切換對應的亮紙 / 暗紙
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.paperFollowsTheme}
              onChange={(v) => onChangePrefs({ ...prefs, paperFollowsTheme: v })}
            />
          </div>

          {/* Auto-contrast opposite brush color */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Contrast className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${labelCls}`}>
                  筆刷色與紙張自動反色對比
                </div>
                <div className={`text-[11px] ${subCls}`}>
                  亮紙預設深墨、暗紙預設淺墨，切換紙張時自動切換看得清的筆色
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.autoContrastBrush}
              onChange={(v) => onChangePrefs({ ...prefs, autoContrastBrush: v })}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Stylus & Eraser */}
      <div>
        <div className={sectionHeaderCls}>手寫筆與橡皮擦</div>
        <div className={`rounded-2xl border divide-y overflow-hidden ${cardCls}`}>
          {/* Default Eraser Mode */}
          <div className="p-3.5 space-y-2">
            <div className={`text-xs font-semibold flex items-center gap-1.5 ${labelCls}`}>
              <Eraser className="w-3.5 h-3.5 text-amber-600" />
              預設橡皮擦模式
            </div>
            <div
              className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
                isDarkUi ? 'bg-stone-900/80' : 'bg-stone-200/70'
              }`}
            >
              {eraserOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeBrush({ ...brush, eraserMode: opt.id })}
                  className={`py-1.5 rounded-lg text-xs font-medium transition ${
                    brush.eraserMode === opt.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : isDarkUi
                        ? 'text-stone-300 hover:text-white'
                        : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Stylus Side Button Action */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <PenTool className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${labelCls}`}>
                  手寫筆側鍵功能
                </div>
                <div className={`text-[11px] ${subCls}`}>
                  按住 S-Pen / Wacom / Surface Pen 側鍵時觸發（筆尾一律為橡皮擦）
                </div>
              </div>
            </div>
            <select
              value={prefs.stylusButtonAction}
              onChange={(e) =>
                onChangePrefs({
                  ...prefs,
                  stylusButtonAction: e.target.value as StylusButtonAction,
                })
              }
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium shrink-0 focus:outline-none ${
                isDarkUi
                  ? 'bg-stone-900 border-stone-700 text-stone-100'
                  : 'bg-white border-stone-300 text-stone-800'
              }`}
            >
              {stylusActions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {/* Allow Stylus Write in Pan Mode */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <PenTool className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${labelCls}`}>
                  移動模式下允許觸控筆書寫
                </div>
                <div className={`text-[11px] ${subCls}`}>
                  開啟「移動中」時，手指拖曳與雙指縮放畫布，辨識為觸控筆仍可直接書寫
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.allowStylusWriteInPanMode ?? true}
              onChange={(v) =>
                onChangePrefs({ ...prefs, allowStylusWriteInPanMode: v })
              }
            />
          </div>

          {/* Palm Rejection */}
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Hand className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${labelCls}`}>
                  手寫筆防誤觸（僅感應筆尖）
                </div>
                <div className={`text-[11px] ${subCls}`}>
                  忽略手指書寫，適合平板靠掌臨摹（解鎖移動時仍可用手指縮放）
                </div>
              </div>
            </div>
            <ToggleSwitch
              checked={brush.palmRejection}
              onChange={(v) => onChangeBrush({ ...brush, palmRejection: v })}
            />
          </div>
        </div>
      </div>

      {/* Section 2.5: Tablet Gesture-Safe UI Button Margins */}
      <div>
        <div className={sectionHeaderCls}>平板防手勢誤觸（上下左右按鈕邊距）</div>
        <div className={`rounded-2xl border p-3.5 space-y-3 overflow-hidden ${cardCls}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Scan className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${labelCls}`}>
                  工具列與按鈕安全內縮邊距
                </div>
                <div className={`text-[11px] ${subCls}`}>
                  避免平板上下通知列／導覽列、左右返回手勢誤觸按鈕
                </div>
              </div>
            </div>
            {((prefs.uiMarginTop ?? 0) > 0 ||
              (prefs.uiMarginBottom ?? 0) > 0 ||
              (prefs.uiMarginLeft ?? 0) > 0 ||
              (prefs.uiMarginRight ?? 0) > 0) && (
              <button
                type="button"
                onClick={() =>
                  onChangePrefs({
                    ...prefs,
                    uiMarginTop: 0,
                    uiMarginBottom: 0,
                    uiMarginLeft: 0,
                    uiMarginRight: 0,
                  })
                }
                className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition ${
                  isDarkUi
                    ? 'bg-stone-900 border-stone-700 text-stone-300 hover:text-white'
                    : 'bg-white border-stone-200 text-stone-600 hover:text-stone-900'
                }`}
              >
                <RotateCcw className="w-3 h-3" /> 重設
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: '關閉', t: 0, b: 0, l: 0, r: 0 },
              { label: '輕度', t: 16, b: 16, l: 12, r: 12 },
              { label: '平板建議', t: 28, b: 28, l: 20, r: 20 },
              { label: '大邊距', t: 44, b: 44, l: 32, r: 32 },
            ].map((p) => {
              const active =
                (prefs.uiMarginTop ?? 0) === p.t &&
                (prefs.uiMarginBottom ?? 0) === p.b &&
                (prefs.uiMarginLeft ?? 0) === p.l &&
                (prefs.uiMarginRight ?? 0) === p.r;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    onChangePrefs({
                      ...prefs,
                      uiMarginTop: p.t,
                      uiMarginBottom: p.b,
                      uiMarginLeft: p.l,
                      uiMarginRight: p.r,
                    })
                  }
                  className={`py-1.5 px-1 rounded-xl text-[11px] font-semibold border transition ${
                    active
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : isDarkUi
                        ? 'bg-stone-900/80 border-stone-700 text-stone-300 hover:text-white'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-stone-400'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            {(
              [
                { key: 'uiMarginTop', label: '上方按鈕邊距' },
                { key: 'uiMarginBottom', label: '下方按鈕邊距' },
                { key: 'uiMarginLeft', label: '左側按鈕邊距' },
                { key: 'uiMarginRight', label: '右側按鈕邊距' },
              ] as const
            ).map(({ key, label }) => {
              const val = prefs[key] ?? 0;
              return (
                <div key={key}>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className={`font-medium ${labelCls}`}>{label}</span>
                    <span className={`font-mono ${subCls}`}>{val} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={72}
                    step={2}
                    value={val}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, [key]: Number(e.target.value) })
                    }
                    className="w-full accent-amber-600"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 3: Canvas & Wheel */}
      <div>
        <div className={sectionHeaderCls}>畫布與滾輪操控</div>
        <div className={`rounded-2xl border divide-y overflow-hidden ${cardCls}`}>
          <div className="p-3.5 space-y-2">
            <div className={`text-xs font-semibold flex items-center gap-1.5 ${labelCls}`}>
              <MousePointerClick className="w-3.5 h-3.5 text-amber-600" />
              滑鼠滾輪行為
            </div>
            <div
              className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${
                isDarkUi ? 'bg-stone-900/80' : 'bg-stone-200/70'
              }`}
            >
              {wheelOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onChangePrefs({ ...prefs, wheelBehavior: opt.id })
                  }
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-medium transition ${
                    prefs.wheelBehavior === opt.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : isDarkUi
                        ? 'text-stone-300 hover:text-white'
                        : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className={`text-[11px] ${subCls}`}>
              提示：按住 Ctrl + 滾輪隨時可縮放；按住 Shift + 滾輪可捲動另一方向；放大後畫布右側與底部會顯示雙向捲動條。
            </p>
          </div>

          <button
            type="button"
            onClick={onResetViewport}
            className={`w-full p-3.5 flex items-center justify-between text-left transition ${
              isDarkUi ? 'hover:bg-stone-700/60' : 'hover:bg-stone-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <span className={`text-xs font-semibold ${labelCls}`}>
                重置畫布縮放與位置 (100%)
              </span>
            </div>
            <span className={`text-xs ${subCls}`}>重置</span>
          </button>
        </div>
      </div>

      {/* Section 4: Install Mobile App (PWA) */}
      <div>
        <div className={sectionHeaderCls}>應用程式安裝 (PWA)</div>
        <div className={`rounded-2xl border overflow-hidden p-3.5 space-y-2.5 ${cardCls}`}>
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <div className={`text-xs font-semibold ${labelCls}`}>
                安裝「墨跡臨摹」到手機 / 平板主畫面
              </div>
              <div className={`text-[11px] ${subCls}`}>
                {isStandalone
                  ? '目前已以獨立 App 模式執行中！'
                  : canInstallPwa
                    ? '一鍵安裝至桌面，全螢幕離線練字更流暢'
                    : 'iOS Safari 請點底部「分享」→「加入主畫面」；Android Chrome 請點右上選單「安裝應用程式」'}
              </div>
            </div>
          </div>

          {!isStandalone && canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              立即安裝 App
            </button>
          )}
        </div>
      </div>

      {/* Section 5: Feedback, Community & Coffee Support */}
      <div>
        <div className={sectionHeaderCls}>關於與回饋支持</div>
        <div className={`rounded-2xl border overflow-hidden p-3.5 space-y-2.5 ${cardCls}`}>
          <div className={`text-[11px] leading-relaxed ${subCls}`}>
            墨跡臨摹是 Nawa 靠著 AI 進步、下班透過 Vibe Coding 做的免費小作品。遇到問題可以直接進 Discord 找我協助，也歡迎免費去 GitHub 按星，或請作者喝杯咖啡（順便補貼 AI Token 費用）。
          </div>
          <div className="flex flex-wrap gap-1.5">
            <a
              href="https://nawanae.github.io/coffee.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition"
            >
              <Coffee className="w-3.5 h-3.5" />
              Buy Me a Coffee
            </a>
            <a
              href="https://github.com/NawaNae/trace-ink/issues"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition ${
                isDarkUi
                  ? 'bg-stone-900/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                  : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              回報 Issue
            </a>
            <a
              href="https://github.com/NawaNae/trace-ink"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition ${
                isDarkUi
                  ? 'bg-stone-900/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                  : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              GitHub 按星
            </a>
            <a
              href="https://discord.gg/jpDpu6gUme"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition ${
                isDarkUi
                  ? 'bg-stone-900/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                  : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Discord 求助／交流
            </a>
            <a
              href="https://nawanae.github.io/"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition ${
                isDarkUi
                  ? 'bg-stone-900/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                  : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Nawa 主頁
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
