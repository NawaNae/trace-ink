import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Crop,
  Download,
  Image as ImageIcon,
  Maximize2,
  Move,
  RotateCcw,
  RotateCw,
  Share2,
  Sparkles,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import { getFontOptionById, OPEN_SOURCE_FONTS } from '../data/fonts';
import type {
  ArtworkItem,
  CardExportMode,
  CustomFontRecord,
  ExportCropMode,
  ExportOptions,
  SealPosition,
  SealStyle,
} from '../types';
import { downloadDataUrl, shareArtworkImage } from '../utils/exportArtwork';

interface GalleryShareModalProps {
  open: boolean;
  initialTab: 'share' | 'gallery';
  isCoupletMode?: boolean;
  isCoupletSet?: boolean;
  isCardMode?: boolean;
  isPostcard?: boolean;
  isScrollMode?: boolean;
  customFonts?: CustomFontRecord[];
  onClose: () => void;
  artworks: ArtworkItem[];
  defaultTitle: string;
  onGeneratePreview: (options: ExportOptions) => string | null;
  onSaveArtwork: (title: string, options: ExportOptions) => Promise<void>;
  onDeleteArtwork: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const OUTPUT_SCALE_PRESETS: { value: number; label: string }[] = [
  { value: 1, label: '精巧 1×' },
  { value: 1.5, label: '標準 1.5×' },
  { value: 2, label: '高清 2×' },
  { value: 3, label: '印刷 3×' },
];

const SEAL_POSITIONS: { id: SealPosition; label: string }[] = [
  { id: 'bottom-left', label: '左下' },
  { id: 'bottom-right', label: '右下' },
  { id: 'top-left', label: '左上' },
  { id: 'top-right', label: '右上' },
];

const SEAL_STYLES: { id: SealStyle; label: string }[] = [
  { id: 'solid', label: '白文紅底' },
  { id: 'outline', label: '朱文紅框' },
  { id: 'circle', label: '圓形朱印' },
];

const SEAL_QUICK_FONTS: { id: string; label: string }[] = [
  { id: 'qiji-antique', label: '齊伋古刻字' },
  { id: 'yuji-boku', label: '古拙毛筆印' },
  { id: 'zcool-xiaowei', label: '雕版古風' },
  { id: 'noto-serif-tc', label: '思源宋體' },
];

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
  customFonts = [],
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
    sealFontId: 'noto-serif-tc',
    sealPosition: 'bottom-left',
    sealScale: 1.0,
    sealStyle: 'solid',
    sealOffsetX: 0,
    sealOffsetY: 0,
    sealAntique: true,
    transparentBackground: true,
    cropMode: 'paper',
    smartCrop: true,
    outputScale: 2,
    fullScrollExport: true,
    coupletExportFullSet: true,
    cardExportMode: 'both',
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number } | null>(null);
  const [fontRevision, setFontRevision] = useState(0);
  const [sealFontLoading, setSealFontLoading] = useState(false);
  const [isDraggingSeal, setIsDraggingSeal] = useState(false);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const sealDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
    imgW: number;
    imgH: number;
    lastUpdate: number;
  } | null>(null);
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
        sealFontId: prev.sealFontId ?? 'noto-serif-tc',
        sealPosition: prev.sealPosition ?? 'bottom-left',
        sealScale: prev.sealScale ?? 1.0,
        sealStyle: prev.sealStyle ?? 'solid',
        sealOffsetX: prev.sealOffsetX ?? 0,
        sealOffsetY: prev.sealOffsetY ?? 0,
        sealAntique: prev.sealAntique ?? true,
        transparentBackground: prev.transparentBackground ?? true,
        cropMode: prev.cropMode ?? 'paper',
        smartCrop: prev.smartCrop ?? true,
        outputScale: prev.outputScale ?? 2,
        fullScrollExport: prev.fullScrollExport ?? true,
        coupletExportFullSet: true,
        cardExportMode: prev.cardExportMode ?? 'both',
      }));
    }
  }, [open, initialTab, defaultTitle, isCoupletMode, isCardMode, isPostcard, isScrollMode]);

  // Ensure the selected seal font glyphs are loaded before rendering preview
  useEffect(() => {
    if (!open || !options.includeSeal || !options.sealFontId || !document.fonts?.load) return;
    const opt = getFontOptionById(options.sealFontId);
    if (!opt) return;
    let cancelled = false;
    const loadingTimer = window.setTimeout(() => {
      if (!cancelled) setSealFontLoading(true);
    }, 180);
    document.fonts
      .load(`700 40px ${opt.cssFamily}`, options.sealText || '墨跡')
      .then(() => {
        if (!cancelled) {
          window.clearTimeout(loadingTimer);
          setSealFontLoading(false);
          setFontRevision((v) => v + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          window.clearTimeout(loadingTimer);
          setSealFontLoading(false);
        }
      });
    return () => {
      cancelled = true;
      window.clearTimeout(loadingTimer);
      setSealFontLoading(false);
    };
  }, [open, options.includeSeal, options.sealFontId, options.sealText]);

  useEffect(() => {
    if (!open || tab !== 'share') return;
    void fontRevision;
    const url = onGeneratePreview(options);
    setPreviewUrl(url);
    if (isCardMode && flipPreviewMode) {
      setFlipSides({
        front: onGeneratePreview({ ...options, cardExportMode: 'front' }),
        back: onGeneratePreview({ ...options, cardExportMode: 'back' }),
      });
    }
  }, [open, tab, options, isCardMode, flipPreviewMode, fontRevision, onGeneratePreview]);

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

  const clampSealOffset = (v: number) =>
    Math.round(Math.max(-0.45, Math.min(0.45, v)) * 100) / 100;

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!options.includeSeal || flipPreviewMode) return;
    const img = previewImgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer IDs
    }
    sealDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: options.sealOffsetX ?? 0,
      startOffsetY: options.sealOffsetY ?? 0,
      imgW: rect.width,
      imgH: rect.height,
      lastUpdate: performance.now(),
    };
    setIsDraggingSeal(true);
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sealDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const now = performance.now();
    if (now - drag.lastUpdate < 45) return;
    drag.lastUpdate = now;
    const nextX = clampSealOffset(
      drag.startOffsetX + (e.clientX - drag.startClientX) / drag.imgW
    );
    const nextY = clampSealOffset(
      drag.startOffsetY + (e.clientY - drag.startClientY) / drag.imgH
    );
    setOptions((prev) =>
      prev.sealOffsetX === nextX && prev.sealOffsetY === nextY
        ? prev
        : { ...prev, sealOffsetX: nextX, sealOffsetY: nextY }
    );
  };

  const handlePreviewPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = sealDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const nextX = clampSealOffset(
      drag.startOffsetX + (e.clientX - drag.startClientX) / drag.imgW
    );
    const nextY = clampSealOffset(
      drag.startOffsetY + (e.clientY - drag.startClientY) / drag.imgH
    );
    setOptions((prev) => ({ ...prev, sealOffsetX: nextX, sealOffsetY: nextY }));
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    sealDragRef.current = null;
    setIsDraggingSeal(false);
  };

  const antiqueFonts = OPEN_SOURCE_FONTS.filter((f) => f.category === 'antique');
  const regularFonts = OPEN_SOURCE_FONTS.filter((f) => f.category !== 'antique');
  const hasSealOffset =
    Math.abs(options.sealOffsetX ?? 0) > 0.001 ||
    Math.abs(options.sealOffsetY ?? 0) > 0.001;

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
                    <div
                      onPointerDown={handlePreviewPointerDown}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerUp={handlePreviewPointerEnd}
                      onPointerCancel={handlePreviewPointerEnd}
                      className={`relative flex items-center justify-center w-full h-full select-none ${
                        options.includeSeal
                          ? isDraggingSeal
                            ? 'cursor-grabbing touch-none'
                            : 'cursor-grab touch-none'
                          : ''
                      }`}
                      title={
                        options.includeSeal
                          ? '按住預覽圖拖曳即可自由調整落款印章位置'
                          : undefined
                      }
                    >
                      <img
                        ref={previewImgRef}
                        src={previewUrl}
                        alt="作品預覽"
                        draggable={false}
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                            setPreviewDims({
                              w: img.naturalWidth,
                              h: img.naturalHeight,
                            });
                          }
                        }}
                        className="max-h-[38dvh] w-auto object-contain pointer-events-none"
                      />
                      {options.includeSeal && (
                        <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-900/80 text-amber-50 text-[10px] font-medium backdrop-blur-xs flex items-center gap-1 shadow-xs">
                          <Move className="w-3 h-3" />
                          {isDraggingSeal
                            ? `印章偏移 X:${Math.round((options.sealOffsetX ?? 0) * 100)}% Y:${Math.round((options.sealOffsetY ?? 0) * 100)}%`
                            : '拖曳預覽圖可移動印章'}
                        </span>
                      )}
                      {previewDims && (
                        <span className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-stone-900/75 text-amber-100 text-[10px] font-mono backdrop-blur-xs">
                          {previewDims.w} × {previewDims.h} px
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="py-16 text-xs text-stone-400">
                      產生預覽中...
                    </div>
                  )}
                </div>
              </div>

              {/* Title */}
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

              {/* Export Framing & Output Size */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/80 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[11px] font-semibold text-stone-600 mb-1 flex items-center gap-1">
                      <Crop className="w-3.5 h-3.5 text-amber-700" /> 輸出範圍
                    </span>
                    <div className="grid grid-cols-2 gap-1 bg-white p-0.5 rounded-xl border border-stone-200">
                      {(
                        [
                          { id: 'paper', label: '僅紙張 / 作品' },
                          {
                            id: 'full',
                            label:
                              isScrollMode && !isCoupletMode && !isCardMode
                                ? '完整整頁'
                                : '完整畫面',
                          },
                        ] as { id: ExportCropMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setOptions((prev) => ({
                              ...prev,
                              cropMode: m.id,
                              smartCrop: m.id === 'full' ? false : prev.smartCrop,
                              fullScrollExport:
                                m.id === 'full' && isScrollMode
                                  ? true
                                  : prev.fullScrollExport,
                            }))
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition ${
                            (options.cropMode ?? 'paper') === m.id
                              ? 'bg-stone-900 text-amber-50 shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-stone-600 mb-1 flex items-center gap-1">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-700" /> 輸出大小
                    </span>
                    <div className="grid grid-cols-4 gap-1 bg-white p-0.5 rounded-xl border border-stone-200">
                      {OUTPUT_SCALE_PRESETS.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() =>
                            setOptions({ ...options, outputScale: preset.value })
                          }
                          className={`py-1.5 px-1 rounded-lg text-[10px] font-semibold transition ${
                            (options.outputScale ?? 2) === preset.value
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer bg-amber-50 text-amber-950 px-2.5 py-1.5 rounded-xl border border-amber-300/80 font-semibold">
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
                  <label
                    className={`flex items-center gap-1.5 cursor-pointer px-2.5 py-1.5 rounded-xl border font-semibold transition ${
                      (options.cropMode ?? 'paper') === 'full'
                        ? 'bg-stone-100 text-stone-500 border-stone-200'
                        : 'bg-emerald-50 text-emerald-950 border-emerald-300/80'
                    }`}
                    title="自動判斷四周空白是否過多，智慧裁減多餘留白（完整頁面模式不裁切）"
                  >
                    <input
                      type="checkbox"
                      checked={
                        (options.cropMode ?? 'paper') !== 'full' &&
                        options.smartCrop !== false
                      }
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          smartCrop: e.target.checked,
                          cropMode: e.target.checked ? 'paper' : prev.cropMode,
                        }))
                      }
                      className="accent-emerald-600"
                    />
                    <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                    智慧裁切多餘空白
                  </label>
                  {isScrollMode && !isCoupletMode && !isCardMode && (
                    <label
                      className="flex items-center gap-1.5 cursor-pointer bg-sky-50 text-sky-950 px-2.5 py-1.5 rounded-xl border border-sky-200 font-semibold"
                      title="勾選輸出整個無限長度的捲軸作品；取消則僅擷取目前捲動畫面"
                    >
                      <input
                        type="checkbox"
                        checked={options.fullScrollExport !== false}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            fullScrollExport: e.target.checked,
                          }))
                        }
                        className="accent-sky-600"
                      />
                      無限捲軸整頁輸出
                    </label>
                  )}
                  {isCoupletSet && (
                    <label className="flex items-center gap-1.5 cursor-pointer bg-red-50 text-red-900 px-2.5 py-1.5 rounded-xl border border-red-200 font-semibold">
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
                      合成完整三件套
                    </label>
                  )}
                  <label className="flex items-center gap-1.5 cursor-pointer bg-white text-stone-700 px-2.5 py-1.5 rounded-xl border border-stone-200 font-medium">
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
                  <label className="flex items-center gap-1.5 cursor-pointer bg-white text-stone-700 px-2.5 py-1.5 rounded-xl border border-stone-200 font-medium">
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
                  <label className="flex items-center gap-1.5 cursor-pointer bg-red-50/70 text-red-900 px-2.5 py-1.5 rounded-xl border border-red-200/80 font-semibold">
                    <input
                      type="checkbox"
                      checked={options.includeSeal}
                      onChange={(e) =>
                        setOptions({ ...options, includeSeal: e.target.checked })
                      }
                      className="accent-red-700"
                    />
                    <Stamp className="w-3.5 h-3.5 text-red-700" />
                    加蓋朱砂落款印
                  </label>
                </div>
              </div>

              {/* Seal Customization (visible when includeSeal is ON) */}
              {options.includeSeal && (
                <div className="rounded-2xl border border-red-200/80 bg-red-50/40 p-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-red-950 mb-1">
                        落款文字（1–4字）
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={options.sealText}
                        onChange={(e) =>
                          setOptions({ ...options, sealText: e.target.value })
                        }
                        placeholder="墨跡"
                        className="w-full rounded-xl border border-red-200 bg-white px-3 py-1.5 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-red-600/25"
                      />
                    </div>
                    <div>
                      <label className="flex items-center justify-between text-[11px] font-semibold text-red-950 mb-1">
                        <span>落款字形（OFL 開源古字）</span>
                        {sealFontLoading && (
                          <span className="text-[10px] text-amber-700 font-normal">
                            古字載入中…
                          </span>
                        )}
                      </label>
                      <select
                        value={options.sealFontId ?? 'noto-serif-tc'}
                        onChange={(e) =>
                          setOptions({ ...options, sealFontId: e.target.value })
                        }
                        className="w-full rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-red-600/25"
                      >
                        <optgroup label="古字 / 印章推薦（SIL OFL 開源）">
                          {antiqueFonts.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="一般書法與楷宋字形">
                          {regularFonts.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </optgroup>
                        {customFonts.length > 0 && (
                          <optgroup label="本機匯入字體">
                            {customFonts.map((cf) => (
                              <option key={cf.id} value={cf.id}>
                                {cf.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Quick 1-tap antique seal font pills + carved texture toggle */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {SEAL_QUICK_FONTS.map((qf) => (
                        <button
                          key={qf.id}
                          type="button"
                          onClick={() =>
                            setOptions({ ...options, sealFontId: qf.id })
                          }
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition ${
                            (options.sealFontId ?? 'noto-serif-tc') === qf.id
                              ? 'bg-red-700 text-white border-red-700'
                              : 'bg-white text-red-900 border-red-200 hover:border-red-400'
                          }`}
                        >
                          {qf.label}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-red-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.sealAntique !== false}
                        onChange={(e) =>
                          setOptions({ ...options, sealAntique: e.target.checked })
                        }
                        className="accent-red-700"
                      />
                      仿古篆刻質感
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-red-950 mb-1">
                        印章樣式
                      </span>
                      <div className="grid grid-cols-3 gap-1 bg-white p-0.5 rounded-xl border border-red-200/80">
                        {SEAL_STYLES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              setOptions({ ...options, sealStyle: st.id })
                            }
                            className={`py-1 px-1.5 rounded-lg text-[11px] font-semibold transition ${
                              (options.sealStyle ?? 'solid') === st.id
                                ? 'bg-red-700 text-white shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-red-950 mb-1">
                        落款基準角
                      </span>
                      <div className="grid grid-cols-4 gap-1 bg-white p-0.5 rounded-xl border border-red-200/80">
                        {SEAL_POSITIONS.map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() =>
                              setOptions({
                                ...options,
                                sealPosition: pos.id,
                                sealOffsetX: 0,
                                sealOffsetY: 0,
                              })
                            }
                            className={`py-1 px-1 rounded-lg text-[11px] font-semibold transition ${
                              (options.sealPosition ?? 'bottom-left') === pos.id
                                ? 'bg-red-700 text-white shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Seal Scale & Fine Offset (or Drag Directly on Preview) */}
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-semibold text-red-950 shrink-0 w-14">
                        印章大小
                      </span>
                      <input
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.05}
                        value={options.sealScale ?? 1.0}
                        onChange={(e) =>
                          setOptions({
                            ...options,
                            sealScale: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-red-700"
                      />
                      <span className="text-[11px] font-mono text-red-900 w-10 text-right">
                        {Math.round((options.sealScale ?? 1.0) * 100)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-red-950 shrink-0 w-14">
                          水平偏移
                        </span>
                        <input
                          type="range"
                          min={-0.45}
                          max={0.45}
                          step={0.01}
                          value={options.sealOffsetX ?? 0}
                          onChange={(e) =>
                            setOptions({
                              ...options,
                              sealOffsetX: Number(e.target.value),
                            })
                          }
                          className="flex-1 accent-red-700"
                        />
                        <span className="text-[10px] font-mono text-red-900 w-9 text-right">
                          {Math.round((options.sealOffsetX ?? 0) * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-red-950 shrink-0 w-14">
                          垂直偏移
                        </span>
                        <input
                          type="range"
                          min={-0.45}
                          max={0.45}
                          step={0.01}
                          value={options.sealOffsetY ?? 0}
                          onChange={(e) =>
                            setOptions({
                              ...options,
                              sealOffsetY: Number(e.target.value),
                            })
                          }
                          className="flex-1 accent-red-700"
                        />
                        <span className="text-[10px] font-mono text-red-900 w-9 text-right">
                          {Math.round((options.sealOffsetY ?? 0) * 100)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] text-red-900/75">
                      <span>
                        提示：可直接拖曳上方預覽圖微調印章；亦可於「字帖→字體」匯入本機小篆 .ttf
                      </span>
                      {hasSealOffset && (
                        <button
                          type="button"
                          onClick={() =>
                            setOptions({
                              ...options,
                              sealOffsetX: 0,
                              sealOffsetY: 0,
                            })
                          }
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-red-200 text-red-800 font-semibold hover:bg-red-100/60 transition"
                        >
                          <RotateCcw className="w-3 h-3" /> 重置偏移
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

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
