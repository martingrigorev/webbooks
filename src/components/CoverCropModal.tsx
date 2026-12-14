import { Check, Crop, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';

interface CoverCropModalProps {
  imageSrc: string;
  allowSkipFull?: boolean;
  onConfirm: (croppedDataUrl: string) => Promise<void>;
  onUseFull?: () => Promise<void>;
  onCancel: () => void;
  lang: LanguageCode;
}

interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

const MIN_SIZE = 0.08;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function CoverCropModal({
  imageSrc,
  allowSkipFull = false,
  onConfirm,
  onUseFull,
  onCancel,
  lang,
}: CoverCropModalProps) {
  const t = translations[lang];
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [crop, setCrop] = useState<CropBox>({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 });
  const [aspectPreset, setAspectPreset] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startBox: CropBox;
    stageW: number;
    stageH: number;
  } | null>(null);

  const applyAspectPreset = useCallback(
    (ratio: number | null) => {
      setAspectPreset(ratio);
      if (!ratio || imgSize.w <= 0 || imgSize.h <= 0) {
        setCrop({ x: 0, y: 0, w: 1, h: 1 });
        return;
      }
      const imgRatio = imgSize.w / imgSize.h;
      let wNorm: number;
      let hNorm: number;
      if (ratio >= imgRatio) {
        wNorm = 0.94;
        hNorm = (wNorm * imgSize.w) / (ratio * imgSize.h);
        if (hNorm > 0.94) {
          hNorm = 0.94;
          wNorm = (hNorm * imgSize.h * ratio) / imgSize.w;
        }
      } else {
        hNorm = 0.94;
        wNorm = (hNorm * imgSize.h * ratio) / imgSize.w;
        if (wNorm > 0.94) {
          wNorm = 0.94;
          hNorm = (wNorm * imgSize.w) / (ratio * imgSize.h);
        }
      }
      wNorm = clamp(wNorm, MIN_SIZE, 1);
      hNorm = clamp(hNorm, MIN_SIZE, 1);
      setCrop({
        x: (1 - wNorm) / 2,
        y: (1 - hNorm) / 2,
        w: wNorm,
        h: hNorm,
      });
    },
    [imgSize.h, imgSize.w]
  );

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...crop },
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;

      const dx = (e.clientX - d.startX) / d.stageW;
      const dy = (e.clientY - d.startY) / d.stageH;
      const b = d.startBox;

      if (d.handle === 'move') {
        setCrop({
          x: clamp(b.x + dx, 0, 1 - b.w),
          y: clamp(b.y + dy, 0, 1 - b.h),
          w: b.w,
          h: b.h,
        });
        return;
      }

      let left = b.x;
      let top = b.y;
      let right = b.x + b.w;
      let bottom = b.y + b.h;

      if (d.handle.includes('w')) left = clamp(b.x + dx, 0, right - MIN_SIZE);
      if (d.handle.includes('e')) right = clamp(b.x + b.w + dx, left + MIN_SIZE, 1);
      if (d.handle.includes('n')) top = clamp(b.y + dy, 0, bottom - MIN_SIZE);
      if (d.handle.includes('s')) bottom = clamp(b.y + b.h + dy, top + MIN_SIZE, 1);

      let w = right - left;
      let h = bottom - top;

      if (aspectPreset && imgSize.w > 0 && imgSize.h > 0) {
        const pxRatio = aspectPreset;
        if (d.handle === 'n' || d.handle === 's') {
          w = (h * imgSize.h * pxRatio) / imgSize.w;
          if (left + w > 1) {
            w = 1 - left;
            h = (w * imgSize.w) / (pxRatio * imgSize.h);
            if (d.handle === 'n') top = bottom - h;
            else bottom = top + h;
          }
          right = left + w;
        } else {
          h = (w * imgSize.w) / (pxRatio * imgSize.h);
          if (d.handle.includes('n')) {
            if (bottom - h < 0) {
              h = bottom;
              w = (h * imgSize.h * pxRatio) / imgSize.w;
              left = d.handle.includes('w') ? right - w : left;
            }
            top = bottom - h;
          } else {
            if (top + h > 1) {
              h = 1 - top;
              w = (h * imgSize.h * pxRatio) / imgSize.w;
              if (d.handle.includes('w')) left = right - w;
              else right = left + w;
            }
            bottom = top + h;
          }
        }
      }

      setCrop({
        x: clamp(left, 0, 1 - MIN_SIZE),
        y: clamp(top, 0, 1 - MIN_SIZE),
        w: clamp(right - left, MIN_SIZE, 1),
        h: clamp(bottom - top, MIN_SIZE, 1),
      });
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [aspectPreset, imgSize.h, imgSize.w]);

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img) return;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return;

    setSaving(true);
    try {
      const sx = Math.max(0, Math.round(crop.x * natW));
      const sy = Math.max(0, Math.round(crop.y * natH));
      const sw = Math.max(16, Math.min(natW - sx, Math.round(crop.w * natW)));
      const sh = Math.max(16, Math.min(natH - sy, Math.round(crop.h * natH)));

      const maxOutW = 900;
      const maxOutH = 1440;
      const scale = Math.min(1, maxOutW / sw, maxOutH / sh);
      const outW = Math.max(1, Math.round(sw * scale));
      const outH = Math.max(1, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      let dataUrl = canvas.toDataURL('image/webp', 0.9);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      }
      await onConfirm(dataUrl);
    } finally {
      setSaving(false);
    }
  };

  const handleUseFullClick = async () => {
    if (!onUseFull) return;
    setSaving(true);
    try {
      await onUseFull();
    } finally {
      setSaving(false);
    }
  };

  const cropLeftPct = `${(crop.x * 100).toFixed(3)}%`;
  const cropTopPct = `${(crop.y * 100).toFixed(3)}%`;
  const cropWidthPct = `${(crop.w * 100).toFixed(3)}%`;
  const cropHeightPct = `${(crop.h * 100).toFixed(3)}%`;

  const outPxW = imgSize.w > 0 ? Math.round(crop.w * imgSize.w) : 0;
  const outPxH = imgSize.h > 0 ? Math.round(crop.h * imgSize.h) : 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={() => !saving && onCancel()}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-[var(--t-surface)] border border-[var(--t-border)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--t-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="h-4 w-4 text-[var(--t-text-muted)] shrink-0" />
            <h3 className="font-display text-base font-semibold text-[var(--t-text)] truncate">
              {t.bookModal.cropTitle}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-hover)] disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--t-text-muted)]">{t.bookModal.cropHint}</p>
            {outPxW > 0 && outPxH > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-[var(--t-text-muted)]">
                {outPxW} × {outPxH} px
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: t.bookModal.cropRatioFree, ratio: null },
              { label: '2:3', ratio: 2 / 3 },
              { label: '5:8', ratio: 5 / 8 },
              { label: '1:1', ratio: 1 },
            ].map((preset) => {
              const active =
                preset.ratio === null
                  ? aspectPreset === null
                  : aspectPreset !== null && Math.abs(aspectPreset - preset.ratio) < 0.001;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyAspectPreset(preset.ratio)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[var(--t-accent)] border-[var(--t-accent)] text-[var(--t-accent-ink)]'
                      : 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text-secondary)] hover:bg-[var(--t-hover-strong)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setAspectPreset(null);
                setCrop({ x: 0, y: 0, w: 1, h: 1 });
              }}
              className="px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--t-border)] bg-[var(--t-surface-alt)] text-[var(--t-text-secondary)] hover:bg-[var(--t-hover-strong)] inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              {t.bookModal.cropReset}
            </button>
          </div>

          <div className="flex items-center justify-center rounded-xl bg-black/85 p-3 sm:p-4 overflow-hidden">
            <div
              ref={stageRef}
              className="relative inline-block max-w-full select-none touch-none"
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setImgSize({
                    w: el.naturalWidth || el.width,
                    h: el.naturalHeight || el.height,
                  });
                }}
                className="block max-h-[52vh] max-w-full w-auto h-auto object-contain pointer-events-none"
              />

              {/* Darkened regions outside crop */}
              <div
                className="absolute inset-x-0 top-0 bg-black/60 pointer-events-none"
                style={{ height: cropTopPct }}
              />
              <div
                className="absolute inset-x-0 bottom-0 bg-black/60 pointer-events-none"
                style={{ top: `${((crop.y + crop.h) * 100).toFixed(3)}%` }}
              />
              <div
                className="absolute left-0 bg-black/60 pointer-events-none"
                style={{
                  top: cropTopPct,
                  height: cropHeightPct,
                  width: cropLeftPct,
                }}
              />
              <div
                className="absolute right-0 bg-black/60 pointer-events-none"
                style={{
                  top: cropTopPct,
                  height: cropHeightPct,
                  left: `${((crop.x + crop.w) * 100).toFixed(3)}%`,
                }}
              />

              {/* Interactive crop frame */}
              <div
                onPointerDown={(e) => startDrag('move', e)}
                style={{
                  left: cropLeftPct,
                  top: cropTopPct,
                  width: cropWidthPct,
                  height: cropHeightPct,
                }}
                className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)] cursor-move"
              >
                {/* Rule-of-thirds guides */}
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/30 pointer-events-none" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/30 pointer-events-none" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/30 pointer-events-none" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/30 pointer-events-none" />

                {/* Corner handles */}
                <div
                  onPointerDown={(e) => startDrag('nw', e)}
                  className="absolute -left-2 -top-2 h-5 w-5 rounded-full bg-white border-2 border-neutral-900 shadow cursor-nwse-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('ne', e)}
                  className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-white border-2 border-neutral-900 shadow cursor-nesw-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('sw', e)}
                  className="absolute -left-2 -bottom-2 h-5 w-5 rounded-full bg-white border-2 border-neutral-900 shadow cursor-nesw-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('se', e)}
                  className="absolute -right-2 -bottom-2 h-5 w-5 rounded-full bg-white border-2 border-neutral-900 shadow cursor-nwse-resize"
                />

                {/* Edge handles */}
                <div
                  onPointerDown={(e) => startDrag('n', e)}
                  className="absolute left-1/2 -translate-x-1/2 -top-1.5 h-3 w-8 rounded-full bg-white/90 border border-neutral-900 cursor-ns-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('s', e)}
                  className="absolute left-1/2 -translate-x-1/2 -bottom-1.5 h-3 w-8 rounded-full bg-white/90 border border-neutral-900 cursor-ns-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('w', e)}
                  className="absolute top-1/2 -translate-y-1/2 -left-1.5 h-8 w-3 rounded-full bg-white/90 border border-neutral-900 cursor-ew-resize"
                />
                <div
                  onPointerDown={(e) => startDrag('e', e)}
                  className="absolute top-1/2 -translate-y-1/2 -right-1.5 h-8 w-3 rounded-full bg-white/90 border border-neutral-900 cursor-ew-resize"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--t-border)] bg-[var(--t-surface-alt)]/50">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-3.5 h-9 rounded-lg border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)] disabled:opacity-50"
          >
            {t.upload.cancel}
          </button>
          {allowSkipFull && onUseFull && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleUseFullClick()}
              className="px-3.5 h-9 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] text-xs font-medium text-[var(--t-text)] hover:bg-[var(--t-hover)] disabled:opacity-50"
            >
              {t.bookModal.cropUseFull}
            </button>
          )}
          <button
            type="button"
            disabled={saving || imgSize.w <= 0}
            onClick={() => void handleConfirmCrop()}
            className="px-4 h-9 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? t.bookModal.cropping : t.bookModal.cropApplyOverwrite}
          </button>
        </div>
      </div>
    </div>
  );
}
