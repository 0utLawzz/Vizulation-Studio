import React, { useState, useEffect } from 'react';
import {
  VisualizerConfig,
  BeatDetectionState,
  BeatPoint,
  BeatSyncMode,
  BeatSensitivityPreset
} from '../types/visualizer';
import { Plus, Trash2, Wand2 } from 'lucide-react';

interface BeatSyncPanelProps {
  config: VisualizerConfig;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  beatState: BeatDetectionState;
  playbackTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

export const BeatSyncPanel: React.FC<BeatSyncPanelProps> = ({
  config,
  onUpdateConfig,
  beatState,
  playbackTime,
  duration,
  onSeek
}) => {
  const [tapTimes, setTapTimes] = useState<number[]>([]);

  const handleTapTempo = () => {
    const now = performance.now();
    const newTaps = [...tapTimes, now].filter((t) => now - t < 3000);
    setTapTimes(newTaps);

    if (newTaps.length >= 3) {
      const intervals: number[] = [];
      for (let i = 1; i < newTaps.length; i++) {
        intervals.push(newTaps[i] - newTaps[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(60000 / avgInterval);
      if (bpm >= 50 && bpm <= 220) {
        onUpdateConfig((prev) => ({
          ...prev,
          audio: { ...prev.audio, bpm }
        }));
      }
    }
  };

  const handleAddBeatAtPlayhead = () => {
    const time = parseFloat(playbackTime.toFixed(2));
    const newPoint: BeatPoint = {
      id: `beat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      time,
      intensity: 1.0,
      type: 'manual'
    };

    onUpdateConfig((prev) => {
      const existing = prev.beatDetection.manualBeats || [];
      if (existing.some((b) => Math.abs(b.time - time) < 0.05)) return prev;
      const updated = [...existing, newPoint].sort((a, b) => a.time - b.time);
      return {
        ...prev,
        beatDetection: {
          ...prev.beatDetection,
          manualBeats: updated
        }
      };
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'b' || e.key === 'B') {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          handleAddBeatAtPlayhead();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleDeleteBeat = (id: string) => {
    onUpdateConfig((prev) => ({
      ...prev,
      beatDetection: {
        ...prev.beatDetection,
        manualBeats: (prev.beatDetection.manualBeats || []).filter((b) => b.id !== id)
      }
    }));
  };

  const handleGenerateGrid = () => {
    const bpm = config.audio.bpm || 130;
    const interval = 60 / bpm;
    const totalBeats = Math.floor(duration / interval);
    const newBeats: BeatPoint[] = [];

    for (let i = 0; i <= totalBeats; i++) {
      const t = parseFloat((i * interval).toFixed(2));
      if (t <= duration) {
        newBeats.push({
          id: `grid_${i}`,
          time: t,
          intensity: i % 4 === 0 ? 1.0 : 0.75,
          type: 'manual'
        });
      }
    }

    onUpdateConfig((prev) => ({
      ...prev,
      beatDetection: {
        ...prev.beatDetection,
        manualBeats: newBeats
      }
    }));
  };

  const handleClearBeats = () => {
    onUpdateConfig((prev) => ({
      ...prev,
      beatDetection: {
        ...prev.beatDetection,
        manualBeats: []
      }
    }));
  };

  const handleNudge = (deltaMs: number) => {
    onUpdateConfig((prev) => ({
      ...prev,
      beatDetection: {
        ...prev.beatDetection,
        nudgeMs: Math.max(-300, Math.min(300, (prev.beatDetection.nudgeMs || 0) + deltaMs))
      }
    }));
  };

  const handleSetSensitivityPreset = (preset: BeatSensitivityPreset) => {
    let sensitivity = 1.35;
    let subBassThreshold = 0.15;
    let decaySpeed = 0.88;

    switch (preset) {
      case 'low':
        sensitivity = 1.65;
        subBassThreshold = 0.28;
        decaySpeed = 0.84;
        break;
      case 'medium':
        sensitivity = 1.35;
        subBassThreshold = 0.15;
        decaySpeed = 0.88;
        break;
      case 'high':
        sensitivity = 1.15;
        subBassThreshold = 0.1;
        decaySpeed = 0.92;
        break;
      case 'hyper':
        sensitivity = 1.02;
        subBassThreshold = 0.05;
        decaySpeed = 0.94;
        break;
      case 'custom':
        break;
    }

    onUpdateConfig((prev) => ({
      ...prev,
      beatDetection: {
        ...prev.beatDetection,
        sensitivityPreset: preset,
        sensitivity,
        subBassThreshold,
        decaySpeed
      }
    }));
  };

  const manualBeats = config.beatDetection.manualBeats || [];

  return (
    <div className="space-y-6 font-mono-tech text-black">
      {/* Live Telemetry */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase">
            BEAT & SYNC
          </div>
          <span
            className={`px-2 py-0.5 border border-black text-[10px] font-bold uppercase ${
              beatState.isBeat ? 'bg-[#FF3B00] text-white' : 'bg-[#F7F6F2] text-[#62615C]'
            }`}
          >
            {beatState.isBeat ? 'BEAT HIT' : 'STANDBY'}
          </span>
        </div>

        <div className="space-y-2.5 p-3 bg-[#F7F6F2] border-[1.5px] border-black">
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span>SUB-BASS</span>
              <span className="tabular-nums font-bold">{(beatState.bassEnergy * 100).toFixed(0)}%</span>
            </div>
            <div className="h-2 bg-white border border-black">
              <div
                className="h-full bg-[#FF3B00]"
                style={{ width: `${Math.min(100, beatState.bassEnergy * 100)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span>PULSE ENVELOPE</span>
              <span className="tabular-nums font-bold">{(beatState.pulseDecay * 100).toFixed(0)}%</span>
            </div>
            <div className="h-2 bg-white border border-black">
              <div
                className="h-full bg-black"
                style={{ width: `${Math.min(100, beatState.pulseDecay * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sync Mode & Sensitivity */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
          TRIGGER_MODE
        </span>
        <div className="grid grid-cols-3 gap-1">
          {(['hybrid', 'auto_only', 'manual_only'] as BeatSyncMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  beatDetection: { ...prev.beatDetection, syncMode: mode }
                }))
              }
              className={`py-1.5 border border-black text-[10px] font-bold uppercase cursor-pointer ${
                config.beatDetection.syncMode === mode
                  ? 'bg-[#FF3B00] text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-white'
              }`}
            >
              {mode.replace('_', ' ')}
            </button>
          ))}
        </div>

        <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block pt-1">
          SENSITIVITY
        </span>
        <div className="grid grid-cols-5 gap-1">
          {(['low', 'medium', 'high', 'hyper', 'custom'] as BeatSensitivityPreset[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => handleSetSensitivityPreset(lvl)}
              className={`py-1.5 border border-black text-[9px] font-bold uppercase cursor-pointer ${
                config.beatDetection.sensitivityPreset === lvl
                  ? 'bg-black text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Nudge & Fluidity */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <div className="flex justify-between text-[11px]">
          <span>NUDGE TIMING</span>
          <span className="font-bold tabular-nums">
            {(config.beatDetection.nudgeMs || 0) > 0
              ? `+${config.beatDetection.nudgeMs}`
              : config.beatDetection.nudgeMs || 0}{' '}
            ms
          </span>
        </div>
        <input
          type="range"
          min={-250}
          max={250}
          step={5}
          value={config.beatDetection.nudgeMs || 0}
          onChange={(e) =>
            onUpdateConfig((prev) => ({
              ...prev,
              beatDetection: { ...prev.beatDetection, nudgeMs: parseInt(e.target.value, 10) }
            }))
          }
          className="brutal-slider"
        />
        <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => handleNudge(-25)}
            className="py-1 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
          >
            -25ms
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateConfig((prev) => ({
                ...prev,
                beatDetection: { ...prev.beatDetection, nudgeMs: 0 }
              }))
            }
            className="py-1 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
          >
            0ms
          </button>
          <button
            type="button"
            onClick={() => handleNudge(25)}
            className="py-1 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
          >
            +25ms
          </button>
        </div>

        <div className="pt-2">
          <div className="flex justify-between text-[11px] mb-1.5">
            <span>Motion Fluidity</span>
            <span className="tabular-nums font-bold">
              {((config.beatDetection.movementSmoothing ?? 0.78) * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={0.96}
            step={0.02}
            value={config.beatDetection.movementSmoothing ?? 0.78}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                beatDetection: {
                  ...prev.beatDetection,
                  movementSmoothing: parseFloat(e.target.value)
                }
              }))
            }
            className="brutal-slider"
          />
        </div>
      </div>

      {/* Hot Cues */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C]">
            CUE_MARKERS ({manualBeats.length})
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={handleGenerateGrid}
              title="Generate BPM grid"
              className="px-2 py-1 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Wand2 className="w-3 h-3" />
              GRID
            </button>
            <button
              type="button"
              onClick={handleClearBeats}
              title="Clear cues"
              className="p-1 border border-black bg-[#F7F6F2] hover:bg-[#FF3B00] hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="relative h-8 bg-white border-[1.5px] border-black overflow-hidden">
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#FF3B00] z-20"
            style={{ left: `${Math.min(100, (playbackTime / Math.max(1, duration)) * 100)}%` }}
          />
          {manualBeats.map((b) => (
            <div
              key={b.id}
              onClick={() => onSeek(b.time)}
              title={`Seek to ${b.time.toFixed(2)}s`}
              className="absolute top-1 bottom-1 w-1 bg-black hover:bg-[#FF3B00] cursor-pointer z-10"
              style={{ left: `${(b.time / Math.max(1, duration)) * 100}%` }}
            />
          ))}
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={handleAddBeatAtPlayhead}
            className="flex-1 py-2 bg-[#FF3B00] hover:bg-[#e03400] text-white border border-black text-[10px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            DROP CUE [B]
          </button>
          <button
            type="button"
            onClick={handleTapTempo}
            className="px-3 py-2 bg-black hover:bg-[#FF3B00] text-white text-[10px] font-bold uppercase cursor-pointer"
          >
            TAP ({config.audio.bpm})
          </button>
        </div>

        {manualBeats.length > 0 && (
          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
            {manualBeats.slice(0, 24).map((b) => (
              <span
                key={b.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#F7F6F2] border border-black text-[10px]"
              >
                <button
                  type="button"
                  onClick={() => onSeek(b.time)}
                  className="hover:text-[#FF3B00] cursor-pointer"
                >
                  {b.time.toFixed(1)}s
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBeat(b.id)}
                  className="text-[#62615C] hover:text-black font-bold cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
