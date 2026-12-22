import React, { useState, useRef } from 'react';
import {
  VisualizerConfig,
  CustomOverlayItem,
  OverlayAnimation,
  DynamicFontFamily
} from '../types/visualizer';
import { DYNAMIC_FONTS } from '../services/bpmTransitionMatcher';
import { Type, Image as ImageIcon, Trash2, Eye, EyeOff } from 'lucide-react';

interface OverlayControlsProps {
  config: VisualizerConfig;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  playbackTime: number;
  duration: number;
}

export const OverlayControls: React.FC<OverlayControlsProps> = ({
  config,
  onUpdateConfig,
  playbackTime,
  duration
}) => {
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(
    config.customOverlays[0]?.id || null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const customOverlays = config.customOverlays || [];
  const selectedOverlay =
    customOverlays.find((o) => o.id === selectedOverlayId) || customOverlays[0];

  const handleAddTextOverlay = () => {
    const newId = `text_${Date.now()}`;
    const newOverlay: CustomOverlayItem = {
      id: newId,
      type: 'text',
      name: `Text ${customOverlays.length + 1}`,
      enabled: true,
      text: 'NEW OVERLAY',
      fontFamily: 'Outfit',
      fontSize: 36,
      fontWeight: '800',
      letterSpacing: 2,
      color: '#ffffff',
      glowColor: config.bars.primaryColor,
      glowBlur: 14,
      opacity: 1.0,
      x: 50,
      y: 50,
      scale: 1.0,
      rotation: 0,
      animation: 'beat_pulse',
      beatReactionStrength: 1.2,
      hasTiming: false,
      startTime: 0,
      endTime: duration,
      fadeDuration: 0.4
    };

    onUpdateConfig((prev) => ({
      ...prev,
      customOverlays: [...(prev.customOverlays || []), newOverlay]
    }));
    setSelectedOverlayId(newId);
  };

  const handleGraphicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const url = URL.createObjectURL(file);
      const newId = `graphic_${Date.now()}`;

      const newOverlay: CustomOverlayItem = {
        id: newId,
        type: 'image',
        name: file.name.replace(/\.[^/.]+$/, '').slice(0, 16),
        enabled: true,
        imageUrl: url,
        opacity: 0.9,
        x: 50,
        y: 25,
        scale: 1.0,
        rotation: 0,
        glowColor: config.bars.primaryColor,
        glowBlur: 12,
        animation: 'beat_pulse',
        beatReactionStrength: 1.0,
        hasTiming: false,
        startTime: 0,
        endTime: duration,
        fadeDuration: 0.4
      };

      onUpdateConfig((prev) => ({
        ...prev,
        customOverlays: [...(prev.customOverlays || []), newOverlay]
      }));
      setSelectedOverlayId(newId);
    }
  };

  const handleDeleteOverlay = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    onUpdateConfig((prev) => ({
      ...prev,
      customOverlays: prev.customOverlays.filter((o) => o.id !== id)
    }));
    if (selectedOverlayId === id) {
      const remaining = customOverlays.filter((o) => o.id !== id);
      setSelectedOverlayId(remaining[0]?.id || null);
    }
  };

  const handleToggleEnabled = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    onUpdateConfig((prev) => ({
      ...prev,
      customOverlays: prev.customOverlays.map((o) =>
        o.id === id ? { ...o, enabled: !o.enabled } : o
      )
    }));
  };

  const updateSelected = (updater: (prevItem: CustomOverlayItem) => CustomOverlayItem) => {
    if (!selectedOverlay) return;
    onUpdateConfig((prev) => ({
      ...prev,
      customOverlays: prev.customOverlays.map((o) =>
        o.id === selectedOverlay.id ? updater(o) : o
      )
    }));
  };

  return (
    <div className="space-y-6 font-mono-tech text-black">
      {/* VHS & Built-In FX */}
      <div className="space-y-3">
        <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase">
          VHS & OVERLAYS
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.overlays.vhsEffect}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: { ...prev.overlays, vhsEffect: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>VHS HUD</span>
          </label>

          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.overlays.filmGrain}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: { ...prev.overlays, filmGrain: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>FILM GRAIN</span>
          </label>

          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.overlays.lightLeak}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: { ...prev.overlays, lightLeak: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>LIGHT LEAK</span>
          </label>

          <label className="flex items-center gap-1.5 p-2 bg-[#F7F6F2] border border-black cursor-pointer">
            <input
              type="checkbox"
              checked={config.overlays.mobileSafeGuides ?? false}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: { ...prev.overlays, mobileSafeGuides: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
            <span>SAFE ZONES</span>
          </label>
        </div>

        {/* Edge Chaser Quick Toggle */}
        <label className="flex items-center justify-between p-2.5 bg-[#F7F6F2] border-[1.5px] border-black cursor-pointer text-[11px] font-bold">
          <span>RUNNING EDGE LIGHT</span>
          <input
            type="checkbox"
            checked={config.runningEdgeLight?.enabled ?? true}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                runningEdgeLight: {
                  ...prev.runningEdgeLight,
                  enabled: e.target.checked
                }
              }))
            }
            className="accent-[#FF3B00]"
          />
        </label>

        {/* Particles & Beat-Drop Bursts */}
        <div className="p-2.5 bg-[#F7F6F2] border-[1.5px] border-black space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>PARTICLES</span>
            <input
              type="checkbox"
              checked={config.overlays.particles}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  overlays: { ...prev.overlays, particles: e.target.checked }
                }))
              }
              className="accent-[#FF3B00]"
            />
          </div>

          {config.overlays.particles && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-1 text-[9px] font-bold">
                {(['circle', 'heart', 'cube', 'star'] as const).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        overlays: { ...prev.overlays, particleShape: shape }
                      }))
                    }
                    className={`py-1 border border-black uppercase cursor-pointer ${
                      (config.overlays.particleShape || 'circle') === shape
                        ? 'bg-black text-white'
                        : 'bg-white text-black'
                    }`}
                  >
                    {shape}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[10px]">
                <span>Count</span>
                <span className="tabular-nums font-bold">{config.overlays.particleCount}</span>
              </div>
              <input
                type="range"
                min={20}
                max={200}
                step={10}
                value={config.overlays.particleCount}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    overlays: { ...prev.overlays, particleCount: parseInt(e.target.value, 10) }
                  }))
                }
                className="brutal-slider"
              />

              <div className="pt-2 border-t border-black/15 space-y-2">
                <label className="flex items-center justify-between text-[10px] font-bold cursor-pointer">
                  <span className="text-[#FF3B00]">BEAT_DROP_BURST</span>
                  <input
                    type="checkbox"
                    checked={config.overlays.particleBurstOnKick}
                    onChange={(e) =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        overlays: { ...prev.overlays, particleBurstOnKick: e.target.checked }
                      }))
                    }
                    className="accent-[#FF3B00]"
                  />
                </label>

                {config.overlays.particleBurstOnKick && (
                  <>
                    <select
                      value={config.overlays.particleBurstStyle || 'radial_sparks'}
                      onChange={(e) =>
                        onUpdateConfig((prev) => ({
                          ...prev,
                          overlays: {
                            ...prev.overlays,
                            particleBurstStyle: e.target.value as
                              | 'radial_sparks'
                              | 'shock_confetti'
                              | 'neon_streaks'
                          }
                        }))
                      }
                      className="w-full bg-white border border-black px-2 py-1 text-[10px] font-bold text-black"
                    >
                      <option value="radial_sparks">Burst: Radial Sparks</option>
                      <option value="neon_streaks">Burst: Laser Streaks</option>
                      <option value="shock_confetti">Burst: Kinetic Shards</option>
                    </select>

                    <div>
                      <div className="flex justify-between text-[10px] mb-1">
                        <span>Burst Power</span>
                        <span className="tabular-nums font-bold">
                          {(config.overlays.particleBurstIntensity ?? 1.25).toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2.5}
                        step={0.1}
                        value={config.overlays.particleBurstIntensity ?? 1.25}
                        onChange={(e) =>
                          onUpdateConfig((prev) => ({
                            ...prev,
                            overlays: {
                              ...prev.overlays,
                              particleBurstIntensity: parseFloat(e.target.value)
                            }
                          }))
                        }
                        className="brutal-slider"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Custom Text / Graphic Layers */}
      <div className="space-y-3 pt-4 border-t-[1.5px] border-black/15">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C]">
            TEXT_LAYERS ({customOverlays.length})
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={handleAddTextOverlay}
              className="px-2 py-1 bg-[#FF3B00] text-white border border-black text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Type className="w-3 h-3" />
              +TEXT
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleGraphicUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 bg-[#F7F6F2] border border-black hover:bg-black hover:text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <ImageIcon className="w-3 h-3" />
              +IMG
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {customOverlays.map((item) => {
            const isSelected = selectedOverlay?.id === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedOverlayId(item.id)}
                className={`flex items-center justify-between p-2 border border-black cursor-pointer text-[11px] ${
                  isSelected ? 'bg-black text-white' : 'bg-[#F7F6F2] text-black hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => handleToggleEnabled(item.id, e)}
                    className="shrink-0"
                  >
                    {item.enabled ? (
                      <Eye className="w-3.5 h-3.5 text-[#FF3B00]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 opacity-40" />
                    )}
                  </button>
                  <span className="truncate font-bold">{item.name}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteOverlay(item.id, e)}
                  className="hover:text-[#FF3B00] shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Selected Layer Editor */}
        {selectedOverlay && (
          <div className="p-3 bg-[#F7F6F2] border-[1.5px] border-black space-y-3">
            {selectedOverlay.type === 'text' && (
              <>
                <input
                  type="text"
                  value={selectedOverlay.text || ''}
                  onChange={(e) => updateSelected((o) => ({ ...o, text: e.target.value }))}
                  placeholder="Overlay text..."
                  className="w-full bg-white border border-black px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:border-[#FF3B00]"
                />
                <select
                  value={selectedOverlay.fontFamily || 'Outfit'}
                  onChange={(e) =>
                    updateSelected((o) => ({
                      ...o,
                      fontFamily: e.target.value as DynamicFontFamily
                    }))
                  }
                  className="w-full bg-white border border-black px-2 py-1.5 text-xs"
                >
                  {DYNAMIC_FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span>X Pos</span>
                  <span>{selectedOverlay.x}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={selectedOverlay.x}
                  onChange={(e) =>
                    updateSelected((o) => ({ ...o, x: parseInt(e.target.value, 10) }))
                  }
                  className="brutal-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span>Y Pos</span>
                  <span>{selectedOverlay.y}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={selectedOverlay.y}
                  onChange={(e) =>
                    updateSelected((o) => ({ ...o, y: parseInt(e.target.value, 10) }))
                  }
                  className="brutal-slider"
                />
              </div>
            </div>

            <select
              value={selectedOverlay.animation}
              onChange={(e) =>
                updateSelected((o) => ({
                  ...o,
                  animation: e.target.value as OverlayAnimation
                }))
              }
              className="w-full bg-white border border-black px-2 py-1.5 text-[11px]"
            >
              <option value="beat_pulse">Anim: Beat Pulse</option>
              <option value="glitch_shake">Anim: Glitch Shake</option>
              <option value="fade">Anim: Breathing</option>
              <option value="strobe">Anim: EDM Strobe</option>
              <option value="none">Anim: Static</option>
            </select>

            <label className="flex items-center justify-between text-[10px] font-bold cursor-pointer pt-1">
              <span>TIMED WINDOW ({playbackTime.toFixed(1)}s)</span>
              <input
                type="checkbox"
                checked={selectedOverlay.hasTiming}
                onChange={(e) =>
                  updateSelected((o) => ({ ...o, hasTiming: e.target.checked }))
                }
                className="accent-[#FF3B00]"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
