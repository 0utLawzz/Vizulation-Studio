import React, { useState, useMemo, useEffect } from 'react';
import { VisualizerConfig } from '../types/visualizer';
import {
  X,
  Download,
  Film,
  Camera,
  Check,
  Smartphone,
  Tv,
  Square,
  Clock,
  Scissors,
  HardDrive,
  Zap,
  RotateCcw
} from 'lucide-react';

import { VideoExporter } from '../services/videoExporter';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: VisualizerConfig;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  onStartExport: (
    startTime: number,
    endTime: number,
    fps: 24 | 30 | 60,
    bitrateBps: number,
    headless: boolean,
    format: 'mp4' | 'webm'
  ) => void;
  onCancelExport: () => void;
  isExporting: boolean;
  exportProgress: number;
  exportElapsed: number;
  exportTotalDuration: number;
  completedBlob: Blob | null;
  completedFormat?: 'mp4' | 'webm';
  onDownloadCompleted: () => void;
  onCaptureSnapshot: () => void;
  trackDuration?: number;
  currentPlaybackTime?: number;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
  onStartExport,
  onCancelExport,
  isExporting,
  exportProgress,
  exportElapsed,
  exportTotalDuration,
  completedBlob,
  completedFormat = 'mp4',
  onDownloadCompleted,
  onCaptureSnapshot,
  trackDuration = 30,
  currentPlaybackTime = 0
}) => {
  const maxDuration = Math.max(5, trackDuration || config.audio.duration || 30);

  const [rangeMode, setRangeMode] = useState<'full' | 'selected'>('selected');
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(() => Math.min(15, maxDuration));
  const [selectedFps, setSelectedFps] = useState<24 | 30 | 60>(30);
  const [selectedBitrate, setSelectedBitrate] = useState<number>(8000000);
  const [headlessMode, setHeadlessMode] = useState<boolean>(true);
  const [exportFormat, setExportFormat] = useState<'mp4' | 'webm'>('mp4');
  const [mp4Supported, setMp4Supported] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    VideoExporter.isWebCodecsMp4Supported(1280, 720, selectedFps).then((codec) => {
      if (!mounted) return;
      const supported = Boolean(codec);
      setMp4Supported(supported);
      if (!supported) setExportFormat('webm');
    });
    return () => {
      mounted = false;
    };
  }, [selectedFps]);

  useEffect(() => {
    if (rangeMode === 'full') {
      setStartTime(0);
      setEndTime(maxDuration);
    } else if (endTime > maxDuration) {
      setEndTime(maxDuration);
    }
  }, [maxDuration, rangeMode, endTime]);

  const effectiveDuration = useMemo(() => {
    if (rangeMode === 'full') return maxDuration;
    const dur = Math.max(0.5, endTime - startTime);
    return Math.min(maxDuration, dur);
  }, [rangeMode, startTime, endTime, maxDuration]);

  const estimatedSize = useMemo(() => {
    const audioBitrateBps = 192000;
    const totalBitrateBps = selectedBitrate + audioBitrateBps;
    const totalBytes = (totalBitrateBps * effectiveDuration) / 8;
    const totalMB = totalBytes / (1024 * 1024);
    const totalFrames = Math.round(effectiveDuration * selectedFps);
    const formatted =
      totalMB >= 1024 ? `${(totalMB / 1024).toFixed(2)} GB` : `${totalMB.toFixed(1)} MB`;
    return { totalBytes, totalMB, formatted, totalFrames };
  }, [selectedBitrate, effectiveDuration, selectedFps]);

  if (!isOpen) return null;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const dec = Math.floor((secs % 1) * 10);
    return `${m}:${s.toString().padStart(2, '0')}.${dec}`;
  };

  const handleStart = () => {
    const start = rangeMode === 'full' ? 0 : Math.max(0, startTime);
    const end =
      rangeMode === 'full'
        ? maxDuration
        : Math.min(maxDuration, Math.max(start + 0.5, endTime));
    onStartExport(start, end, selectedFps, selectedBitrate, headlessMode, exportFormat);
  };

  const setClipLength = (seconds: number) => {
    setRangeMode('selected');
    setEndTime(Math.min(maxDuration, startTime + seconds));
  };

  const setStartToCurrent = () => {
    setRangeMode('selected');
    const safeNow = Math.min(maxDuration - 1, Math.max(0, currentPlaybackTime));
    setStartTime(safeNow);
    if (endTime <= safeNow) setEndTime(Math.min(maxDuration, safeNow + 15));
  };

  const setEndToCurrent = () => {
    setRangeMode('selected');
    const safeNow = Math.min(maxDuration, Math.max(0.5, currentPlaybackTime));
    setEndTime(safeNow);
    if (startTime >= safeNow) setStartTime(Math.max(0, safeNow - 15));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 font-mono-tech">
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#F2F1ED] border-2 border-black shadow-[8px_8px_0_#FF3B00] p-6 text-black">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b-[1.5px] border-black">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#FF3B00] text-white border border-black">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display-condensed text-xl font-bold uppercase tracking-wide">
                EXPORT_VIDEO
              </h3>
              <p className="text-[11px] text-[#62615C]">
                {exportFormat === 'mp4'
                  ? 'Faster-than-realtime H.264 MP4 + AAC frame encoder'
                  : 'Real-time MediaRecorder WebM capture'}
              </p>
            </div>
          </div>

          {!isExporting && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Exporting State */}
        {isExporting ? (
          <div className="py-10 space-y-5 text-center">
            <div className="inline-block px-6 py-4 bg-black text-white border-2 border-black shadow-[4px_4px_0_#FF3B00]">
              <span className="font-display-condensed text-4xl font-bold tabular-nums">
                {exportProgress}%
              </span>
            </div>
            <div className="max-w-sm mx-auto h-3 border-[1.5px] border-black bg-white">
              <div
                className="h-full bg-[#FF3B00] transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
            <div>
              <h4 className="text-sm font-bold uppercase">
                {exportFormat === 'mp4'
                  ? 'FAST OFFLINE MP4 RENDERING...'
                  : 'RENDERING BEAT-SYNCED WEBM...'}
              </h4>
              <p className="text-xs text-[#62615C] mt-1 tabular-nums">
                {exportElapsed.toFixed(1)}s / {exportTotalDuration.toFixed(1)}s @ {selectedFps} FPS
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelExport}
              className="px-4 py-2 border-[1.5px] border-black bg-white hover:bg-black hover:text-white text-xs font-bold uppercase"
            >
              CANCEL RENDER
            </button>
          </div>
        ) : completedBlob ? (
          <div className="py-10 space-y-5 text-center">
            <div className="w-12 h-12 bg-[#FF3B00] text-white border-2 border-black flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-display-condensed text-xl font-bold uppercase">
                EXPORT COMPLETED ({completedFormat.toUpperCase()})
              </h4>
              <p className="text-xs text-[#62615C] mt-1">
                {config.aspectRatio} · {(completedBlob.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onDownloadCompleted}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black font-bold text-xs uppercase"
              >
                <Download className="w-4 h-4" />
                DOWNLOAD AGAIN
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-black text-white border-[1.5px] border-black font-bold text-xs uppercase"
              >
                DONE
              </button>
            </div>
          </div>
        ) : (
          <div className="py-4 space-y-5">
            {/* 1. Export Range */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 uppercase">
                  <Scissors className="w-3.5 h-3.5 text-[#FF3B00]" />
                  1. EXPORT RANGE
                </span>
                <span className="text-[#FF3B00] tabular-nums">
                  {effectiveDuration.toFixed(1)}s
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRangeMode('full')}
                  className={`py-2 px-3 border-[1.5px] border-black text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    rangeMode === 'full' ? 'bg-black text-white' : 'bg-[#F7F6F2] text-black'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  FULL ({formatTime(maxDuration)})
                </button>
                <button
                  type="button"
                  onClick={() => setRangeMode('selected')}
                  className={`py-2 px-3 border-[1.5px] border-black text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    rangeMode === 'selected' ? 'bg-[#FF3B00] text-white' : 'bg-[#F7F6F2] text-black'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  CUSTOM CLIP
                </button>
              </div>

              {rangeMode === 'selected' && (
                <div className="p-3.5 bg-[#F7F6F2] border-[1.5px] border-black space-y-3">
                  <div className="relative h-3 bg-white border border-black">
                    <div
                      className="absolute top-0 bottom-0 bg-[#FF3B00]"
                      style={{
                        left: `${(startTime / maxDuration) * 100}%`,
                        width: `${(effectiveDuration / maxDuration) * 100}%`
                      }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-black z-10"
                      style={{
                        left: `${(Math.min(maxDuration, currentPlaybackTime) / maxDuration) * 100}%`
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span>Start</span>
                        <span className="font-bold tabular-nums">{formatTime(startTime)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, endTime - 0.5)}
                        step={0.1}
                        value={startTime}
                        onChange={(e) => setStartTime(parseFloat(e.target.value))}
                        className="brutal-slider"
                      />
                      <button
                        type="button"
                        onClick={setStartToCurrent}
                        className="text-[10px] text-[#FF3B00] font-bold mt-1 cursor-pointer"
                      >
                        SET NOW ({formatTime(currentPlaybackTime)})
                      </button>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span>End</span>
                        <span className="font-bold tabular-nums">{formatTime(endTime)}</span>
                      </div>
                      <input
                        type="range"
                        min={startTime + 0.5}
                        max={maxDuration}
                        step={0.1}
                        value={endTime}
                        onChange={(e) => setEndTime(parseFloat(e.target.value))}
                        className="brutal-slider"
                      />
                      <button
                        type="button"
                        onClick={setEndToCurrent}
                        className="text-[10px] text-[#FF3B00] font-bold mt-1 cursor-pointer"
                      >
                        SET NOW ({formatTime(currentPlaybackTime)})
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/15">
                    {[15, 30, 45, 60].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setClipLength(sec)}
                        className={`px-2 py-1 border border-black text-[10px] font-bold cursor-pointer ${
                          Math.abs(effectiveDuration - sec) < 0.2
                            ? 'bg-black text-white'
                            : 'bg-white text-black hover:bg-black hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setStartTime(0);
                        setEndTime(maxDuration);
                      }}
                      className="px-2 py-1 border border-black bg-white hover:bg-black hover:text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      RESET
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Aspect Ratio */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase block">2. ASPECT RATIO</span>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: '9:16', label: '9:16', sub: 'Reels', icon: <Smartphone className="w-4 h-4" /> },
                    { id: '16:9', label: '16:9', sub: 'YouTube', icon: <Tv className="w-4 h-4" /> },
                    { id: '1:1', label: '1:1', sub: 'Square', icon: <Square className="w-4 h-4" /> },
                    { id: '4:5', label: '4:5', sub: 'Feed', icon: <Smartphone className="w-4 h-4" /> }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateConfig((p) => ({ ...p, aspectRatio: item.id }))}
                    className={`p-2.5 border-[1.5px] border-black flex flex-col items-center gap-1 cursor-pointer ${
                      config.aspectRatio === item.id
                        ? 'bg-[#FF3B00] text-white'
                        : 'bg-[#F7F6F2] text-black hover:bg-white'
                    }`}
                  >
                    {item.icon}
                    <span className="text-xs font-bold">{item.label}</span>
                    <span className="text-[9px] opacity-80">{item.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. FPS & Bitrate */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase block">FRAME RATE</span>
                <div className="grid grid-cols-3 border-[1.5px] border-black bg-[#F7F6F2]">
                  {([60, 30, 24] as const).map((fpsVal) => (
                    <button
                      key={fpsVal}
                      type="button"
                      onClick={() => setSelectedFps(fpsVal)}
                      className={`py-2 text-xs font-bold cursor-pointer ${
                        selectedFps === fpsVal ? 'bg-black text-white' : 'text-black'
                      }`}
                    >
                      {fpsVal} FPS
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase block">BITRATE</span>
                <select
                  value={selectedBitrate}
                  onChange={(e) => setSelectedBitrate(parseInt(e.target.value, 10))}
                  className="w-full bg-[#F7F6F2] border-[1.5px] border-black px-3 py-2 text-xs font-bold"
                >
                  <option value={16000000}>16 Mbps (Master)</option>
                  <option value={12000000}>12 Mbps (Studio HD)</option>
                  <option value={8000000}>8 Mbps (Social)</option>
                  <option value={4000000}>4 Mbps (Compact)</option>
                </select>
              </div>
            </div>

            {/* 4. Container & Render Speed Mode */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase block">3. CONTAINER & ENGINE</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!mp4Supported}
                  onClick={() => setExportFormat('mp4')}
                  className={`p-2.5 border-[1.5px] border-black text-left cursor-pointer disabled:opacity-45 ${
                    exportFormat === 'mp4'
                      ? 'bg-[#FF3B00] text-white'
                      : 'bg-[#F7F6F2] text-black hover:bg-white'
                  }`}
                >
                  <div className="text-xs font-bold">MP4 (FAST OFFLINE)</div>
                  <div className="text-[9px] opacity-85">
                    {mp4Supported ? 'H.264 + AAC · Faster than 1x' : 'WebCodecs unsupported'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('webm')}
                  className={`p-2.5 border-[1.5px] border-black text-left cursor-pointer ${
                    exportFormat === 'webm'
                      ? 'bg-black text-white'
                      : 'bg-[#F7F6F2] text-black hover:bg-white'
                  }`}
                >
                  <div className="text-xs font-bold">WEBM (STREAM)</div>
                  <div className="text-[9px] opacity-85">VP9/VP8 · 1x Real-Time Capture</div>
                </button>
              </div>
            </div>

            {/* File Estimate & Headless Toggle */}
            <div className="p-3.5 bg-[#F7F6F2] border-[1.5px] border-black flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <HardDrive className="w-4 h-4 text-[#FF3B00]" />
                <div>
                  <span className="text-[10px] text-[#62615C] block uppercase">EST. SIZE</span>
                  <span className="text-sm font-bold tabular-nums">~{estimatedSize.formatted}</span>
                </div>
              </div>

              {exportFormat === 'webm' ? (
                <button
                  type="button"
                  onClick={() => setHeadlessMode((v) => !v)}
                  className={`px-3 py-1.5 border-[1.5px] border-black text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    headlessMode ? 'bg-black text-white' : 'bg-white text-black'
                  }`}
                >
                  <Zap className="w-3 h-3 text-[#FF3B00]" />
                  <span>{headlessMode ? 'HEADLESS: ON' : 'LIVE VIEW'}</span>
                </button>
              ) : (
                <span className="px-2.5 py-1 border border-black bg-black text-white text-[10px] font-bold uppercase">
                  DETERMINISTIC OFFLINE
                </span>
              )}
            </div>

            {/* Cover snapshot shortcut */}
            <div className="flex items-center justify-between p-2.5 border border-black bg-[#F7F6F2] text-xs">
              <span className="flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#FF3B00]" />
                <span>Need cover frame?</span>
              </span>
              <button
                type="button"
                onClick={onCaptureSnapshot}
                className="font-bold text-[#FF3B00] hover:underline cursor-pointer"
              >
                SAVE SNAPSHOT (PNG)
              </button>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 border-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white text-xs font-bold uppercase cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="px-5 py-2.5 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black text-xs font-bold uppercase cursor-pointer"
              >
                {exportFormat === 'mp4' ? 'RENDER FAST MP4' : headlessMode ? 'HEADLESS WEBM' : 'START WEBM'} ({effectiveDuration.toFixed(1)}s)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
