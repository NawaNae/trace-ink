import React, { useState } from 'react';
import {
  Eye,
  FlipHorizontal2,
  Frame,
  Grid3X3,
  Heart,
  Mail,
  Palette,
  Sparkles,
  Stamp,
} from 'lucide-react';
import {
  CARD_GREETING_PRESETS,
  CARD_SHAPES,
  CARD_STAMP_OPTIONS,
  CARD_STYLES,
  PAPER_MATERIALS,
  paperHasGoldFlakes,
} from '../data/presets';
import type {
  CardBackLayout,
  CardBorderStyle,
  CardSettings,
  CardShape,
  CardSide,
  CardStyle,
  PaperMaterial,
  PaperSettings,
} from '../types';

interface CardDrawerProps {
  card: CardSettings;
  paper: PaperSettings;
  strokeCounts: Record<CardSide, number>;
  onChangeCard: (next: CardSettings) => void;
  onChangePaper: (next: PaperSettings) => void;
  onOpenPaperDrawer: () => void;
}

const QUICK_CARD_PAPERS: PaperMaterial[] = [
  'ivory',
  'xuan',
  'kraft',
  'white',
  'goldXuan',
  'cloudPaper',
  'coupletGoldRed',
  'darkSlate',
];

function ShapeGlyph({ shape, active }: { shape: CardShape; active: boolean }) {
  const stroke = active ? '#ffffff' : '#57534e';
  const fill = active ? 'rgba(255,255,255,0.18)' : 'rgba(120,113,108,0.1)';
  switch (shape) {
    case 'landscape':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <rect x="3" y="5" width="30" height="18" rx="1.8" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'portrait':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <rect x="10" y="2" width="16" height="24" rx="1.8" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'square':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <rect x="7" y="3" width="22" height="22" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'rounded':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <rect x="3" y="5" width="30" height="18" rx="6" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'arch':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <path
            d="M10 25 L10 11 A8 8 0 0 1 26 11 L26 25 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
        </svg>
      );
    case 'ticket':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <path
            d="M4 5 H32 V10 A2.5 2.5 0 0 0 32 18 V23 H4 V18 A2.5 2.5 0 0 0 4 10 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeDasharray="2 1"
          />
        </svg>
      );
    case 'scallop':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <path
            d="M6 7 Q9 3 12 7 Q15 3 18 7 Q21 3 24 7 Q27 3 30 7 Q34 10 30 14 Q34 18 30 21 Q27 25 24 21 Q21 25 18 21 Q15 25 12 21 Q9 25 6 21 Q2 18 6 14 Q2 10 6 7 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <path
            d="M18 24 C11 19 6 15 6 10 C6 6 9.5 4 13 4 C15.4 4 17.1 5.4 18 7.1 C18.9 5.4 20.6 4 23 4 C26.5 4 30 6 30 10 C30 15 25 19 18 24 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <circle cx="18" cy="14" r="10.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'bookmark':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <rect x="13" y="2" width="10" height="24" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="18" cy="6" r="1.4" fill={stroke} />
        </svg>
      );
    case 'hexagon':
      return (
        <svg viewBox="0 0 36 28" className="w-7 h-5">
          <polygon
            points="10,4 26,4 32,14 26,24 10,24 4,14"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

function StylePreviewThumb({ style }: { style: CardStyle }) {
  switch (style) {
    case 'classic':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-stone-200/90 bg-[#faf5eb] shrink-0">
          <rect x="6" y="6" width="52" height="30" rx="2" fill="none" stroke="#c2b29c" strokeWidth="1" />
          <line x1="20" y1="18" x2="44" y2="18" stroke="#c7b8a3" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="25" y1="24" x2="39" y2="24" stroke="#d6c8b6" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case 'christmas':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-emerald-200/80 bg-[#f6f1e6] shrink-0">
          {/* Holly top-left */}
          <ellipse cx="10" cy="9" rx="4.5" ry="2" transform="rotate(-25 10 9)" fill="#2a644a" />
          <ellipse cx="13" cy="12" rx="4" ry="1.8" transform="rotate(30 13 12)" fill="#3b7f60" />
          <circle cx="10" cy="11" r="1.5" fill="#c92e2e" />
          <circle cx="12.5" cy="10" r="1.3" fill="#c92e2e" />
          {/* Snowflakes */}
          <circle cx="24" cy="9" r="1" fill="#89a9c2" />
          <circle cx="38" cy="12" r="1.2" fill="#89a9c2" />
          <circle cx="14" cy="31" r="1.2" fill="#89a9c2" />
          {/* Pine tree right */}
          <rect x="46.5" y="32" width="3" height="5" rx="0.8" fill="#754c2e" />
          <polygon points="48,11 39,23 57,23" fill="#2d7255" />
          <polygon points="48,17 37,33 59,33" fill="#1f5740" />
          <circle cx="48" cy="10" r="2.2" fill="#e5b342" />
          <circle cx="45" cy="24" r="1.3" fill="#d13838" />
          <circle cx="51" cy="28" r="1.3" fill="#efc45e" />
          <circle cx="44" cy="29" r="1.2" fill="#efc45e" />
        </svg>
      );
    case 'birthdayCake':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-rose-200/80 bg-[#fbf5ec] shrink-0">
          {/* Bunting */}
          <path d="M2 10 Q18 14 32 4 Q46 14 62 10" fill="none" stroke="#b39b84" strokeWidth="0.8" />
          <polygon points="8,10 14,11 11,16" fill="#e57e78" />
          <polygon points="16,10 22,9 19,15" fill="#efc05a" />
          <polygon points="42,9 48,10 45,15" fill="#78b393" />
          <polygon points="50,11 56,10 53,16" fill="#7aabcf" />
          {/* Cake */}
          <ellipse cx="46" cy="36" rx="12" ry="2" fill="#d4be9e" />
          <rect x="36" y="27" width="20" height="9" rx="1.5" fill="#f3d6b4" />
          <rect x="39" y="20" width="14" height="7" rx="1.5" fill="#f4c5b8" />
          <path d="M39 20 H53 V22.5 Q51 24 49.5 22.5 Q47.5 24.5 46 22.5 Q44 24.5 42.5 22.5 Q40.5 24 39 22.5 Z" fill="#fffaf3" />
          {/* Candles */}
          <rect x="42" y="15" width="1.6" height="5" fill="#e57e78" />
          <rect x="45.2" y="14" width="1.6" height="6" fill="#78b393" />
          <rect x="48.4" y="15" width="1.6" height="5" fill="#7aabcf" />
          <circle cx="42.8" cy="13.5" r="1.2" fill="#f59e0b" />
          <circle cx="46" cy="12.5" r="1.3" fill="#f59e0b" />
          <circle cx="49.2" cy="13.5" r="1.2" fill="#f59e0b" />
          {/* Confetti */}
          <circle cx="14" cy="24" r="1.3" fill="#e57e78" opacity="0.7" />
          <circle cx="22" cy="32" r="1.2" fill="#78b393" opacity="0.7" />
          <circle cx="26" cy="20" r="1" fill="#efc05a" opacity="0.8" />
        </svg>
      );
    case 'washiPastel':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-pink-200/80 bg-[#fcf8f1] shrink-0">
          <rect x="-4" y="4" width="24" height="7" transform="rotate(-35 8 8)" fill="#f2b8c0" opacity="0.84" />
          <rect x="0" y="11" width="18" height="5" transform="rotate(-8 9 13)" fill="#f5dca4" opacity="0.8" />
          <rect x="44" y="4" width="22" height="6.5" transform="rotate(36 55 8)" fill="#bcd7ec" opacity="0.84" />
          <rect x="43" y="30" width="24" height="7" transform="rotate(-35 55 34)" fill="#b7decb" opacity="0.86" />
          <rect x="-2" y="31" width="20" height="6" transform="rotate(34 8 34)" fill="#f5dca4" opacity="0.82" />
          <rect x="23" y="2" width="18" height="4.5" transform="rotate(-2 32 4)" fill="#b7decb" opacity="0.76" />
        </svg>
      );
    case 'washiBotanical':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-emerald-200/80 bg-[#faf6ee] shrink-0">
          <rect x="5" y="3" width="50" height="7" transform="rotate(-1.2 30 6)" fill="#cfe0ce" opacity="0.88" />
          <circle cx="16" cy="6.5" r="1.4" fill="#fff8f0" />
          <circle cx="30" cy="6.2" r="1.4" fill="#fff8f0" />
          <circle cx="44" cy="5.8" r="1.4" fill="#fff8f0" />
          <rect x="9" y="32" width="50" height="7" transform="rotate(1.2 34 35)" fill="#ebd0ce" opacity="0.86" />
          <circle cx="20" cy="35.2" r="1.4" fill="#fff8f0" />
          <circle cx="34" cy="35.5" r="1.4" fill="#fff8f0" />
          <circle cx="48" cy="35.8" r="1.4" fill="#fff8f0" />
          <rect x="0" y="6" width="16" height="4.5" transform="rotate(-42 8 8)" fill="#e6d7be" opacity="0.85" />
          <rect x="48" y="31" width="16" height="4.5" transform="rotate(-42 56 33)" fill="#e6d7be" opacity="0.85" />
        </svg>
      );
    case 'washiStarryGold':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-indigo-200/80 bg-[#f9f4ea] shrink-0">
          <rect x="-4" y="4" width="26" height="7.5" transform="rotate(-35 9 8)" fill="#263456" opacity="0.9" />
          <rect x="2" y="12" width="18" height="4.5" transform="rotate(-5 11 14)" fill="#e6d6b5" opacity="0.86" />
          <rect x="43" y="4" width="23" height="6.5" transform="rotate(36 54 8)" fill="#4a3860" opacity="0.88" />
          <rect x="42" y="30" width="26" height="7.5" transform="rotate(-35 55 34)" fill="#263456" opacity="0.9" />
          <rect x="-2" y="31" width="20" height="6" transform="rotate(35 8 34)" fill="#4a3860" opacity="0.86" />
          <circle cx="10" cy="8" r="1.3" fill="#f3d27a" />
          <circle cx="53" cy="8" r="1.2" fill="#f3d27a" />
          <circle cx="54" cy="34" r="1.3" fill="#f3d27a" />
          <circle cx="19" cy="15" r="1" fill="#d4a238" />
        </svg>
      );
    case 'botanicalWreath':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-emerald-200/80 bg-[#fbf8f1] shrink-0">
          <rect x="6" y="5" width="52" height="32" rx="2" fill="none" stroke="#8fb098" strokeWidth="0.7" opacity="0.5" />
          {/* Top-left eucalyptus sprig */}
          <path d="M5 7 Q16 5 26 14" fill="none" stroke="#567860" strokeWidth="1" />
          <ellipse cx="12" cy="5.5" rx="3" ry="1.4" transform="rotate(-35 12 5.5)" fill="#6c967a" opacity="0.8" />
          <ellipse cx="18" cy="10" rx="3" ry="1.4" transform="rotate(30 18 10)" fill="#8fb098" opacity="0.8" />
          <circle cx="9" cy="11" r="2.2" fill="#f2c8c2" />
          <circle cx="9" cy="11" r="0.8" fill="#cfa34e" />
          {/* Bottom-right sprig */}
          <path d="M59 35 Q48 37 38 28" fill="none" stroke="#567860" strokeWidth="1" />
          <ellipse cx="52" cy="36.5" rx="3" ry="1.4" transform="rotate(-35 52 36.5)" fill="#6c967a" opacity="0.8" />
          <ellipse cx="46" cy="32" rx="3" ry="1.4" transform="rotate(30 46 32)" fill="#8fb098" opacity="0.8" />
          <circle cx="55" cy="31" r="2.2" fill="#f2c8c2" />
          <circle cx="55" cy="31" r="0.8" fill="#cfa34e" />
        </svg>
      );
    case 'starryNight':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-indigo-200/80 bg-[#f6f3ec] shrink-0">
          {/* Constellation */}
          <polyline points="9,12 17,8 22,14 14,19" fill="none" stroke="#4a6194" strokeWidth="0.7" opacity="0.5" />
          <circle cx="9" cy="12" r="1.2" fill="#4a6194" />
          <circle cx="17" cy="8" r="1.5" fill="#c99b3c" />
          <circle cx="22" cy="14" r="1.1" fill="#4a6194" />
          <circle cx="14" cy="19" r="1.1" fill="#4a6194" />
          {/* Crescent moon */}
          <path d="M52 8 A6.5 6.5 0 1 0 56 18 A5 5 0 1 1 52 8 Z" fill="#c99b3c" />
          {/* Cloud wisps */}
          <ellipse cx="20" cy="36" rx="10" ry="2.4" fill="#7892c2" opacity="0.22" />
          <ellipse cx="45" cy="35" rx="9" ry="2.2" fill="#7892c2" opacity="0.22" />
        </svg>
      );
    case 'sakuraDrift':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-rose-200/80 bg-[#fcf6f6] shrink-0">
          <path d="M2 8 Q15 11 28 13" fill="none" stroke="#6e524a" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M12 10 Q14 18 19 23" fill="none" stroke="#6e524a" strokeWidth="0.9" strokeLinecap="round" />
          <circle cx="11" cy="10" r="4" fill="#f5b8c6" />
          <circle cx="11" cy="10" r="1.1" fill="#e0a944" />
          <circle cx="22" cy="11" r="3.4" fill="#f7c5d0" />
          <circle cx="22" cy="11" r="0.9" fill="#e0a944" />
          <circle cx="18" cy="21" r="2.8" fill="#f5b8c6" />
          {/* Drifting petals */}
          <ellipse cx="48" cy="11" rx="2.4" ry="1.3" transform="rotate(30 48 11)" fill="#f2b2c0" opacity="0.75" />
          <ellipse cx="53" cy="31" rx="2.6" ry="1.4" transform="rotate(-25 53 31)" fill="#f2b2c0" opacity="0.8" />
          <ellipse cx="43" cy="34" rx="2.1" ry="1.1" transform="rotate(40 43 34)" fill="#f2b2c0" opacity="0.65" />
        </svg>
      );
    case 'galleryMatte':
      return (
        <svg viewBox="0 0 64 42" className="w-full h-11 rounded-lg border border-stone-300/90 bg-[#efe8dc] shrink-0">
          <rect x="9" y="7" width="46" height="28" fill="#fbf7ef" stroke="#9d8360" strokeWidth="1.1" />
          <rect x="11.5" y="9.5" width="41" height="23" fill="none" stroke="#c2af94" strokeWidth="0.7" />
          <polygon points="32,37 33.6,38.6 32,40.2 30.4,38.6" fill="#9d8360" />
        </svg>
      );
  }
}

export const CardDrawer: React.FC<CardDrawerProps> = ({
  card,
  paper,
  strokeCounts,
  onChangeCard,
  onChangePaper,
  onOpenPaperDrawer,
}) => {
  const [styleFilter, setStyleFilter] = useState<'all' | 'festive' | 'washi' | 'motif'>('all');
  const showGoldSlider = paperHasGoldFlakes(paper.material);
  const currentStyle: CardStyle = card.style ?? 'classic';
  const currentStyleMeta = CARD_STYLES.find((s) => s.id === currentStyle);

  const visibleStyles =
    styleFilter === 'all'
      ? CARD_STYLES
      : CARD_STYLES.filter((s) => s.category === styleFilter || s.id === 'classic');

  const handleSelectStyle = (nextStyle: CardStyle) => {
    const isArtistic = nextStyle !== 'classic';
    onChangeCard({
      ...card,
      style: nextStyle,
      // Artistic cards don't force postcard form fields; keep user's lined/vertical/blank choice
      kind: isArtistic && card.kind === 'postcard' ? 'greeting' : card.kind,
      backLayout:
        isArtistic && card.backLayout === 'postcard' ? 'blank' : card.backLayout,
    });
  };

  const selectQuickPaper = (material: PaperMaterial) => {
    const meta = PAPER_MATERIALS.find((m) => m.id === material);
    if (!meta) return;
    onChangePaper({
      ...paper,
      material,
      gridColor: meta.defaultGridColor,
    });
  };

  return (
    <div className="space-y-5">
      {/* Front / Back Switcher */}
      <div className="bg-emerald-50/60 rounded-2xl p-3 border border-emerald-200/80 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
            <FlipHorizontal2 className="w-3.5 h-3.5 text-emerald-700" /> 正面 / 背面書寫切換
          </span>
          <span className="text-[10px] text-emerald-700 font-medium">
            兩面獨立儲存筆跡
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'front', label: '卡片正面（封面）' },
              { id: 'back', label: '卡片背面（內頁）' },
            ] as { id: CardSide; label: string }[]
          ).map((s) => {
            const active = card.activeSide === s.id;
            const count = strokeCounts[s.id] ?? 0;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeCard({ ...card, activeSide: s.id })}
                className={`py-2 px-2 rounded-xl text-xs font-semibold border transition flex flex-col items-center gap-0.5 ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                }`}
              >
                <span>{s.label}</span>
                <span
                  className={`text-[10px] ${
                    active ? 'text-emerald-100' : 'text-stone-400'
                  }`}
                >
                  {count > 0 ? `${count} 筆` : '空白'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Card Type: Postcard vs Greeting Card */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider block mb-2">
          卡片類型
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeCard({
                ...card,
                kind: 'postcard',
                backLayout: 'postcard',
              })
            }
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-semibold border transition ${
              card.kind === 'postcard'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> 明信片
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeCard({
                ...card,
                kind: 'greeting',
                backLayout: card.backLayout === 'postcard' ? 'lined' : card.backLayout,
              })
            }
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-semibold border transition ${
              card.kind === 'greeting'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
            }`}
          >
            <Heart className="w-3.5 h-3.5" /> 祝福賀卡
          </button>
        </div>
      </div>

      {/* Card Style & Artistic Backgrounds */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" /> 卡片樣式與美術背景
          </span>
          <span className="text-[10px] text-stone-400">無欄位自由揮毫</span>
        </div>

        {/* Category Filter Tabs */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'festive', label: '節慶賀卡' },
              { id: 'washi', label: '紙膠帶' },
              { id: 'motif', label: '簡單圖樣' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStyleFilter(tab.id)}
              className={`py-1 px-1.5 rounded-lg text-[11px] font-semibold border transition ${
                styleFilter === tab.id
                  ? 'bg-stone-800 text-amber-50 border-stone-800'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Style Visual Grid */}
        <div className="grid grid-cols-2 gap-2">
          {visibleStyles.map((st) => {
            const active = currentStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectStyle(st.id)}
                title={st.description}
                className={`flex flex-col gap-1.5 p-2 rounded-xl border text-left transition ${
                  active
                    ? 'bg-emerald-50/90 border-emerald-700 ring-2 ring-emerald-400/35 shadow-xs'
                    : 'bg-white border-stone-200 hover:border-emerald-300'
                }`}
              >
                <StylePreviewThumb style={st.id} />
                <div className="px-0.5">
                  <div
                    className={`text-[11px] font-bold leading-tight truncate ${
                      active ? 'text-emerald-900' : 'text-stone-800'
                    }`}
                  >
                    {st.label}
                  </div>
                  <div className="text-[10px] text-stone-500 leading-snug line-clamp-1 mt-0.5">
                    {st.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Coordinated back-side toggle & one-click matching greeting text */}
        {currentStyle !== 'classic' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/70 border border-amber-200/80 px-2.5 py-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={card.styleOnBack !== false}
                onChange={(e) =>
                  onChangeCard({ ...card, styleOnBack: e.target.checked })
                }
                className="accent-emerald-700"
              />
              背面也套用呼應裝飾
            </label>
            {currentStyleMeta?.suggestedFront &&
              card.frontText !== currentStyleMeta.suggestedFront && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeCard({
                      ...card,
                      frontText: currentStyleMeta.suggestedFront!,
                      backText: currentStyleMeta.suggestedBack ?? card.backText,
                      showTrace: true,
                    })
                  }
                  className="px-2 py-0.5 rounded-lg bg-white border border-amber-300 hover:border-emerald-600 text-[10px] font-semibold text-amber-900 transition"
                >
                  套用「{currentStyleMeta.suggestedFront}」底字
                </button>
              )}
          </div>
        )}
      </div>

      {/* Card Shape Picker */}
      <div>
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider block mb-2">
          卡片形狀（11 種造型）
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {CARD_SHAPES.map((s) => {
            const active = card.shape === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeCard({ ...card, shape: s.id })}
                className={`flex flex-col items-center gap-1 py-2 px-1.5 rounded-xl border text-[11px] font-semibold transition ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-emerald-300'
                }`}
              >
                <ShapeGlyph shape={s.id} active={active} />
                <span className="truncate w-full text-center">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Back Side Layout, Stamp & Back Paper */}
      <div className="space-y-3 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/80">
        <span className="text-xs font-semibold text-stone-700 block">
          背面版式與郵票設計
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'postcard', label: '明信片通訊面' },
              { id: 'lined', label: '橫線書寫面' },
              { id: 'vertical', label: '直排花箋格' },
              { id: 'blank', label: '空白自由面' },
            ] as { id: CardBackLayout; label: string }[]
          ).map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onChangeCard({ ...card, backLayout: l.id })}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition ${
                card.backLayout === l.id
                  ? 'bg-stone-900 text-amber-50 border-stone-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        {card.backLayout === 'postcard' && (
          <div className="space-y-2.5 pt-2 border-t border-stone-200/80">
            <span className="text-[11px] font-semibold text-stone-600 flex items-center gap-1">
              <Stamp className="w-3.5 h-3.5 text-emerald-700" /> 郵票圖案
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {CARD_STAMP_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onChangeCard({ ...card, stampMotif: st.id })}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium border transition ${
                    card.stampMotif === st.id
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-stone-600 border-stone-200 hover:border-amber-400'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={card.showPostmark}
                  onChange={(e) =>
                    onChangeCard({ ...card, showPostmark: e.target.checked })
                  }
                  className="accent-emerald-700"
                />
                郵戳文字
              </label>
              <input
                type="text"
                maxLength={6}
                disabled={!card.showPostmark}
                value={card.postmarkText}
                onChange={(e) =>
                  onChangeCard({ ...card, postmarkText: e.target.value })
                }
                placeholder="墨跡郵局"
                className="flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800 disabled:opacity-45"
              />
            </div>
          </div>
        )}

        {/* Back Side Paper Override */}
        <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
          <span className="text-[11px] font-semibold text-stone-600 block">
            背面紙材（封面用照片或深色紙時可選素雅書寫面）
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeCard({ ...card, backPaper: 'same' })}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition ${
                card.backPaper === 'same'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-stone-600 border-stone-200'
              }`}
            >
              與正面同紙材
            </button>
            <button
              type="button"
              onClick={() => onChangeCard({ ...card, backPaper: 'ivory' })}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition ${
                card.backPaper === 'ivory'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-stone-600 border-stone-200'
              }`}
            >
              素雅象牙書寫面
            </button>
          </div>
        </div>
      </div>

      {/* Decorative Border & Visual Guides */}
      <div className="space-y-2.5">
        <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
          <Frame className="w-3.5 h-3.5" /> 邊框與輔助顯示
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'none', label: '無邊框' },
              { id: 'minimal', label: '單細框' },
              { id: 'classic', label: '古典雙框' },
              { id: 'dashed', label: '虛線框' },
            ] as { id: CardBorderStyle; label: string }[]
          ).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onChangeCard({ ...card, borderStyle: b.id })}
              className={`py-1.5 px-1 rounded-xl text-[11px] font-semibold border transition ${
                card.borderStyle === b.id
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-amber-400'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeCard({ ...card, showGuide: !card.showGuide })}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition ${
              card.showGuide
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-stone-600 border-stone-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            {card.showGuide ? '輔助線開' : '無輔助線'}
          </button>
          <button
            type="button"
            onClick={() => onChangeCard({ ...card, showTrace: !card.showTrace })}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition ${
              card.showTrace
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-stone-600 border-stone-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {card.showTrace ? '臨摹底字開' : '臨摹底字關'}
          </button>
        </div>
      </div>

      {/* Greeting Trace Text Inputs & Presets */}
      <div className="space-y-2.5 bg-stone-50 rounded-2xl p-3.5 border border-stone-200/80">
        <span className="text-xs font-semibold text-stone-700 block">
          臨摹祝福語（正面 / 背面）
        </span>
        <div className="space-y-2">
          <div>
            <label className="text-[11px] font-medium text-stone-500 block mb-1">
              正面標題底字
            </label>
            <input
              type="text"
              value={card.frontText}
              onChange={(e) => onChangeCard({ ...card, frontText: e.target.value })}
              placeholder="例如：見字如晤"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-stone-500 block mb-1">
              背面內文底字（可換行）
            </label>
            <textarea
              rows={2}
              value={card.backText}
              onChange={(e) => onChangeCard({ ...card, backText: e.target.value })}
              placeholder="例如：願你一切安好，&#10;平安順心。"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 resize-none"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {CARD_GREETING_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() =>
                onChangeCard({
                  ...card,
                  frontText: preset.front,
                  backText: preset.back,
                  showTrace: true,
                })
              }
              className="px-2 py-1 rounded-lg bg-white border border-stone-200 hover:border-emerald-500 text-[11px] font-medium text-stone-700 transition"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Paper Material Picker */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            卡片紙材（支援照片封面）
          </span>
          <button
            type="button"
            onClick={onOpenPaperDrawer}
            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            <Palette className="w-3 h-3" /> 更多紙張 / 上傳照片
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {QUICK_CARD_PAPERS.map((matId) => {
            const mat = PAPER_MATERIALS.find((m) => m.id === matId);
            if (!mat) return null;
            const active = paper.material === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => selectQuickPaper(mat.id)}
                className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition ${
                  active
                    ? 'border-emerald-700 ring-2 ring-emerald-400/40 bg-emerald-50/70'
                    : 'border-stone-200 hover:border-emerald-300 bg-white'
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
