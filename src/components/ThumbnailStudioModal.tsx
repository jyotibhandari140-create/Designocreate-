import React, { useEffect, useState } from 'react';
import { Camera, Download, Image as ImageIcon, RefreshCw, X } from 'lucide-react';
import type { Project } from '../engine/types';

interface ThumbnailStudioModalProps {
  project: Project;
  currentTime: number;
  captureStageThumbnail: () => string | null;
  onSaveProjectThumbnail: (dataUrl: string) => void;
  onClose: () => void;
}

export const ThumbnailStudioModal: React.FC<ThumbnailStudioModalProps> = ({
  project,
  currentTime,
  captureStageThumbnail,
  onSaveProjectThumbnail,
  onClose,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(() => captureStageThumbnail() ?? project.thumbnail ?? null);

  useEffect(() => {
    const cap = captureStageThumbnail();
    if (cap) setPreviewUrl(cap);
  }, [captureStageThumbnail]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDownload = (format: 'png' | 'jpeg') => {
    if (!previewUrl) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1280;
      canvas.height = img.naturalHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const outUrl =
        format === 'jpeg' ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = project.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'thumbnail';
      link.href = outUrl;
      link.download = `${safeName}-thumbnail.${format === 'jpeg' ? 'jpg' : 'png'}`;
      link.click();
    };
    img.src = previewUrl;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thumbnail Studio"
      data-testid="thumbnail-studio-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0E1422] border border-[#23314C] shadow-2xl overflow-hidden text-[#EEF2F7]">
        <div className="px-5 py-3.5 border-b border-[#23314C] bg-[#0B101C] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#23E2B8]" />
            <h2 className="font-display font-bold text-sm">Thumbnail Capture Studio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Thumbnail Studio"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="aspect-video rounded-xl bg-[#090D16] border border-[#23314C] overflow-hidden flex items-center justify-center">
            {previewUrl ? (
              <img src={previewUrl} alt="Project thumbnail preview" className="w-full h-full object-contain" />
            ) : (
              <p className="text-xs text-[#93A3BD]">Stage preview unavailable</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#93A3BD]">
            <span>Captured from live playhead ({currentTime.toFixed(2)}s · {project.aspectRatio})</span>
            <button
              type="button"
              onClick={() => {
                const cap = captureStageThumbnail();
                if (cap) setPreviewUrl(cap);
              }}
              className="h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span>Re-capture Frame</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="thumbnail-save-project-btn"
              disabled={!previewUrl}
              onClick={() => {
                if (previewUrl) {
                  onSaveProjectThumbnail(previewUrl);
                  onClose();
                }
              }}
              className="h-9 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Set Project Cover</span>
            </button>
            <button
              type="button"
              disabled={!previewUrl}
              onClick={() => handleDownload('png')}
              className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              disabled={!previewUrl}
              onClick={() => handleDownload('jpeg')}
              className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[#F59E22]" />
              <span>Download JPG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
