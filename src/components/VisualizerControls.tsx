import React, { useRef } from 'react';
import {
  CenterBadgeEffect,
  DynamicFontFamily,
  GlowRenderMode,
  VisualizerConfig
} from '../types/visualizer';
import { Upload, Trash2 } from 'lucide-react';
import { DYNAMIC_FONTS } from '../services/bpmTransitionMatcher';

interface VisualizerControlsProps {
  config: VisualizerConfig;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  onUploadLogo: (file: File) => void;
  onClearLogo: () => void;
  onUploadBackground: (file: File) => void;
  hasCustomLogo: boolean;
  hasCustomBg: boolean;
  detectedBpm?: number;
  onTriggerTransition?: () => void;
}

export const VisualizerControls: React.FC<VisualizerControlsProps> = ({
  config,
  onUpdateConfig,
  onUploadLogo,
  onClearLogo,
  onUploadBackground,
  hasCustomLogo,
  hasCustomBg,
  detectedBpm,
  onTriggerTransition
}) => {
  void detectedBpm;
  void onTriggerTransition;

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  const colorPresets = [
    { name: 'Crimson', primary: '#ff2a55', secondary: '#ffffff', accent: '#38bdf8' },
    { name: 'Signal Orange', primary: '#FF3B00', secondary: '#ffffff', accent: '#fbbf24' },
    { name: 'Cyber Neon', primary: '#06b6d4', secondary: '#d946ef', accent: '#3b82f6' },
    { name: 'Emerald', primary: '#10b981', secondary: '#ffffff', accent: '#34d399' },
    { name: 'Violet', primary: '#a855f7', secondary: '#ec4899', accent: '#60a5fa' },
    { name: 'Steel', primary: '#f8fafc', secondary: '#94a3b8', accent: '#38bdf8' }
  ];

  const applyColorPreset = (preset: (typeof colorPresets)[0]) => {
    onUpdateConfig((prev) => ({
      ...prev,
      bars: {
        ...prev.bars,
        primaryColor: preset.primary,
        secondaryColor: preset.secondary,
        accentColor: preset.accent
      },
      centerBadge: {
        ...prev.centerBadge,
        borderColor: preset.primary,
        glowColor: preset.primary
      }
    }));
  };

  return (
    <div className="space-y-6 pt-2 font-mono-tech text-black">
      {/* Fine Bar Controls */}
      <div className="space-y-4">
        <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-sm font-bold tracking-wide uppercase">
          BARS & STYLE
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span>Bar Thickness</span>
              <span className="tabular-nums font-medium">{config.bars.barWidth}px</span>
            </div>
            <input
              type="range"
              min={1.5}
              max={10}
              step={0.5}
              value={config.bars.barWidth}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: { ...prev.bars, barWidth: parseFloat(e.target.value) }
                }))
              }
              className="brutal-slider"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span>Glow Bloom</span>
              <span className="tabular-nums font-medium">{config.bars.glowStrength}</span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={2}
              value={config.bars.glowStrength}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: { ...prev.bars, glowStrength: parseInt(e.target.value, 10) }
                }))
              }
              className="brutal-slider"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="flex items-center gap-2 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
              <input
                type="checkbox"
                checked={config.bars.symmetric}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    bars: { ...prev.bars, symmetric: e.target.checked }
                  }))
                }
                className="accent-[#FF3B00]"
              />
              <span>Symmetric</span>
            </label>

            <label className="flex items-center gap-2 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
              <input
                type="checkbox"
                checked={config.bars.waveLines}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    bars: { ...prev.bars, waveLines: e.target.checked }
                  }))
                }
                className="accent-[#FF3B00]"
              />
              <span>Waves</span>
            </label>

            <label className="flex items-center gap-2 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
              <input
                type="checkbox"
                checked={config.bars.innerBars}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    bars: { ...prev.bars, innerBars: e.target.checked }
                  }))
                }
                className="accent-[#FF3B00]"
              />
              <span>Inner Spikes</span>
            </label>

            <select
              value={config.bars.barCapStyle}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: {
                    ...prev.bars,
                    barCapStyle: e.target.value as 'rounded' | 'flat' | 'diamond'
                  }
                }))
              }
              className="bg-[#F7F6F2] border border-black px-2 py-1 text-[11px] font-medium text-black"
            >
              <option value="rounded">Cap: Round</option>
              <option value="flat">Cap: Square</option>
              <option value="diamond">Cap: Diamond</option>
            </select>
          </div>
        </div>
      </div>

      {/* Color Palette */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
          COLOR_PALETTE
        </span>

        <div className="grid grid-cols-3 gap-1.5">
          {colorPresets.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyColorPreset(preset)}
              className="p-2 bg-[#F7F6F2] border border-black hover:bg-white flex flex-col items-center gap-1.5 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1">
                <span
                  className="w-3 h-3 border border-black"
                  style={{ backgroundColor: preset.primary }}
                />
                <span
                  className="w-3 h-3 border border-black"
                  style={{ backgroundColor: preset.secondary }}
                />
              </div>
              <span className="text-[9px] font-bold truncate w-full text-center">
                {preset.name}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10px]">
          <label className="flex items-center gap-1.5 p-1.5 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="color"
              value={config.bars.primaryColor}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: { ...prev.bars, primaryColor: e.target.value }
                }))
              }
              className="w-5 h-5 border border-black bg-transparent cursor-pointer"
            />
            <span>PRI</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="color"
              value={config.bars.secondaryColor}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: { ...prev.bars, secondaryColor: e.target.value }
                }))
              }
              className="w-5 h-5 border border-black bg-transparent cursor-pointer"
            />
            <span>SEC</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="color"
              value={config.bars.accentColor}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  bars: { ...prev.bars, accentColor: e.target.value }
                }))
              }
              className="w-5 h-5 border border-black bg-transparent cursor-pointer"
            />
            <span>ACC</span>
          </label>
        </div>
      </div>

      {/* Center Badge & Logo */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C]">
            CENTER_BADGE
          </span>
          <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.centerBadge.enabled}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  centerBadge: { ...prev.centerBadge, enabled: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>ENABLED</span>
          </label>
        </div>

        {config.centerBadge.enabled && (
          <div className="space-y-3">
            <input
              type="text"
              value={config.centerBadge.badgeText}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  centerBadge: { ...prev.centerBadge, badgeText: e.target.value.toUpperCase() }
                }))
              }
              placeholder="BADGE TEXT"
              className="w-full bg-[#F7F6F2] border-[1.5px] border-black px-2.5 py-2 text-xs font-bold uppercase focus:outline-none focus:border-[#FF3B00]"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={config.centerBadge.shape}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    centerBadge: {
                      ...prev.centerBadge,
                      shape: e.target.value as 'circle' | 'hexagon' | 'shield'
                    }
                  }))
                }
                className="bg-[#F7F6F2] border-[1.5px] border-black px-2 py-1.5 text-[11px]"
              >
                <option value="circle">Circle</option>
                <option value="hexagon">Hexagon</option>
                <option value="shield">Shield</option>
              </select>

              <div className="flex flex-col justify-center">
                <div className="flex justify-between text-[10px] mb-1">
                  <span>Size</span>
                  <span className="tabular-nums">{config.centerBadge.size}px</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={5}
                  value={config.centerBadge.size}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      centerBadge: { ...prev.centerBadge, size: parseInt(e.target.value, 10) }
                    }))
                  }
                  className="brutal-slider"
                />
              </div>
            </div>

            <div className="space-y-2 p-2.5 bg-[#F7F6F2] border border-black">
              <div className="flex items-center justify-between text-[10px]">
                <span className="uppercase tracking-wider text-[#62615C] font-bold">BADGE_FX</span>
                <span className="font-bold text-[#FF3B00] uppercase">
                  {(config.centerBadge.effect || 'rotate_beat').replace(/_/g, ' ')}
                </span>
              </div>
              <select
                value={config.centerBadge.effect || 'rotate_beat'}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    centerBadge: {
                      ...prev.centerBadge,
                      effect: e.target.value as CenterBadgeEffect
                    }
                  }))
                }
                className="w-full bg-white border-[1.5px] border-black px-2 py-1.5 text-[11px] font-bold text-black"
              >
                <option value="rotate_beat">Rotate + Beat Surge</option>
                <option value="rotate">Continuous Rotate</option>
                <option value="beat_pulse">Beat Thump & Tilt</option>
                <option value="beat_spin_kick">Beat Spin Whip Kick</option>
                <option value="shockwave_ring">Beat Shockwave Rings</option>
                <option value="none">Static (Off)</option>
              </select>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <div className="flex justify-between text-[10px] mb-1">
                    <span>Rotate Speed</span>
                    <span className="tabular-nums font-bold">
                      {(config.centerBadge.spinSpeed ?? 0.45).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={0.05}
                    value={config.centerBadge.spinSpeed ?? 0.45}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        centerBadge: {
                          ...prev.centerBadge,
                          spinSpeed: parseFloat(e.target.value)
                        }
                      }))
                    }
                    className="brutal-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[10px] mb-1">
                    <span>Beat Punch</span>
                    <span className="tabular-nums font-bold">
                      {(config.centerBadge.pulseIntensity ?? 1.25).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={1.65}
                    step={0.05}
                    value={config.centerBadge.pulseIntensity ?? 1.25}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        centerBadge: {
                          ...prev.centerBadge,
                          pulseIntensity: parseFloat(e.target.value)
                        }
                      }))
                    }
                    className="brutal-slider"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    onUploadLogo(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex-1 py-2 px-3 bg-[#F7F6F2] border border-black hover:bg-black hover:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{hasCustomLogo ? 'CHANGE LOGO' : 'UPLOAD LOGO'}</span>
              </button>
              {hasCustomLogo && (
                <button
                  type="button"
                  onClick={onClearLogo}
                  className="p-2 border border-black bg-[#FF3B00] text-white hover:bg-black transition-colors"
                  title="Remove custom logo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Background Media & Typography & Anti-Lag Performance */}
      <div className="space-y-4 pt-4 border-t-[1.5px] border-black/15">
        <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
          BACKGROUND_&_PERF
        </span>

        <div>
          <input
            ref={bgInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                onUploadBackground(e.target.files[0]);
              }
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => bgInputRef.current?.click()}
            className="w-full py-2 px-3 bg-[#F7F6F2] border border-black hover:bg-black hover:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{hasCustomBg ? 'REPLACE BG MEDIA' : 'UPLOAD BG IMAGE/VIDEO'}</span>
          </button>
        </div>

        <div>
          <div className="flex justify-between text-[11px] mb-1.5">
            <span>Bass Zoom Impact</span>
            <span className="tabular-nums">{config.background.bassZoom.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={1.35}
            step={0.02}
            value={config.background.bassZoom}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                background: { ...prev.background, bassZoom: parseFloat(e.target.value) }
              }))
            }
            className="brutal-slider"
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
            STAGE_FONT
          </span>
          <select
            value={config.typography?.fontFamily || 'Orbitron'}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                typography: {
                  ...(prev.typography || { beatBounce: true, uppercase: true, textGlow: false }),
                  fontFamily: e.target.value as DynamicFontFamily
                }
              }))
            }
            className="w-full bg-[#F7F6F2] border-[1.5px] border-black px-2.5 py-2 text-xs font-medium text-black"
          >
            {DYNAMIC_FONTS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({f.styleTag})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
            GLOW_SHADER
          </span>
          <select
            value={config.preview?.glowMode || 'fast_halo'}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                preview: { ...prev.preview, glowMode: e.target.value as GlowRenderMode }
              }))
            }
            className="w-full bg-[#F7F6F2] border-[1.5px] border-black px-2.5 py-2 text-xs font-medium text-black"
          >
            <option value="off">Off (Max FPS)</option>
            <option value="fast_halo">Fast Halo (Recommended)</option>
            <option value="studio_bloom">Studio Bloom (Heavy GPU)</option>
          </select>
        </div>

        <div className="space-y-3 border border-black p-2.5">
          <label className="flex items-center justify-between text-[11px] font-bold cursor-pointer">
            <span>LONG-RANGE BEAT WAVES</span>
            <input
              type="checkbox"
              checked={config.overlays.longRangeWaves ?? false}
              onChange={(e) => onUpdateConfig((prev) => ({
                ...prev, overlays: { ...prev.overlays, longRangeWaves: e.target.checked }
              }))}
              className="accent-[#FF3B00]"
            />
          </label>
          <p className="text-[10px] text-[#62615C]">Soft ripples travel from the visualizer toward the frame edges, independently of the logo effect.</p>
          {config.overlays.longRangeWaves && (
            <div className="space-y-3">
              {([
                { key: 'longRangeWaveReach', label: 'Reach', min: 0.5, max: 1.25, step: 0.05, fallback: 1, suffix: 'x' },
                { key: 'longRangeWaveDuration', label: 'Travel time', min: 0.8, max: 3, step: 0.1, fallback: 1.8, suffix: 's' },
                { key: 'longRangeWaveIntensity', label: 'Wave strength', min: 0.1, max: 1, step: 0.05, fallback: 0.75, suffix: 'x' }
              ] as const).map(({ key, label, min, max, step, fallback, suffix }) => (
                <label key={key} className="block">
                  <span className="flex justify-between text-[11px] mb-1.5">
                    <span>{label}</span>
                    <span className="tabular-nums">{(config.overlays[key] ?? fallback).toFixed(2)}{suffix}</span>
                  </span>
                  <input
                    type="range" min={min} max={max} step={step}
                    value={config.overlays[key] ?? fallback}
                    onChange={(e) => onUpdateConfig((prev) => ({
                      ...prev, overlays: { ...prev.overlays, [key]: Number(e.target.value) }
                    }))}
                    className="brutal-slider"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10px]">
          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.overlays.particles && config.overlays.particleBurstOnKick}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: {
                    ...prev.overlays,
                    particles: e.target.checked ? true : prev.overlays.particles,
                    particleBurstOnKick: e.target.checked
                  }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>BURST</span>
          </label>

          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.preview?.disableBlur ?? true}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  preview: { ...prev.preview, disableBlur: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>BLUR_OFF</span>
          </label>

          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.preview?.zeroLoadTestMode ?? false}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  preview: { ...prev.preview, zeroLoadTestMode: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>0_LOAD</span>
          </label>
        </div>
      </div>
    </div>
  );
};
