import React from 'react';
import {
  Eye,
  FlipHorizontal2,
  Frame,
  Grid3X3,
  Heart,
  Mail,
  Palette,
  Stamp,
} from 'lucide-react';
import {
  CARD_GREETING_PRESETS,
  CARD_SHAPES,
  CARD_STAMP_OPTIONS,
  PAPER_MATERIALS,
  paperHasGoldFlakes,
} from '../data/presets';
import type {
  CardBackLayout,
  CardBorderStyle,
  CardSettings,
  CardShape,
  CardSide,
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

export const CardDrawer: React.FC<CardDrawerProps> = ({
  card,
  paper,
  strokeCounts,
  onChangeCard,
  onChangePaper,
  onOpenPaperDrawer,
}) => {
  const showGoldSlider = paperHasGoldFlakes(paper.material);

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
