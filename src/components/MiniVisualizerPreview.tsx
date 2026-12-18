import React, { useRef, useEffect, useState, useMemo } from 'react';
import { AudioClipSegment, VisualizerConfig, BeatDetectionState } from '../types/visualizer';
import { VisualizerRenderer } from '../services/visualizerRenderer';
import { AudioEngine } from '../services/audioEngine';
import { TEMPLATE_CONFIGS } from '../constants/presets';
import { formatLongTime } from '../constants/exportFormats';
import { generateSyntheticTestFrame } from '../services/bpmTransitionMatcher';

interface MiniVisualizerPreviewProps {
  clip: AudioClipSegment | null;
  baseConfig: VisualizerConfig;
  audioEngine: AudioEngine;
  playbackTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  bgMedia: HTMLImageElement | HTMLVideoElement | null;
  logoImage: HTMLImageElement | null;
  pauseRendering?: boolean;
}

export const MiniVisualizerPreview: React.FC<MiniVisualizerPreviewProps> = ({
  clip,
  baseConfig,
  audioEngine,
  playbackTime,
  isPlaying,
  onTogglePlay,
  bgMedia,
  logoImage,
  pauseRendering = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderer = useMemo(() => new VisualizerRenderer(), []);
  const [isExpanded, setIsExpanded] = useState(false);
  const [zeroLoadTest, setZeroLoadTest] = useState(false);
  const [beatState, setBeatState] = useState<BeatDetectionState>({
    isBeat: false,
    beatIntensity: 0,
    bassEnergy: 0,
    midEnergy: 0,
    highEnergy: 0,
    pulseDecay: 0,
    bpmEstimate: 128,
    isManualHit: false
  });

  // Effective visualizer config adapted to the previewed clip's template and aspect ratio
  const previewConfig = useMemo<VisualizerConfig>(() => {
    const basePreview = {
      ...baseConfig.preview,
      zeroLoadTestMode: zeroLoadTest || baseConfig.preview?.zeroLoadTestMode,
      disableBlur: true,
      glowMode: baseConfig.preview?.glowMode || 'fast_halo'
    };
    if (!clip) {
      return { ...baseConfig, preview: basePreview };
    }
    const tplConfig = TEMPLATE_CONFIGS[clip.template];
    return {
      ...baseConfig,
      preview: basePreview,
      template: clip.template,
      aspectRatio: clip.aspectRatio,
      fps: (clip.fps === 24 ? 30 : clip.fps) as 30 | 60,
      bars: tplConfig?.bars ? { ...baseConfig.bars, ...(tplConfig.bars as any) } : baseConfig.bars,
      centerBadge: tplConfig?.centerBadge
        ? { ...baseConfig.centerBadge, ...(tplConfig.centerBadge as any) }
        : baseConfig.centerBadge,
      background: tplConfig?.background
        ? { ...baseConfig.background, ...(tplConfig.background as any) }
        : baseConfig.background,
      overlays: tplConfig?.overlays
        ? { ...baseConfig.overlays, ...(tplConfig.overlays as any) }
        : baseConfig.overlays,
      beatDetection: tplConfig?.beatDetection
        ? { ...baseConfig.beatDetection, ...(tplConfig.beatDetection as any) }
        : baseConfig.beatDetection
    };
  }, [clip, baseConfig, zeroLoadTest]);

  // Dimension aspect ratio calculation (480p-tier for buttery zero-lag mini preview)
  const canvasDimensions = useMemo(() => {
    const ratio = previewConfig.aspectRatio;
    switch (ratio) {
      case '9:16':
        return { width: 360, height: 640, displayRatio: 'aspect-[9/16]' };
      case '1:1':
        return { width: 480, height: 480, displayRatio: 'aspect-square' };
      case '4:5':
        return { width: 432, height: 540, displayRatio: 'aspect-[4/5]' };
      case '16:9':
      default:
        return { width: 640, height: 360, displayRatio: 'aspect-video' };
    }
  }, [previewConfig.aspectRatio]);

  // Refs so RAF never tears down on playbackTime updates
  const previewConfigRef = useRef(previewConfig);
  previewConfigRef.current = previewConfig;
  const playbackTimeRef = useRef(playbackTime);
  playbackTimeRef.current = playbackTime;
  const bgMediaRef = useRef(bgMedia);
  bgMediaRef.current = bgMedia;
  const logoImageRef = useRef(logoImage);
  logoImageRef.current = logoImage;

  // Render loop for mini visualizer (30 FPS eco + paused during headless batch export)
  useEffect(() => {
    if (pauseRendering) return;

    let animId: number;
    let lastRender = performance.now();
    let lastUiUpdate = 0;

    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas && now - lastRender >= 30) {
        lastRender = now;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          const cfg = previewConfigRef.current;
          const time = cfg.preview?.zeroLoadTestMode ? now / 1000 : playbackTimeRef.current;
          const analysis = cfg.preview?.zeroLoadTestMode
            ? generateSyntheticTestFrame(time, cfg.audio.bpm || 128)
            : audioEngine.analyze(
                cfg.beatDetection.sensitivity,
                cfg.beatDetection.bassBoost,
                cfg.beatDetection.smoothing,
                time,
                cfg.beatDetection.manualBeats || [],
                cfg.beatDetection.syncMode || 'hybrid',
                cfg.beatDetection.nudgeMs || 0,
                cfg.beatDetection.subBassThreshold || 0.15,
                cfg.beatDetection.decaySpeed || 0.88
              );

          if (now - lastUiUpdate > 100) {
            lastUiUpdate = now;
            setBeatState(analysis.beatState);
          }

          renderer.render(
            ctx,
            canvas.width,
            canvas.height,
            cfg,
            analysis.freqData,
            analysis.timeData,
            analysis.beatState,
            cfg.preview?.zeroLoadTestMode ? null : bgMediaRef.current,
            logoImageRef.current,
            time
          );
        }
      }

      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, [renderer, audioEngine, pauseRendering, isExpanded]);

  return (
    <div className="bg-[#F7F6F2] border-[1.5px] border-black p-4 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 uppercase tracking-wider">
              MINI_PREVIEW
            </span>
            <h3 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide truncate">
              LIVE TEMPLATE REACTION
            </h3>
          </div>
          <p className="font-mono-tech text-[11px] text-[#62615C] mt-0.5 truncate">
            {clip ? clip.name : 'Current Playhead Audio'} · {previewConfig.template} ({previewConfig.aspectRatio})
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Live Beat Pulse Square */}
          <div
            className={`w-2.5 h-2.5 border border-black transition-transform duration-75 ${
              beatState.isBeat ? 'bg-[#FF3B00] scale-125' : 'bg-[#E9E8E3] scale-100'
            }`}
            title="Real-time Beat Kick Pulse"
          />

          <button
            type="button"
            onClick={() => setZeroLoadTest((v) => !v)}
            className={`font-mono-tech text-[10px] px-2 py-1 border-[1.5px] border-black font-bold transition-colors cursor-pointer uppercase ${
              zeroLoadTest
                ? 'bg-[#FF3B00] text-white'
                : 'bg-[#E9E8E3] text-black hover:bg-black hover:text-white'
            }`}
            title="Test template animation instantaneously with zero audio/video loaded"
          >
            0-LOAD TEST
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="font-mono-tech text-[10px] bg-[#E9E8E3] hover:bg-black hover:text-white text-black px-2 py-1 border-[1.5px] border-black font-bold transition-colors cursor-pointer uppercase"
            title={isExpanded ? 'Shrink preview' : 'Expand preview'}
          >
            {isExpanded ? 'COMPACT' : 'EXPAND'}
          </button>
        </div>
      </div>

      {/* Canvas Viewport Frame (Hatched Brutalist Well + Stark Black Monitor) */}
      <div className="mt-3 flex-1 flex items-center justify-center bg-hatch-stripes border-[1.5px] border-black p-3 relative overflow-hidden group select-none min-h-[220px]">
        {pauseRendering ? (
          <div className="text-center font-mono-tech text-xs bg-[#F7F6F2] border-[1.5px] border-black p-4 shadow-[4px_4px_0_#FF3B00]">
            <span className="block font-bold text-[#FF3B00] mb-1 uppercase">
              HEADLESS EXPORT ACTIVE
            </span>
            <span className="text-[10px] text-[#62615C]">
              Preview paused to dedicate 100% encoder throughput
            </span>
          </div>
        ) : !isExpanded ? (
          <div
            className={`relative max-h-full max-w-full ${canvasDimensions.displayRatio} flex items-center justify-center bg-black border-2 border-black shadow-[4px_4px_0_#000]`}
          >
            <canvas
              ref={canvasRef}
              width={canvasDimensions.width}
              height={canvasDimensions.height}
              className="w-full h-full object-contain block"
            />

            <div
              onClick={onTogglePlay}
              className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
            >
              <div className="w-12 h-12 bg-[#FF3B00] border-2 border-black text-white font-bold flex items-center justify-center shadow-[3px_3px_0_#000]">
                {isPlaying ? (
                  <span className="text-xs font-black">❚❚</span>
                ) : (
                  <span className="text-base font-black ml-0.5">▶</span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <span className="font-mono-tech text-[10px] bg-black text-white px-2.5 py-1 font-bold uppercase">
            EXPANDED MODAL ACTIVE
          </span>
        )}

        {/* Live HUD Badges */}
        <div className="absolute bottom-2 left-2 pointer-events-none flex items-center gap-1.5 font-mono-tech text-[9px] bg-[#F7F6F2] px-2 py-0.5 border border-black text-black font-bold">
          <span className="text-[#FF3B00]">{previewConfig.aspectRatio}</span>
          <span>·</span>
          <span>{previewConfig.template}</span>
          <span>·</span>
          <span>{zeroLoadTest ? '0-LOAD' : `${clip?.fps || 30} FPS`}</span>
        </div>

        <div className="absolute bottom-2 right-2 pointer-events-none font-mono-tech text-[9px] bg-black px-2 py-0.5 border border-black text-white font-bold tabular-nums">
          {formatLongTime(playbackTime, true)}
        </div>
      </div>

      {/* Info Tagline */}
      <div className="mt-2.5 flex items-center justify-between font-mono-tech text-[10px] text-[#62615C]">
        <span>{zeroLoadTest ? 'Synthetic beat-locked 0-load active' : 'Low-load 480p anti-lag stage'}</span>
        <span className={`font-bold ${beatState.isBeat ? 'text-[#FF3B00]' : 'text-black'}`}>
          {beatState.isBeat ? '[ BEAT_PULSE ]' : '[ STANDBY ]'}
        </span>
      </div>

      {/* Expanded Modal View if toggled */}
      {isExpanded && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-[#F2F1ED] border-2 border-black shadow-[6px_6px_0_#FF3B00] max-w-4xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono-tech text-[10px] bg-[#FF3B00] text-white font-bold px-2 py-0.5 uppercase">
                  FULL_PREVIEW
                </span>
                <h3 className="font-display-condensed text-lg font-bold text-black uppercase truncate">
                  {clip ? clip.name : 'Visualizer Clip Reaction'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="font-mono-tech text-xs font-bold px-2.5 py-1 border-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
              >
                ✕ CLOSE
              </button>
            </div>

            <div className="bg-black border-2 border-black aspect-video flex items-center justify-center overflow-hidden">
              <canvas
                ref={canvasRef}
                width={canvasDimensions.width}
                height={canvasDimensions.height}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-xs text-[#62615C]">
              <span>
                Template: <strong className="text-black">{previewConfig.template}</strong>
              </span>
              <span>
                Ratio: <strong className="text-[#FF3B00]">{previewConfig.aspectRatio}</strong>
              </span>
              <span>
                Bitrate:{' '}
                <strong className="text-black">
                  {((clip?.bitrateBps || 8000000) / 1000000).toFixed(0)} Mbps
                </strong>
              </span>
              <button
                type="button"
                onClick={onTogglePlay}
                className="px-4 py-1.5 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black font-bold uppercase cursor-pointer"
              >
                {isPlaying ? 'PAUSE' : 'PLAY'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
