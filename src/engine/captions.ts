import type { CaptionBlock, CaptionStylePreset, ProjectCaptions } from './types';

export const DEFAULT_PROJECT_CAPTIONS: ProjectCaptions = {
  enabled: true,
  blocks: [],
  stylePreset: 'boxed',
  fontSize: 28,
  color: '#FFFFFF',
  backgroundColor: 'rgba(9, 13, 22, 0.82)',
  backgroundPadding: 12,
  borderRadius: 10,
  positionY: 14,
  highlightActiveWord: true,
};

export const CAPTION_STYLE_PRESETS: readonly {
  id: CaptionStylePreset;
  label: string;
  description: string;
  styles: {
    color: string;
    backgroundColor: string;
    backgroundPadding: number;
    borderRadius: number;
  };
}[] = [
  {
    id: 'clean',
    label: 'Clean Text',
    description: 'Subtle high-contrast drop-shadow text',
    styles: {
      color: '#FFFFFF',
      backgroundColor: 'transparent',
      backgroundPadding: 0,
      borderRadius: 0,
    },
  },
  {
    id: 'boxed',
    label: 'Dark Boxed Pill',
    description: 'Crisp rounded backdrop pill for maximum readability',
    styles: {
      color: '#FFFFFF',
      backgroundColor: 'rgba(9, 13, 22, 0.84)',
      backgroundPadding: 12,
      borderRadius: 12,
    },
  },
  {
    id: 'neon',
    label: 'Neon Punch',
    description: 'High-energy cyan and yellow creator text',
    styles: {
      color: '#23E2B8',
      backgroundColor: 'rgba(14, 20, 34, 0.92)',
      backgroundPadding: 14,
      borderRadius: 14,
    },
  },
  {
    id: 'karaoke',
    label: 'Active Word Pop',
    description: 'Highlighting each spoken word in bright amber as audio plays',
    styles: {
      color: '#F8FAFC',
      backgroundColor: 'rgba(7, 11, 20, 0.88)',
      backgroundPadding: 12,
      borderRadius: 12,
    },
  },
  {
    id: 'outline',
    label: 'Heavy Outline',
    description: 'Bold stroke typography for shorts and reels',
    styles: {
      color: '#FDE047',
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      backgroundPadding: 10,
      borderRadius: 8,
    },
  },
];

export function formatSrtTimestamp(seconds: number): string {
  const s = Math.max(0, seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const millis = Math.floor((s % 1) * 1000);
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs
    .toString()
    .padStart(2, '0')},${millis.toString().padStart(3, '0')}`;
}

export function parseSrtTimestamp(timeStr: string): number {
  const clean = timeStr.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const hrs = parseFloat(parts[0]) || 0;
    const mins = parseFloat(parts[1]) || 0;
    const secs = parseFloat(parts[2]) || 0;
    return hrs * 3600 + mins * 60 + secs;
  }
  return parseFloat(clean) || 0;
}

export function parseSrt(srtContent: string): CaptionBlock[] {
  const normalized = srtContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocksRaw = normalized.split(/\n\s*\n/);
  const result: CaptionBlock[] = [];

  for (let i = 0; i < blocksRaw.length; i++) {
    const lines = blocksRaw[i].trim().split('\n');
    if (lines.length < 2) continue;

    let timeLineIndex = 0;
    if (/^\d+$/.test(lines[0].trim())) {
      timeLineIndex = 1;
    }
    const timeMatch = lines[timeLineIndex]?.match(
      /(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/,
    );
    if (!timeMatch) continue;

    const startTime = parseSrtTimestamp(timeMatch[1]);
    const endTime = parseSrtTimestamp(timeMatch[2]);
    const textLines = lines.slice(timeLineIndex + 1).join('\n').trim();
    if (textLines && endTime > startTime) {
      result.push({
        id: `cap_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        startTime,
        endTime,
        text: textLines,
      });
    }
  }

  return result.sort((a, b) => a.startTime - b.startTime);
}

export function exportSrt(blocks: CaptionBlock[]): string {
  const sorted = [...blocks].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map((b, idx) => {
      const idxNum = idx + 1;
      const times = `${formatSrtTimestamp(b.startTime)} --> ${formatSrtTimestamp(b.endTime)}`;
      return `${idxNum}\n${times}\n${b.text.trim()}\n`;
    })
    .join('\n');
}

export function exportVtt(blocks: CaptionBlock[]): string {
  const sorted = [...blocks].sort((a, b) => a.startTime - b.startTime);
  const body = sorted
    .map((b) => {
      const start = formatSrtTimestamp(b.startTime).replace(',', '.');
      const end = formatSrtTimestamp(b.endTime).replace(',', '.');
      return `${start} --> ${end}\n${b.text.trim()}\n`;
    })
    .join('\n');
  return `WEBVTT\n\n${body}`;
}

export function getActiveCaption(
  captions: ProjectCaptions | undefined,
  currentTime: number,
): CaptionBlock | null {
  if (!captions?.enabled || !captions.blocks?.length) return null;
  return (
    captions.blocks.find((b) => currentTime >= b.startTime && currentTime <= b.endTime) ?? null
  );
}

export function getActiveWordIndex(caption: CaptionBlock | null, currentTime: number): number {
  if (!caption) return -1;
  const dur = caption.endTime - caption.startTime;
  if (dur <= 0) return 0;
  const progress = Math.max(0, Math.min(1, (currentTime - caption.startTime) / dur));
  const words = caption.text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return -1;
  return Math.min(words.length - 1, Math.floor(progress * words.length));
}

export function autoGenerateCaptionsFromText(
  fullText: string,
  totalDuration: number,
  wordsPerBlock = 5,
): CaptionBlock[] {
  const words = fullText.trim().split(/\s+/).filter(Boolean);
  if (!words.length || totalDuration <= 0) return [];

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerBlock) {
    chunks.push(words.slice(i, i + wordsPerBlock).join(' '));
  }

  const chunkDur = totalDuration / chunks.length;
  return chunks.map((chunk, idx) => ({
    id: `cap_auto_${Date.now().toString(36)}_${idx}`,
    startTime: Number((idx * chunkDur).toFixed(2)),
    endTime: Number(Math.min(totalDuration, (idx + 1) * chunkDur - 0.05).toFixed(2)),
    text: chunk,
  }));
}
