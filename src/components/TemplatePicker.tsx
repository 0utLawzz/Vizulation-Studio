import React from 'react';
import { VisualizerConfig, TemplateId, TransitionEffect } from '../types/visualizer';
import {
  Flame,
  Disc,
  Radio,
  Activity,
  Sparkles,
  Zap,
  Play,
  Crown,
  Heart,
  Box,
  Volume2,
  Tv
} from 'lucide-react';

interface TemplatePickerProps {
  config: VisualizerConfig;
  onSelectTemplate: (templateId: TemplateId) => void;
  onUpdateConfig: (updater: (prev: VisualizerConfig) => VisualizerConfig) => void;
  onTestTransition?: () => void;
  onOpenGallery?: () => void;
}

interface TemplateMeta {
  id: TemplateId;
  name: string;
  tagline: string;
  genre: string;
  icon: React.ReactNode;
}

export const TemplatePicker: React.FC<TemplatePickerProps> = ({
  config,
  onSelectTemplate,
  onUpdateConfig,
  onTestTransition,
  onOpenGallery
}) => {
  const templates: TemplateMeta[] = [
    {
      id: 'avee_classic',
      name: 'Avee Classic Dual-Wing',
      tagline: 'Dual-winged spectrum with side waveforms and central badge.',
      genre: 'TRAP / PHONK',
      icon: <Radio className="w-4 h-4" />
    },
    {
      id: 'cyber_horizon',
      name: 'Cyber Horizon HUD',
      tagline: 'Inverted ceiling & floor spectrum with center HUD wave.',
      genre: 'SYNTHWAVE',
      icon: <Tv className="w-4 h-4" />
    },
    {
      id: 'phonk_crown',
      name: 'Phonk Reaper Crown',
      tagline: 'Spiky crowned contour ring with drift bass shake.',
      genre: 'PHONK / 808',
      icon: <Crown className="w-4 h-4" />
    },
    {
      id: 'trap_nation',
      name: 'Trap Nation Monolith',
      tagline: '360° radial spikes with particle blasts.',
      genre: 'TRAP / EDM',
      icon: <Flame className="w-4 h-4" />
    },
    {
      id: 'neon_box_frame',
      name: 'Neon Box Frame & Hearts',
      tagline: '4-sided inward/outward equalizer with floating hearts.',
      genre: 'LOFI / CHILL',
      icon: <Heart className="w-4 h-4" />
    },
    {
      id: 'tunnel_portal',
      name: '3D Cube Warp Portal',
      tagline: '3D perspective warp cubes accelerated by kick drops.',
      genre: 'FUTURE / EDM',
      icon: <Box className="w-4 h-4" />
    },
    {
      id: 'twin_woofers',
      name: 'Twin Bass Woofers',
      tagline: 'Dual pumping subwoofers with solar flares and sinewaves.',
      genre: 'CAR BASS',
      icon: <Volume2 className="w-4 h-4" />
    },
    {
      id: 'neon_grid',
      name: 'Cyberpunk Synth Grid',
      tagline: '3D perspective neon floor and hexagonal audio core.',
      genre: 'CYBERPUNK',
      icon: <Zap className="w-4 h-4" />
    },
    {
      id: 'monstercat_bars',
      name: 'Monstercat Equalizer',
      tagline: 'Mirrored bottom spectrum bars with floating peak caps.',
      genre: 'DUBSTEP',
      icon: <Activity className="w-4 h-4" />
    },
    {
      id: 'vinyl_record',
      name: 'Vinyl Spin & Lo-Fi',
      tagline: 'Spinning grooved disc with circular oscilloscope wave.',
      genre: 'LO-FI',
      icon: <Disc className="w-4 h-4" />
    },
    {
      id: 'starburst',
      name: 'Starburst Supernova',
      tagline: 'Dense 360° multi-color frequency rays and spin.',
      genre: 'MELODIC',
      icon: <Sparkles className="w-4 h-4" />
    }
  ];

  const transitionEffects: { id: TransitionEffect; label: string }[] = [
    { id: 'zoom_punch', label: 'Zoom Punch' },
    { id: 'blur_dissolve', label: 'Blur Dissolve' },
    { id: 'wipe_left', label: 'Laser Wipe' },
    { id: 'glitch_cut', label: 'Glitch Cut' },
    { id: 'radial_iris', label: 'Radial Iris' },
    { id: 'none', label: 'Instant Cut' }
  ];

  return (
    <div className="space-y-5 font-mono-tech text-black">
      <div>
        <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase mb-3">
          TEMPLATES ({templates.length})
        </div>

        {onOpenGallery && (
          <button
            type="button"
            onClick={onOpenGallery}
            className="w-full mb-3 py-2.5 px-3 bg-[#111111] hover:bg-[#FF3B00] text-white border-[1.5px] border-black font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-[3px_3px_0_#FF3B00] text-center"
          >
            BROWSE PRESET GALLERY ↗
          </button>
        )}

        <div className="space-y-2">
          {templates.map((tpl) => {
            const isSelected = config.template === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl.id)}
                className={`w-full text-left p-3 border-[1.5px] border-black transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#FF3B00] text-white shadow-[3px_3px_0_#000000]'
                    : 'bg-[#F7F6F2] text-black hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5">
                    {tpl.icon}
                    <span
                      className={`text-[9px] uppercase tracking-wider font-bold ${
                        isSelected ? 'text-white/90' : 'text-[#62615C]'
                      }`}
                    >
                      {tpl.genre}
                    </span>
                  </div>
                  {isSelected && (
                    <span className="text-[9px] bg-black text-white px-1.5 py-0.5 font-bold">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold leading-tight">{tpl.name}</div>
                <p
                  className={`text-[10px] mt-1 leading-snug ${
                    isSelected ? 'text-white/85' : 'text-[#62615C]'
                  }`}
                >
                  {tpl.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Transition Quick Controls */}
      <div className="pt-4 border-t-[1.5px] border-black/15 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C]">
            TRANSITION_FX
          </span>
          {onTestTransition && (
            <button
              type="button"
              onClick={onTestTransition}
              className="px-2 py-0.5 bg-black hover:bg-[#FF3B00] text-white text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              TEST
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {transitionEffects.map((t) => {
            const isSelected = (config.transitions?.effect || 'zoom_punch') === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  onUpdateConfig((p) => ({
                    ...p,
                    transitions: {
                      ...p.transitions,
                      enabled: t.id !== 'none',
                      effect: t.id
                    }
                  }))
                }
                className={`py-1.5 px-2 border border-black text-[10px] font-bold text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-black text-white'
                    : 'bg-[#F7F6F2] text-black hover:bg-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
