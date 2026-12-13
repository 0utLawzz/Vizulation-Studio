import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  Move,
  Upload,
  Zap,
  SlidersHorizontal
} from 'lucide-react';
import {
  VisualizerConfig,
  AspectRatio,
  BeatDetectionState,
  FramingMode,
  TransitionEffect
} from '../types/visualizer';
import { VisualizerRenderer } from '../services/visualizerRenderer';
import {
  TRANSITION_OPTIONS,
  generateSyntheticTestFrame
} from '../services/bpmTransitionMatcher';

export interface LiveAnalysisData {
  freqData: Uint8Array;
  timeData: Uint8Array;
  beatState: BeatDetectionState;
  playbackTime: number;
}

interface CanvasStageProps {
  config: VisualizerConfig;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackTime: number;
  duration: number;
  onSeek: (time: number) => void;
  beatState: BeatDetectionState;
  renderer: VisualizerRenderer;
  freqData: Uint8Array;
  timeData: Uint8Array;
  liveAnalysisRef?: React.MutableRefObject<LiveAnalysisData>;
  isPausedForExport?: boolean;
  bgMedia: HTMLImageElement | HTMLVideoElement | null;
  logoImage: HTMLImageElement | null;
  onFileDrop: (file: File) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onTriggerTransition?: () => void;
  onCaptureSnapshot?: () => void;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  config,
  onUpdateConfig,
  isPlaying,
  onTogglePlay,
  playbackTime,
  duration,
  onSeek,
  beatState,
  renderer,
  freqData,
  timeData,
  liveAnalysisRef,
  isPausedForExport = false,
  bgMedia,
  logoImage,
  onFileDrop,
  canvasRef,
  onTriggerTransition,
  onCaptureSnapshot
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLayoutMode, setIsLayoutMode] = useState(false);
  const [draggedElement, setDraggedElement] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showStageTools, setShowStageTools] = useState(false);

  // Refs for stable single-RAF loop (prevents 60Hz useEffect teardown)
  const configRef = useRef(config);
  configRef.current = config;
  const bgMediaRef = useRef(bgMedia);
  bgMediaRef.current = bgMedia;
  const logoImageRef = useRef(logoImage);
  logoImageRef.current = logoImage;
  const draggedElementRef = useRef(draggedElement);
  draggedElementRef.current = draggedElement;
  const freqDataRef = useRef(freqData);
  freqDataRef.current = freqData;
  const timeDataRef = useRef(timeData);
  timeDataRef.current = timeData;
  const beatStateRef = useRef(beatState);
  beatStateRef.current = beatState;
  const playbackTimeRef = useRef(playbackTime);
  playbackTimeRef.current = playbackTime;

  void duration;
  void onSeek;
  void onTriggerTransition;

  // Aspect ratio pixel dimensions scaled by preview resolution
  const getCanvasDimensions = (
    aspect: AspectRatio,
    res: '1080p' | '720p' | '480p' = '480p'
  ) => {
    let scale = 0.4444; // 480p default
    if (res === '1080p') scale = 1.0;
    else if (res === '720p') scale = 0.6667;

    switch (aspect) {
      case '9:16':
        return {
          w: Math.round(1080 * scale),
          h: Math.round(1920 * scale),
          cssAspect: '9/16'
        };
      case '1:1':
        return {
          w: Math.round(1080 * scale),
          h: Math.round(1080 * scale),
          cssAspect: '1/1'
        };
      case '4:5':
        return {
          w: Math.round(1080 * scale),
          h: Math.round(1350 * scale),
          cssAspect: '4/5'
        };
      case '16:9':
      default:
        return {
          w: Math.round(1920 * scale),
          h: Math.round(1080 * scale),
          cssAspect: '16/9'
        };
    }
  };

  const currentRes = config.preview?.resolution || '480p';
  const { w: canvasW, h: canvasH, cssAspect } = getCanvasDimensions(
    config.aspectRatio,
    currentRes
  );

  // Switch aspect ratio with intelligent framing
  const handleSelectAspect = (newAspect: AspectRatio) => {
    if (canvasRef.current && config.transitions?.enabled) {
      renderer.triggerTransition(
        canvasRef.current,
        config.transitions.effect,
        config.transitions.duration
      );
    }

    onUpdateConfig((prev) => {
      let newVizPos = prev.layout.visualizerPos;
      const newScale = prev.layout.scale;
      let newTitlePos = prev.layout.titlePos;

      if (newAspect === '9:16') {
        newVizPos = { x: 50, y: 46 };
        newTitlePos = { x: 50, y: 84 };
      } else if (newAspect === '1:1') {
        newVizPos = { x: 50, y: 50 };
        newTitlePos = { x: 50, y: 86 };
      } else if (newAspect === '16:9') {
        newVizPos = { x: 50, y: 50 };
        newTitlePos = { x: 12, y: 88 };
      }

      return {
        ...prev,
        aspectRatio: newAspect,
        layout: {
          ...prev.layout,
          visualizerPos: newVizPos,
          titlePos: newTitlePos,
          scale: newScale
        }
      };
    });
  };

  const isStandby =
    !isPlaying &&
    !config.preview?.zeroLoadTestMode &&
    !isPausedForExport &&
    playbackTime <= 0.05;

  // Single stable animation frame loop
  useEffect(() => {
    if (isPausedForExport) return;

    let animId: number;
    let lastRenderTime = performance.now();

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const loop = (now: number) => {
      const cfg = configRef.current;
      const fpsCap = cfg.preview?.fpsCap || 30;
      const frameInterval = fpsCap === 30 ? 1000 / 30 : 1000 / 60;
      const elapsed = now - lastRenderTime;

      if (elapsed >= frameInterval - 3) {
        lastRenderTime = now;

        if (cfg.preview?.zeroLoadTestMode) {
          const synthTime = now / 1000;
          const synth = generateSyntheticTestFrame(synthTime, cfg.audio.bpm || 128);
          renderer.render(
            ctx,
            canvasW,
            canvasH,
            cfg,
            synth.freqData,
            synth.timeData,
            synth.beatState,
            null,
            logoImageRef.current,
            synthTime,
            draggedElementRef.current
          );
        } else {
          const live = liveAnalysisRef?.current;
          renderer.render(
            ctx,
            canvasW,
            canvasH,
            cfg,
            live ? live.freqData : freqDataRef.current,
            live ? live.timeData : timeDataRef.current,
            live ? live.beatState : beatStateRef.current,
            bgMediaRef.current,
            logoImageRef.current,
            live ? live.playbackTime : playbackTimeRef.current,
            draggedElementRef.current
          );
        }
      }
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [canvasRef, canvasW, canvasH, renderer, isPausedForExport, liveAnalysisRef]);

  // Handle Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileDrop(e.dataTransfer.files[0]);
    }
  };

  // On-canvas interactive layout dragging
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isLayoutMode) {
      if (isStandby) {
        onTogglePlay();
      }
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickXPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const clickYPercent = ((e.clientY - rect.top) / rect.height) * 100;

    for (const item of config.customOverlays) {
      if (!item.enabled) continue;
      const d = Math.hypot(clickXPercent - item.x, clickYPercent - item.y);
      if (d < 14) {
        setDraggedElement(item.id);
        return;
      }
    }

    const dTitle = Math.hypot(
      clickXPercent - config.layout.titlePos.x,
      clickYPercent - config.layout.titlePos.y
    );
    if (dTitle < 12) {
      setDraggedElement('title');
      return;
    }

    const dViz = Math.hypot(
      clickXPercent - config.layout.visualizerPos.x,
      clickYPercent - config.layout.visualizerPos.y
    );
    if (dViz < 24) {
      setDraggedElement('visualizer');
      return;
    }
  };

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isLayoutMode || !draggedElement) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const xPercent = Math.max(
        5,
        Math.min(95, ((e.clientX - rect.left) / rect.width) * 100)
      );
      const yPercent = Math.max(
        5,
        Math.min(95, ((e.clientY - rect.top) / rect.height) * 100)
      );

      onUpdateConfig((prev) => {
        if (draggedElement === 'visualizer') {
          return {
            ...prev,
            layout: {
              ...prev.layout,
              visualizerPos: {
                x: Math.round(xPercent),
                y: Math.round(yPercent)
              }
            }
          };
        } else if (draggedElement === 'title') {
          return {
            ...prev,
            layout: {
              ...prev.layout,
              titlePos: { x: Math.round(xPercent), y: Math.round(yPercent) }
            }
          };
        } else {
          return {
            ...prev,
            customOverlays: prev.customOverlays.map((o) =>
              o.id === draggedElement
                ? { ...o, x: Math.round(xPercent), y: Math.round(yPercent) }
                : o
            )
          };
        }
      });
    },
    [isLayoutMode, draggedElement, canvasRef, onUpdateConfig]
  );

  const handleCanvasMouseUp = () => {
    setDraggedElement(null);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 flex flex-col bg-hatch-stripes overflow-hidden select-none w-full h-full min-h-0"
    >
      {/* Top Stage Readout Strip */}
      <div className="w-full px-4 sm:px-8 pt-2.5 sm:pt-3.5 pb-1 flex items-center justify-between gap-2 z-20 shrink-0">
        {/* Minimal Stage Tools Toggle (collapsed by default to preserve clean screenshot look) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowStageTools((s) => !s)}
            className={`font-mono-tech text-[10px] px-2 py-0.5 border transition-colors uppercase cursor-pointer flex items-center gap-1 ${
              showStageTools
                ? 'bg-black text-white border-black'
                : 'bg-[#F7F6F2]/80 text-[#62615C] border-black/25 hover:border-black hover:text-black'
            }`}
            title="Show/Hide Aspect Ratio, Test View & Canvas Layout Tools"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>STAGE_TOOLS</span>
          </button>

          {showStageTools && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Aspect ratios */}
              <div className="flex items-center border border-black bg-[#F7F6F2]">
                {(['16:9', '9:16', '1:1', '4:5'] as AspectRatio[]).map((aspect) => (
                  <button
                    key={aspect}
                    type="button"
                    onClick={() => handleSelectAspect(aspect)}
                    className={`px-1.5 py-0.5 font-mono-tech text-[10px] font-bold transition-colors ${
                      config.aspectRatio === aspect
                        ? 'bg-[#FF3B00] text-white'
                        : 'text-black hover:bg-black/10'
                    }`}
                  >
                    {aspect}
                  </button>
                ))}
              </div>

              {/* Framing */}
              <select
                value={config.framingMode || 'fit_blur'}
                onChange={(e) =>
                  onUpdateConfig((p) => ({
                    ...p,
                    framingMode: e.target.value as FramingMode
                  }))
                }
                className="bg-[#F7F6F2] border border-black font-mono-tech text-[10px] text-black px-1.5 py-0.5"
              >
                <option value="fit_blur">FIT_BLUR</option>
                <option value="fill_crop">FILL_CROP</option>
                <option value="contain_letterbox">CONTAIN</option>
              </select>

              {/* Zero-load Test View */}
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig((p) => ({
                    ...p,
                    preview: {
                      ...p.preview,
                      zeroLoadTestMode: !p.preview?.zeroLoadTestMode
                    }
                  }))
                }
                className={`font-mono-tech text-[10px] font-bold px-2 py-0.5 border border-black transition-colors flex items-center gap-1 ${
                  config.preview?.zeroLoadTestMode
                    ? 'bg-[#FF3B00] text-white'
                    : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
                }`}
              >
                <Zap className="w-2.5 h-2.5" />
                <span>{config.preview?.zeroLoadTestMode ? 'TEST_0_LOAD: ON' : 'TEST_0_LOAD'}</span>
              </button>

              {/* Layout Drag */}
              <button
                type="button"
                onClick={() => setIsLayoutMode(!isLayoutMode)}
                className={`font-mono-tech text-[10px] font-bold px-2 py-0.5 border border-black transition-colors flex items-center gap-1 ${
                  isLayoutMode
                    ? 'bg-black text-white'
                    : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
                }`}
              >
                <Move className="w-2.5 h-2.5" />
                <span>{isLayoutMode ? 'DRAG: ON' : 'DRAG'}</span>
              </button>

              {/* PNG Cover Snapshot */}
              {onCaptureSnapshot && (
                <button
                  type="button"
                  onClick={onCaptureSnapshot}
                  className="font-mono-tech text-[10px] font-bold px-2 py-0.5 border border-black bg-[#F7F6F2] text-black hover:bg-black hover:text-white transition-colors"
                >
                  SNAP_PNG
                </button>
              )}

              {/* Transition quick select */}
              <select
                value={config.transitions?.effect || 'zoom_punch'}
                onChange={(e) =>
                  onUpdateConfig((p) => ({
                    ...p,
                    transitions: {
                      ...p.transitions,
                      effect: e.target.value as TransitionEffect
                    }
                  }))
                }
                className="hidden md:block bg-[#F7F6F2] border border-black font-mono-tech text-[10px] text-black px-1.5 py-0.5"
              >
                {TRANSITION_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-1 border border-black bg-[#F7F6F2] text-black hover:bg-black hover:text-white transition-colors"
                title="Toggle Fullscreen"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3 h-3" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Top-Right Status Label matching Screenshot */}
        <div className="font-mono-tech text-[10px] tracking-[0.12em] uppercase shrink-0">
          {isPausedForExport ? (
            <span className="text-[#FF3B00] font-bold">[ RECORDING_ACTIVE ]</span>
          ) : config.preview?.zeroLoadTestMode ? (
            <span className="text-[#FF3B00] font-bold">[ TEST_SIGNAL_ON ]</span>
          ) : (
            <span className="text-black font-medium">[ RECORDING_OFF ]</span>
          )}
        </div>
      </div>

      {/* Centered Visualizer Monitor */}
      <div className="flex-1 flex items-center justify-center px-4 pb-4 pt-1 sm:px-8 sm:pb-7 min-h-0 overflow-hidden">
        <div
          className={`relative bg-black border-[2px] border-black transition-all duration-200 overflow-hidden shadow-[12px_12px_0_rgba(0,0,0,0.09)] ${
            isDragOver ? 'ring-4 ring-[#FF3B00]' : ''
          }`}
          style={{
            aspectRatio: cssAspect,
            width: '100%',
            maxWidth: config.aspectRatio === '16:9' ? '920px' : '420px',
            maxHeight: '100%'
          }}
        >
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            className={`w-full h-full block object-contain ${
              isLayoutMode
                ? 'cursor-grab active:cursor-grabbing'
                : isStandby
                ? 'cursor-pointer'
                : 'cursor-default'
            }`}
          />

          {/* Standby Overlay matching screenshot ("STBY // NO_SIGNAL") */}
          {isStandby && (
            <div
              onClick={onTogglePlay}
              className="absolute inset-0 bg-black flex items-center justify-center cursor-pointer z-10 group"
              title="Click or press Play to start audio visualizer"
            >
              <span className="font-mono-tech text-[11px] sm:text-xs tracking-[0.18em] text-[#8E8E88] group-hover:text-[#FF3B00] transition-colors uppercase">
                STBY // NO_SIGNAL
              </span>
            </div>
          )}

          {/* Paused during headless export overlay */}
          {isPausedForExport && (
            <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center gap-2 text-white z-30">
              <Zap className="w-7 h-7 text-[#FF3B00] animate-pulse" />
              <p className="font-mono-tech text-xs font-bold tracking-wider text-[#FF3B00]">
                HEADLESS EXPORT ACTIVE — RENDERING OFFSCREEN
              </p>
            </div>
          )}

          {/* Drag Overlay */}
          {isDragOver && (
            <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center gap-3 text-white z-30">
              <Upload className="w-10 h-10 text-[#FF3B00] animate-bounce" />
              <p className="font-mono-tech text-xs font-bold tracking-wider uppercase">
                DROP AUDIO / MEDIA TO LOAD
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
