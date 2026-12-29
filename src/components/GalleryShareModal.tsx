import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Download,
  Image as ImageIcon,
  RotateCw,
  Share2,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import type { ArtworkItem, CardExportMode, ExportOptions } from '../types';
import { downloadDataUrl, shareArtworkImage } from '../utils/exportArtwork';

interface GalleryShareModalProps {
  open: boolean;
  initialTab: 'share' | 'gallery';
  isCoupletMode?: boolean;
  isCoupletSet?: boolean;
  isCardMode?: boolean;
  isPostcard?: boolean;
  isScrollMode?: boolean;
  onClose: () => void;
  artworks: ArtworkItem[];
  defaultTitle: string;
  onGeneratePreview: (options: ExportOptions) => string | null;
  onSaveArtwork: (title: string, options: ExportOptions) => Promise<void>;
  onDeleteArtwork: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: '#f5f5f4',
  backgroundImage:
    'linear-gradient(45deg, #e7e5e4 25%, transparent 25%), linear-gradient(-45deg, #e7e5e4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e7e5e4 75%), linear-gradient(-45deg, transparent 75%, #e7e5e4 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
};

export const GalleryShareModal: React.FC<GalleryShareModalProps> = ({
  open,
  initialTab,
  isCoupletMode = false,
  isCoupletSet = false,
  isCardMode = false,
  isPostcard = false,
  isScrollMode = false,
  onClose,
  artworks,
  defaultTitle,
  onGeneratePreview,
  onSaveArtwork,
  onDeleteArtwork,
  onToast,
}) => {
  const [tab, setTab] = useState<'share' | 'gallery'>(initialTab);
  const [title, setTitle] = useState(defaultTitle || '墨跡作品');
  const [options, setOptions] = useState<ExportOptions>({
    includeGrid: !isCoupletMode && !isCardMode,
    includeTrace: false,
    includeSeal: !isCardMode,
    sealText: '墨跡',
    transparentBackground: true,
    fullScrollExport: true,
    coupletExportFullSet: true,
    cardExportMode: 'both',
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [flipPreviewMode, setFlipPreviewMode] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [flipSides, setFlipSides] = useState<{ front: string | null; back: string | null }>({
    front: null,
    back: null,
  });
  const [saving, setSaving] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkItem | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setTitle(
        defaultTitle ||
          (isCoupletMode ? '新春春聯' : isCardMode ? (isPostcard ? '手寫明信片' : '手寫卡片') : '墨跡作品')
      );
      setFlipPreviewMode(false);
      setIsFlipped(false);
      setOptions((prev) => ({
        ...prev,
        includeGrid: isCoupletMode || isCardMode ? false : prev.includeGrid,
        includeSeal: isCardMode ? false : prev.includeSeal,
        transparentBackground: prev.transparentBackground ?? true,
        fullScrollExport: isScrollMode ? (prev.fullScrollExport ?? true) : false,
        coupletExportFullSet: true,
        cardExportMode: prev.cardExportMode ?? 'both',
      }));
    }
  }, [open, initialTab, defaultTitle, isCoupletMode, isCardMode, isPostcard, isScrollMode]);

  useEffect(() => {
    if (!open || tab !== 'share') return;
    const url = onGeneratePreview(options);
    setPreviewUrl(url);
    if (isCardMode && flipPreviewMode) {
      setFlipSides({
        front: onGeneratePreview({ ...options, cardExportMode: 'front' }),
        back: onGeneratePreview({ ...options, cardExportMode: 'back' }),
      });
    }
  }, [open, tab, options, isCardMode, flipPreviewMode, onGeneratePreview]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveArtwork(title.trim() || '墨跡作品', options);
      onToast('作品已儲存至本地作品集');
      setTab('gallery');
    } catch {
      onToast('儲存失敗，請再試一次');
    } finally {
      setSaving(false);
    }
  };

  const handleShareCurrent = async () => {
    if (!previewUrl) return;
    try {
      const result = await shareArtworkImage(previewUrl, title);
      if (result === 'shared') onToast('已開啟系統分享');
      else if (result === 'copied') onToast('已複製高畫質作品圖到剪貼簿');
      else onToast('已下載作品圖片');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onToast('分享取消或失敗');
      }
    }
  };

  const handleDownloadCurrent = () => {
    if (!previewUrl) return;
    const safeName = `${(title || 'trace-ink').replace(/[^\w\u4e00-\u9fff-]+/g, '_')}.png`;
    downloadDataUrl(previewUrl, safeName);
    onToast('已下載 PNG 作品');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4 text-stone-800">
      <div className="w-full sm:max-w-2xl max-h-[90dvh] bg-white text-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200 bg-stone-50/80">
          <div className="flex gap-1 bg-stone-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('share')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                tab === 'share'
                  ? 'bg-stone-900 text-amber-50'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" /> 匯出與分享
            </button>
            <button
              type="button"
              onClick={() => setTab('gallery')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                tab === 'gallery'
                  ? 'bg-stone-900 text-amber-50'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" /> 我的作品 ({artworks.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-200 text-stone-500 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'share' ? (
            <div className="space-y-4">
              {/* Preview */}
              <div className="space-y-2">
                {isCardMode && (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
                      {(
                        [
                          { id: 'both', label: '正反面合圖' },
                          { id: 'front', label: '僅正面' },
                          { id: 'back', label: '僅背面' },
                        ] as { id: CardExportMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setFlipPreviewMode(false);
                            setOptions({ ...options, cardExportMode: m.id });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                            !flipPreviewMode && (options.cardExportMode ?? 'both') === m.id
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFlipPreviewMode((v) => !v);
                        setIsFlipped(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1 ${
                        flipPreviewMode
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-amber-400'
                      }`}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      {flipPreviewMode ? '返回匯出預覽' : '3D 翻面預覽'}
                    </button>
                  </div>
                )}

                <div
                  className="relative rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center max-h-[38dvh] min-h-[190px]"
                  style={options.transparentBackground ? CHECKERBOARD_STYLE : undefined}
                >
                  {isCardMode && flipPreviewMode ? (
                    <button
                      type="button"
                      onClick={() => setIsFlipped((f) => !f)}
                      className="w-full h-full py-4 px-3 flex flex-col items-center justify-center gap-2 cursor-pointer"
                      style={{ perspective: '1100px' }}
                      title="點擊翻轉正面 / 背面"
                    >
                      <div
                        className="relative w-full max-w-[360px] h-[28dvh] transition-transform duration-500"
                        style={{
                          transformStyle: 'preserve-3d',
                          transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                        }}
                      >
                        <div
                          className="absolute inset-0 flex items-center justify-center"
                          style={{ backfaceVisibility: 'hidden' }}
                        >
                          {flipSides.front && (
                            <img
                              src={flipSides.front}
                              alt="卡片正面"
                              className="max-h-full max-w-full object-contain drop-shadow-md"
                            />
                          )}
                        </div>
                        <div
                          className="absolute inset-0 flex items-center justify-center"
                          style={{
                            backfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg)',
                          }}
                        >
                          {flipSides.back && (
                            <img
                              src={flipSides.back}
                              alt="卡片背面"
                              className="max-h-full max-w-full object-contain drop-shadow-md"
                            />
                          )}
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-stone-900/75 text-amber-100 text-[11px] font-medium">
                        {isFlipped ? '目前：背面（點擊翻回正面）' : '目前：正面（點擊翻看背面）'}
                      </span>
                    </button>
                  ) : previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="作品預覽"
                      className="max-h-[38dvh] w-auto object-contain"
                    />
                  ) : (
                    <div className="py-16 text-xs text-stone-400">
                      產生預覽中...
                    </div>
                  )}
                </div>
              </div>

              {/* Title & Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    作品名稱
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-900/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1 flex items-center gap-1">
                    <Stamp className="w-3.5 h-3.5 text-red-700" /> 落款印章文字（1–4字）
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={options.sealText}
                    disabled={!options.includeSeal}
                    onChange={(e) =>
                      setOptions({ ...options, sealText: e.target.value })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-800 disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-stone-900/20"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer bg-amber-50 text-amber-950 px-3 py-2 rounded-xl border border-amber-300/80 font-semibold">
                  <input
                    type="checkbox"
                    checked={options.transparentBackground !== false}
                    onChange={(e) =>
                      setOptions({
                        ...options,
                        transparentBackground: e.target.checked,
                      })
                    }
                    className="accent-amber-600"
                  />
                  背景透明（PNG 去背）
                </label>
                {isScrollMode && !isCoupletMode && !isCardMode && (
                  <label className="flex items-center gap-1.5 cursor-pointer bg-sky-50 text-sky-950 px-3 py-2 rounded-xl border border-sky-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={options.fullScrollExport !== false}
                      onChange={(e) =>
                        setOptions({
                          ...options,
                          fullScrollExport: e.target.checked,
                        })
                      }
                      className="accent-sky-600"
                    />
                    無限捲軸整頁截圖（完整長卷）
                  </label>
                )}
                {isCoupletSet && (
                  <label className="flex items-center gap-1.5 cursor-pointer bg-red-50 text-red-900 px-3 py-2 rounded-xl border border-red-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={options.coupletExportFullSet !== false}
                      onChange={(e) =>
                        setOptions({
                          ...options,
                          coupletExportFullSet: e.target.checked,
                        })
                      }
                      className="accent-red-700"
                    />
                    合成完整三件套（橫批＋上聯＋下聯）
                  </label>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer bg-stone-50 text-stone-700 px-3 py-2 rounded-xl border border-stone-200 font-medium">
                  <input
                    type="checkbox"
                    checked={options.includeGrid}
                    onChange={(e) =>
                      setOptions({ ...options, includeGrid: e.target.checked })
                    }
                    className="accent-stone-900"
                  />
                  {isCoupletMode || isCardMode ? '保留輔助線' : '保留格線'}
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer bg-stone-50 text-stone-700 px-3 py-2 rounded-xl border border-stone-200 font-medium">
                  <input
                    type="checkbox"
                    checked={options.includeTrace}
                    onChange={(e) =>
                      setOptions({ ...options, includeTrace: e.target.checked })
                    }
                    className="accent-stone-900"
                  />
                  保留臨摹底字
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer bg-stone-50 text-stone-700 px-3 py-2 rounded-xl border border-stone-200 font-medium">
                  <input
                    type="checkbox"
                    checked={options.includeSeal}
                    onChange={(e) =>
                      setOptions({ ...options, includeSeal: e.target.checked })
                    }
                    className="accent-red-700"
                  />
                  加蓋朱砂落款印
                </label>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  <BookmarkCheck className="w-4 h-4" />
                  {saving ? '儲存中' : '存入作品集'}
                </button>
                <button
                  type="button"
                  onClick={handleShareCurrent}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                    isCoupletMode
                      ? 'bg-red-700 hover:bg-red-800 text-amber-50'
                      : isCardMode
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-stone-900 hover:bg-stone-800 text-amber-50'
                  }`}
                >
                  <Share2 className="w-4 h-4" />
                  {isCoupletMode
                    ? '分享春聯'
                    : isCardMode
                      ? isPostcard
                        ? '分享明信片'
                        : '分享卡片'
                      : '分享作品'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCurrent}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold border border-stone-300 transition"
                >
                  <Download className="w-4 h-4" /> 下載 PNG
                </button>
              </div>
            </div>
          ) : artworks.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ImageIcon className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-medium text-stone-500">
                尚無儲存的作品
              </p>
              <p className="text-xs text-stone-400">
                書寫完成後點擊「存入作品集」，作品會安全保存在本機 IndexedDB 中
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {artworks.map((item) => (
                <div
                  key={item.id}
                  className="group rounded-2xl border border-stone-200 overflow-hidden bg-stone-50 flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedArtwork(item)}
                    className="aspect-[4/3] w-full overflow-hidden bg-stone-200/60"
                    style={CHECKERBOARD_STYLE}
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </button>
                  <div className="p-2.5 flex flex-col gap-1">
                    <div className="text-xs font-semibold text-stone-800 truncate">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-stone-400">
                      {new Date(item.createdAt).toLocaleDateString('zh-TW')} ·{' '}
                      {item.meta.paperName}
                    </div>
                    <div className="flex items-center justify-end gap-1 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await shareArtworkImage(
                            item.dataUrl,
                            item.title
                          );
                          onToast(
                            r === 'shared'
                              ? '已開啟分享'
                              : r === 'copied'
                                ? '已複製到剪貼簿'
                                : '已下載作品'
                          );
                        }}
                        className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-600"
                        title="分享"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(item.dataUrl, `${item.title}.png`)
                        }
                        className="p-1.5 rounded-lg hover:bg-stone-200 text-stone-600"
                        title="下載"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteArtwork(item.id)}
                        className="p-1.5 rounded-lg hover:bg-red-100 text-stone-500 hover:text-red-700"
                        title="刪除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Artwork Lightbox */}
      {selectedArtwork && (
        <div
          className="fixed inset-0 z-60 bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setSelectedArtwork(null)}
        >
          <img
            src={selectedArtwork.dataUrl}
            alt={selectedArtwork.title}
            className="max-w-full max-h-[82dvh] rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="mt-3 text-xs text-stone-200 flex items-center gap-3">
            <span className="font-semibold">{selectedArtwork.title}</span>
            <span className="text-stone-400">
              {selectedArtwork.meta.brushName} · {selectedArtwork.meta.paperName}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
