import React, { useRef, useState } from 'react';
import { Lock, Move } from 'lucide-react';
import { buildFontFamilyString } from '../data/fonts';
import { getTraceRoleMeta } from '../data/tracePresets';
import type {
  ScriptConversion,
  TraceBlock,
  TraceBlockScope,
} from '../types';
import { convertScript } from '../utils/converter';
import { isBlockInScope, type RectBox } from '../utils/gridFit';

interface TraceBlocksOverlayProps {
  blocks: TraceBlock[];
  activeScope: TraceBlockScope;
  showBlocks: boolean;
  editMode: boolean;
  selectedBlockId: string | null;
  frameRect: RectBox;
  autoWrapInMargins?: boolean;
  zoom: number;
  scrollX: number;
  scrollY: number;
  scrollLayerRef?: React.RefObject<HTMLDivElement | null>;
  defaultFontStack: string[];
  defaultColor: string;
  defaultOpacity: number;
  conversion: ScriptConversion;
  onSelectBlock: (id: string) => void;
  onMoveBlock: (id: string, x: number, y: number) => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

const SNAP_THRESHOLD = 0.012;

export const TraceBlocksOverlay: React.FC<TraceBlocksOverlayProps> = ({
  blocks,
  activeScope,
  showBlocks,
  editMode,
  selectedBlockId,
  frameRect,
  autoWrapInMargins = true,
  zoom,
  scrollX,
  scrollY,
  scrollLayerRef,
  defaultFontStack,
  defaultColor,
  defaultOpacity,
  conversion,
  onSelectBlock,
  onMoveBlock,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ cx: boolean; cy: boolean }>({
    cx: false,
    cy: false,
  });

  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  if (!showBlocks && !editMode) return null;

  const scopedBlocks = blocks.filter(
    (b) => isBlockInScope(b.scope, activeScope) && (b.visible || editMode)
  );

  if (scopedBlocks.length === 0 && !editMode) return null;

  const safeZoom = Math.max(0.25, zoom);
  const safeFrameW = Math.max(1, frameRect.width);
  const safeFrameH = Math.max(1, frameRect.height);

  const handleBlockPointerDown = (
    block: TraceBlock,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!editMode) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectBlock(block.id);

    if (block.locked) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer IDs
    }

    dragRef.current = {
      id: block.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: block.x,
      startY: block.y,
    };
    setDraggingId(block.id);
  };

  const handleBlockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();

    const dxNorm = (e.clientX - drag.startClientX) / (safeZoom * safeFrameW);
    const dyNorm = (e.clientY - drag.startClientY) / (safeZoom * safeFrameH);

    let nextX = clamp(drag.startX + dxNorm, 0.02, 0.98);
    let nextY = clamp(drag.startY + dyNorm, 0.02, 0.98);

    const snapCx = Math.abs(nextX - 0.5) <= SNAP_THRESHOLD;
    const snapCy = Math.abs(nextY - 0.5) <= SNAP_THRESHOLD;
    if (snapCx) nextX = 0.5;
    if (snapCy) nextY = 0.5;

    setSnapGuides((prev) =>
      prev.cx === snapCx && prev.cy === snapCy ? prev : { cx: snapCx, cy: snapCy }
    );

    onMoveBlock(drag.id, Number(nextX.toFixed(4)), Number(nextY.toFixed(4)));
  };

  const handleBlockPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    dragRef.current = null;
    setDraggingId(null);
    setSnapGuides({ cx: false, cy: false });
  };

  return (
    <div
      className={`absolute inset-0 w-full h-full overflow-hidden select-none ${
        editMode ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{ zIndex: editMode ? 20 : undefined }}
      onPointerDown={
        editMode
          ? (e) => {
              // Swallow pointer events on empty space in layout mode so ink canvas never draws
              e.stopPropagation();
            }
          : undefined
      }
    >
      {/* GPU-composited scroll offset layer synced in lockstep with CanvasStage rAF scroll */}
      <div
        ref={scrollLayerRef}
        className="absolute inset-0 w-full h-full will-change-transform"
        style={{
          transform: `translate3d(${-scrollX}px, ${-scrollY}px, 0)`,
        }}
      >
        {/* Subtle frame & center snap guides while editing layout */}
        {editMode && (
          <div
            className="pointer-events-none absolute border border-dashed border-amber-500/45 rounded-md"
            style={{
              left: `${frameRect.x}px`,
              top: `${frameRect.y}px`,
              width: `${frameRect.width}px`,
              height: `${frameRect.height}px`,
            }}
          >
            {snapGuides.cx && (
              <div className="absolute top-0 bottom-0 left-1/2 -translate-x-px w-0.5 bg-amber-500/80" />
            )}
            {snapGuides.cy && (
              <div className="absolute left-0 right-0 top-1/2 -translate-y-px h-0.5 bg-amber-500/80" />
            )}
          </div>
        )}

        {/* Render each TraceBlock */}
        {scopedBlocks.map((block) => {
          if (!block.visible && !editMode) return null;

          const isSelected = editMode && selectedBlockId === block.id;
          const isDragging = draggingId === block.id;
          const roleMeta = getTraceRoleMeta(block.role);
          const fontFamily = buildFontFamilyString(
            block.fontId
              ? [block.fontId, ...defaultFontStack.filter((id) => id !== block.fontId)]
              : defaultFontStack
          );
          const renderedText = convertScript(block.text || '', conversion);
          const baseOpacity = block.opacity ?? defaultOpacity;
          const effectiveOpacity = editMode
            ? block.visible
              ? Math.max(0.45, baseOpacity)
              : 0.2
            : baseOpacity;

          const pxLeft = frameRect.x + block.x * frameRect.width;
          const pxTop = frameRect.y + block.y * frameRect.height;
          const isVertical = block.direction === 'vertical';

          return (
            <div
              key={block.id}
              onPointerDown={(e) => handleBlockPointerDown(block, e)}
              onPointerMove={handleBlockPointerMove}
              onPointerUp={handleBlockPointerEnd}
              onPointerCancel={handleBlockPointerEnd}
              className={`absolute ${
                editMode
                  ? `touch-none rounded-xl px-2 py-1 transition-shadow ${
                      block.locked ? 'cursor-not-allowed' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
                    } ${
                      isSelected
                        ? 'ring-2 ring-amber-500 bg-amber-500/8 shadow-sm'
                        : 'border border-dashed border-stone-500/55 hover:border-amber-500/80 hover:bg-amber-500/5'
                    }`
                  : 'pointer-events-none'
              }`}
              style={{
                left: `${pxLeft}px`,
                top: `${pxTop}px`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              {/* Floating Role + Size Badge in Layout Edit Mode */}
              {editMode && (
                <div
                  className={`pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-sm border ${
                    isSelected
                      ? 'bg-amber-500 text-stone-950 border-amber-600'
                      : 'bg-stone-900/85 text-stone-100 border-stone-700'
                  }`}
                >
                  {block.locked ? (
                    <Lock className="w-2.5 h-2.5 shrink-0" />
                  ) : (
                    <Move className="w-2.5 h-2.5 shrink-0" />
                  )}
                  <span>{block.label || roleMeta.label}</span>
                  <span className="opacity-75 font-mono">{Math.round(block.fontSize)}px</span>
                  {!block.visible && <span className="text-red-300">(已隱藏)</span>}
                </div>
              )}

              {/* Tracing Text Preview */}
              <div
                style={{
                  fontFamily,
                  fontSize: `${block.fontSize}px`,
                  lineHeight: block.lineHeight,
                  letterSpacing: `${block.letterSpacing}em`,
                  color: block.color || defaultColor,
                  opacity: effectiveOpacity,
                  textAlign: block.align,
                  whiteSpace: autoWrapInMargins ? 'pre-wrap' : 'pre',
                  overflowWrap: autoWrapInMargins ? 'anywhere' : undefined,
                  maxWidth:
                    autoWrapInMargins && !isVertical
                      ? `${Math.max(40, Math.floor(frameRect.width - 8))}px`
                      : undefined,
                  maxHeight:
                    autoWrapInMargins && isVertical
                      ? `${Math.max(40, Math.floor(frameRect.height - 8))}px`
                      : undefined,
                  writingMode: isVertical ? 'vertical-rl' : 'horizontal-tb',
                  textOrientation: isVertical ? 'upright' : 'mixed',
                }}
              >
                {renderedText || (editMode ? `（空白${roleMeta.label}）` : '')}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
