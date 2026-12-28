import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Music,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioLayer, Layer, ProjectAudioSettings } from '../engine/types';

interface VoicePanelProps {
  layers: Layer[];
  currentTime: number;
  audioSettings?: ProjectAudioSettings;
  onUpdateAudioSettings: (patch: Partial<ProjectAudioSettings>) => void;
  onUpdateLayerVolume: (layerId: string, volume: number, isMuted: boolean) => void;
  onAddRecordedAudioLayer: (audioBlob: Blob, durationSec: number, name: string) => void;
  onSeek: (time: number) => void;
}

export const VoicePanel: React.FC<VoicePanelProps> = ({
  layers,
  currentTime,
  audioSettings = { masterVolume: 100, masterMuted: false, duckingAmount: 60, duckingEnabled: true },
  onUpdateAudioSettings,
  onUpdateLayerVolume,
  onAddRecordedAudioLayer,
  onSeek,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [hasMicPermission, setHasMicPermission] = useState<boolean | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef<number>(0);

  // Audio layers in the project
  const audioLayers = layers.filter((l) => l.type === 'audio') as AudioLayer[];
  const mediaWithAudio = layers.filter((l) => l.type === 'video');

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateMeter = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();
    } catch {
      // AudioContext fallback
    }
  };

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setHasMicPermission(true);
      startLevelMeter(stream);

      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const fullBlob = new Blob(chunksRef.current, { type: mimeType });
        setLastBlob(fullBlob);
        const url = URL.createObjectURL(fullBlob);
        setRecordedPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      };

      recorder.start(100);
      setIsRecording(true);
      recordStartTimeRef.current = Date.now();
      setRecordDuration(0);

      timerRef.current = window.setInterval(() => {
        setRecordDuration((Date.now() - recordStartTimeRef.current) / 1000);
      }, 100);
    } catch {
      setHasMicPermission(false);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    audioContextRef.current = null;
    analyserRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setMicLevel(0);
  };

  const handleApplyRecordingToTimeline = () => {
    if (!lastBlob) return;
    const dur = Math.max(1, recordDuration);
    const clipName = `Voiceover ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })}`;
    onAddRecordedAudioLayer(lastBlob, dur, clipName);
    setRecordedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setLastBlob(null);
    setRecordDuration(0);
  };

  const handleDiscardRecording = () => {
    setRecordedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setLastBlob(null);
    setRecordDuration(0);
  };

  useEffect(() => {
    return () => {
      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
      }
    };
  }, [recordedPreviewUrl]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      analyserRef.current = null;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return (
    <div data-testid="voice-panel" className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Mic className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Voice & Audio Studio</span>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#121A2B] text-[#93A3BD] border border-[#23314C]">
          {audioLayers.length} audio {audioLayers.length === 1 ? 'track' : 'tracks'}
        </span>
      </div>

      {/* ── Microphone Voiceover Recorder ────────────────────────────────────── */}
      <section className="space-y-3 p-3.5 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isRecording ? 'bg-[#EF4444] animate-pulse' : 'bg-[#64748B]'
              }`}
            />
            <span className="text-[11px] font-semibold text-[#EEF2F7]">
              {isRecording ? 'Recording Live Voiceover...' : 'Record Voiceover'}
            </span>
          </div>
          <span className="font-mono text-xs text-[#23E2B8]">
            {recordDuration.toFixed(1)}s
          </span>
        </div>

        {/* Audio VU Peak Meter */}
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-[#64748B]">
            <span>INPUT LEVEL</span>
            <span>{micLevel}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#121A2B] overflow-hidden p-0.5 border border-[#23314C]">
            <div
              className={`h-full rounded-full transition-all duration-75 ${
                micLevel > 80
                  ? 'bg-gradient-to-r from-[#23E2B8] via-[#F59E22] to-[#EF4444]'
                  : 'bg-gradient-to-r from-[#23E2B8] to-[#38BDF8]'
              }`}
              style={{ width: `${micLevel}%` }}
            />
          </div>
        </div>

        {/* Record Controls */}
        <div className="flex items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              data-testid="start-record-btn"
              onClick={handleStartRecording}
              className="flex-1 h-8 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Record at Playhead ({currentTime.toFixed(2)}s)</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="stop-record-btn"
              onClick={handleStopRecording}
              className="flex-1 h-8 rounded-lg bg-[#23E2B8] hover:bg-[#1FD2AA] text-[#090D16] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm animate-pulse"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Finish Recording</span>
            </button>
          )}
        </div>

        {hasMicPermission === false && (
          <p className="text-[10px] text-[#EF4444]">
            Microphone access denied. Please allow microphone permissions in your browser.
          </p>
        )}

        {/* Recorded Clip Review Box */}
        {recordedPreviewUrl && (
          <div className="p-2.5 rounded-lg bg-[#0E1524] border border-[#23E2B8]/40 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#23E2B8]">
              <span>Clip Recorded ({recordDuration.toFixed(1)}s)</span>
              <audio src={recordedPreviewUrl} controls className="h-6 max-w-[140px]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="discard-record-btn"
                onClick={handleDiscardRecording}
                className="h-7 rounded-lg bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EF4444]"
              >
                Discard
              </button>
              <button
                type="button"
                data-testid="add-record-to-timeline-btn"
                onClick={handleApplyRecordingToTimeline}
                className="h-7 rounded-lg bg-[#23E2B8] text-[#090D16] font-semibold text-[10px]"
              >
                Add to Timeline
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ── Master & Audio Ducking ─────────────────────────────────────── */}
      <section className="space-y-3 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Master Mix & Ducking</span>
          <button
            type="button"
            data-testid="master-mute-btn"
            onClick={() => onUpdateAudioSettings({ masterMuted: !audioSettings.masterMuted })}
            className={`p-1 rounded-md border text-[10px] ${
              audioSettings.masterMuted
                ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {audioSettings.masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Master Volume */}
        <div>
          <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
            <span>Master Volume</span>
            <span className="font-mono text-[#EEF2F7]">{audioSettings.masterVolume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={audioSettings.masterVolume}
            data-testid="master-volume-slider"
            onChange={(e) => onUpdateAudioSettings({ masterVolume: parseInt(e.target.value, 10) })}
            className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
          />
        </div>

        {/* Ducking Amount */}
        <div>
          <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
            <span>Auto Music Ducking (Under Voice)</span>
            <span className="font-mono text-[#EEF2F7]">{audioSettings.duckingAmount}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={audioSettings.duckingAmount}
            data-testid="ducking-amount-slider"
            onChange={(e) => onUpdateAudioSettings({ duckingAmount: parseInt(e.target.value, 10) })}
            className="w-full accent-[#38BDF8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </section>

      {/* ── Active Audio Tracks in Project ───────────────────────────────────── */}
      <section className="space-y-2">
        <span className="text-[11px] font-medium text-[#EEF2F7] block">
          Project Audio Tracks ({audioLayers.length + mediaWithAudio.length})
        </span>

        {audioLayers.length === 0 && mediaWithAudio.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#090D16] border border-[#23314C] text-center space-y-1">
            <Music className="w-5 h-5 text-[#64748B] mx-auto" />
            <p className="text-[11px] text-[#EEF2F7]">No audio or video tracks</p>
            <p className="text-[10px] text-[#64748B]">
              Record voiceover above or import an audio file in Add Media.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {audioLayers.map((track) => (
              <div
                key={track.id}
                data-testid={`audio-track-${track.id}`}
                className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <Music className="w-3 h-3 text-[#38BDF8]" />
                    <span className="font-medium text-[#EEF2F7] text-[11px] truncate max-w-[140px]">
                      {track.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSeek(track.inPoint)}
                    className="text-[9px] font-mono text-[#38BDF8] hover:underline flex items-center gap-0.5"
                  >
                    <Play className="w-2 h-2 fill-current" />
                    <span>{track.inPoint.toFixed(1)}s</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={track.content.volume ?? 100}
                    data-testid={`track-vol-${track.id}`}
                    onChange={(e) =>
                      onUpdateLayerVolume(track.id, parseInt(e.target.value, 10), track.content.muted)
                    }
                    className="flex-1 accent-[#38BDF8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="font-mono text-[10px] text-[#93A3BD] w-7 text-right">
                    {track.content.volume ?? 100}%
                  </span>
                  <button
                    type="button"
                    data-testid={`track-mute-${track.id}`}
                    onClick={() =>
                      onUpdateLayerVolume(track.id, track.content.volume ?? 100, !track.content.muted)
                    }
                    className={`p-1 rounded border text-[10px] ${
                      track.content.muted
                        ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                        : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                    }`}
                  >
                    {track.content.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
