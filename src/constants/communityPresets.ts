import { AspectRatio, TemplateId, VisualizerConfig } from '../types/visualizer';
import { DEFAULT_CONFIG, TEMPLATE_CONFIGS } from './presets';

export interface CommunityPreset {
  id: string;
  name: string;
  author: string;
  genre: string;
  description: string;
  tags: string[];
  aspectRatio: AspectRatio;
  bpmHint: string;
  source: 'community' | 'saved';
  isBuiltIn?: boolean;
  config: VisualizerConfig;
}

function buildConfig(
  template: TemplateId,
  overrides: {
    aspectRatio?: AspectRatio;
    bars?: Partial<VisualizerConfig['bars']>;
    centerBadge?: Partial<VisualizerConfig['centerBadge']>;
    background?: Partial<VisualizerConfig['background']>;
    overlays?: Partial<VisualizerConfig['overlays']>;
    beatDetection?: Partial<VisualizerConfig['beatDetection']>;
    runningEdgeLight?: Partial<VisualizerConfig['runningEdgeLight']>;
    typography?: Partial<NonNullable<VisualizerConfig['typography']>>;
    transitions?: Partial<VisualizerConfig['transitions']>;
  }
): VisualizerConfig {
  const tpl = TEMPLATE_CONFIGS[template] || {};
  return {
    ...DEFAULT_CONFIG,
    template,
    aspectRatio: overrides.aspectRatio || DEFAULT_CONFIG.aspectRatio,
    bars: {
      ...DEFAULT_CONFIG.bars,
      ...(tpl.bars as Partial<VisualizerConfig['bars']>),
      ...(overrides.bars || {})
    },
    centerBadge: {
      ...DEFAULT_CONFIG.centerBadge,
      ...(tpl.centerBadge as Partial<VisualizerConfig['centerBadge']>),
      ...(overrides.centerBadge || {})
    },
    background: {
      ...DEFAULT_CONFIG.background,
      ...(tpl.background as Partial<VisualizerConfig['background']>),
      ...(overrides.background || {})
    },
    overlays: {
      ...DEFAULT_CONFIG.overlays,
      ...(tpl.overlays as Partial<VisualizerConfig['overlays']>),
      ...(overrides.overlays || {})
    },
    beatDetection: {
      ...DEFAULT_CONFIG.beatDetection,
      ...(tpl.beatDetection as Partial<VisualizerConfig['beatDetection']>),
      ...(overrides.beatDetection || {})
    },
    runningEdgeLight: {
      ...DEFAULT_CONFIG.runningEdgeLight,
      ...(tpl.runningEdgeLight as Partial<VisualizerConfig['runningEdgeLight']>),
      ...(overrides.runningEdgeLight || {})
    },
    typography: {
      fontFamily: 'Orbitron',
      beatBounce: true,
      uppercase: true,
      textGlow: false,
      ...(DEFAULT_CONFIG.typography || {}),
      ...(overrides.typography || {})
    },
    transitions: {
      ...DEFAULT_CONFIG.transitions,
      ...(overrides.transitions || {})
    },
    preview: {
      ...DEFAULT_CONFIG.preview,
      resolution: '480p',
      disableBlur: true,
      glowMode: 'fast_halo'
    }
  };
}

export const COMMUNITY_PRESETS: CommunityPreset[] = [
  {
    id: 'comm_signal_pulse_ring',
    name: 'Signal Orange Broadcast',
    author: '@pulsecraft',
    genre: 'HOUSE / MELODIC',
    description:
      'High-contrast Swiss signal-orange dual-wing spectrum with spinning shield badge and crisp radial spark bursts.',
    tags: ['orange', 'brutalist', 'dual-wing', 'shield', 'rotate', 'sparks', 'radio', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '122–128 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('avee_classic', {
      aspectRatio: '16:9',
      bars: {
        barCount: 108,
        circleRadius: 125,
        barWidth: 3.5,
        primaryColor: '#FF3B00',
        secondaryColor: '#FFFFFF',
        accentColor: '#FBBF24',
        barCapStyle: 'flat',
        waveLines: true,
        innerBars: true,
        symmetric: true
      },
      centerBadge: {
        enabled: true,
        badgeText: 'PULSE',
        shape: 'shield',
        size: 94,
        borderColor: '#FF3B00',
        glowColor: '#FF3B00',
        spinSpeed: 0.55,
        pulseIntensity: 1.3,
        effect: 'rotate_beat'
      },
      overlays: {
        particles: true,
        particleCount: 55,
        particleColor: '#FF3B00',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.4,
        particleBurstStyle: 'radial_sparks',
        crtScanlines: false,
        vhsEffect: false
      },
      runningEdgeLight: {
        enabled: true,
        color: '#FF3B00',
        secondaryColor: '#FFFFFF',
        speed: 0.9,
        thickness: 3.5,
        cornerRadius: 8
      },
      typography: { fontFamily: 'Anton', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_phonk_drift_vertical',
    name: 'Drift Phonk Reaper 9:16',
    author: '@tokyo_drift808',
    genre: 'PHONK',
    description:
      'Vertical Reels/TikTok crown visualizer tuned for distorted 808 cowbells with violent spin-whip badge kicks and laser streaks.',
    tags: ['phonk', 'vertical', '9:16', 'tiktok', 'reels', 'violet', 'crown', 'whip', 'streaks', '808'],
    aspectRatio: '9:16',
    bpmHint: '130–160 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('phonk_crown', {
      aspectRatio: '9:16',
      bars: {
        barCount: 120,
        circleRadius: 118,
        barWidth: 4,
        primaryColor: '#A855F7',
        secondaryColor: '#FFFFFF',
        accentColor: '#22D3EE',
        barCapStyle: 'diamond'
      },
      centerBadge: {
        enabled: true,
        badgeText: 'DRIFT',
        shape: 'shield',
        size: 92,
        borderColor: '#A855F7',
        glowColor: '#A855F7',
        spinSpeed: 0.7,
        pulseIntensity: 1.45,
        effect: 'beat_spin_kick'
      },
      beatDetection: {
        sensitivity: 1.5,
        bassBoost: 2.7,
        bassShakeStrength: 0.85
      },
      overlays: {
        particles: true,
        particleCount: 65,
        particleColor: '#22D3EE',
        particleShape: 'star',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.8,
        particleBurstStyle: 'neon_streaks',
        vhsEffect: true,
        chromaticAberration: true
      },
      typography: { fontFamily: 'Bebas Neue', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_cyber_arcade_hud',
    name: 'Cyber Horizon Terminal',
    author: '@vektor_wave',
    genre: 'SYNTHWAVE',
    description:
      'Floor-and-ceiling oscilloscope HUD framed with emerald neon lasers, CRT scanlines, and kinetic confetti bursts.',
    tags: ['synthwave', 'hud', 'crt', 'scanlines', 'emerald', 'cyan', 'retro', 'arcade', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '105–128 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('cyber_horizon', {
      aspectRatio: '16:9',
      bars: {
        barCount: 96,
        barWidth: 4.5,
        primaryColor: '#10B981',
        secondaryColor: '#06B6D4',
        accentColor: '#F59E0B',
        waveLines: true
      },
      overlays: {
        particles: true,
        particleCount: 60,
        particleColor: '#2DD4BF',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.2,
        particleBurstStyle: 'shock_confetti',
        crtScanlines: true,
        vhsEffect: true,
        chromaticAberration: true
      },
      runningEdgeLight: {
        enabled: true,
        color: '#10B981',
        secondaryColor: '#FFFFFF',
        speed: 1.1,
        beamCount: 4
      },
      typography: { fontFamily: 'Orbitron', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_trap_monolith_gold',
    name: 'Crimson Gold Monolith',
    author: '@bass_forge',
    genre: 'TRAP / 808',
    description:
      '360-degree heavy radial spikes with shockwave rings expanding from a locked circular emblem on every sub drop.',
    tags: ['trap', 'monolith', '360', 'crimson', 'gold', 'shockwave', 'radial', 'sub', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '135–155 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('trap_nation', {
      aspectRatio: '16:9',
      bars: {
        barCount: 148,
        circleRadius: 140,
        barWidth: 4,
        primaryColor: '#EF4444',
        secondaryColor: '#F97316',
        accentColor: '#FBBF24',
        barCapStyle: 'diamond'
      },
      centerBadge: {
        enabled: true,
        badgeText: '808 LAB',
        shape: 'circle',
        size: 106,
        borderColor: '#FFFFFF',
        glowColor: '#EF4444',
        spinSpeed: 0.25,
        pulseIntensity: 1.42,
        effect: 'shockwave_ring'
      },
      overlays: {
        particles: true,
        particleCount: 80,
        particleColor: '#FBBF24',
        particleShape: 'circle',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.9,
        particleBurstStyle: 'radial_sparks',
        filmGrain: true
      },
      beatDetection: {
        sensitivity: 1.38,
        bassBoost: 2.5,
        bassShakeStrength: 0.8
      },
      typography: { fontFamily: 'Anton', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_vinyl_lofi_midnight',
    name: 'Midnight Vinyl Study',
    author: '@komorebi_fm',
    genre: 'LO-FI',
    description:
      'Warm grooved vinyl spinner with gentle circular waveform, soft heart particles, and minimal camera shake for late-night beats.',
    tags: ['lofi', 'vinyl', 'chill', 'study', 'square', '1:1', 'amber', 'rotate', 'minimal', 'warm'],
    aspectRatio: '1:1',
    bpmHint: '72–94 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('vinyl_record', {
      aspectRatio: '1:1',
      bars: {
        barCount: 84,
        circleRadius: 120,
        barWidth: 3,
        primaryColor: '#F59E0B',
        secondaryColor: '#FEF3C7',
        accentColor: '#FB923C',
        waveLines: true,
        barCapStyle: 'rounded'
      },
      centerBadge: {
        enabled: true,
        badgeText: 'SIDE A',
        shape: 'circle',
        size: 98,
        borderColor: '#FDE68A',
        glowColor: '#F59E0B',
        spinSpeed: 0.65,
        pulseIntensity: 1.12,
        effect: 'rotate'
      },
      beatDetection: {
        sensitivity: 1.15,
        bassBoost: 1.6,
        bassShakeStrength: 0.18,
        smoothing: 0.9
      },
      overlays: {
        particles: true,
        particleCount: 40,
        particleColor: '#FDE68A',
        particleShape: 'heart',
        particleBurstOnKick: false,
        filmGrain: true,
        lightLeak: true,
        vhsEffect: false
      },
      typography: { fontFamily: 'Righteous', beatBounce: false, uppercase: false }
    })
  },
  {
    id: 'comm_starburst_festival',
    name: 'Supernova Festival Rays',
    author: '@solaris_dj',
    genre: 'EDM / FESTIVAL',
    description:
      'Ultra-dense rotating starburst rays designed for mainstage drops, progressive chords, and euphoric laser transitions.',
    tags: ['edm', 'festival', 'starburst', 'rays', 'cyan', 'magenta', 'supernova', 'drop', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '126–140 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('starburst', {
      aspectRatio: '16:9',
      bars: {
        barCount: 140,
        circleRadius: 128,
        barWidth: 3,
        primaryColor: '#06B6D4',
        secondaryColor: '#EC4899',
        accentColor: '#FFFFFF',
        barCapStyle: 'rounded'
      },
      centerBadge: {
        enabled: true,
        badgeText: 'SOLARIS',
        shape: 'hexagon',
        size: 92,
        borderColor: '#06B6D4',
        glowColor: '#EC4899',
        spinSpeed: 0.85,
        pulseIntensity: 1.35,
        effect: 'rotate_beat'
      },
      overlays: {
        particles: true,
        particleCount: 90,
        particleColor: '#FFFFFF',
        particleShape: 'star',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.7,
        particleBurstStyle: 'neon_streaks'
      },
      runningEdgeLight: {
        enabled: true,
        color: '#06B6D4',
        secondaryColor: '#EC4899',
        speed: 1.25,
        beamCount: 4
      },
      typography: { fontFamily: 'Syne', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_twin_woofers_trunk',
    name: 'Car Audio Twin Subs',
    author: '@trunk_pressure',
    genre: 'BASS / CAR AUDIO',
    description:
      'Dual pounding subwoofer cones with solar flare spikes and triple ribbon sinewaves calibrated for bass-boosted tracks.',
    tags: ['bass', 'car', 'woofer', 'subwoofer', 'dual', 'fire', 'red', 'orange', 'sinewave', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '90–145 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('twin_woofers', {
      aspectRatio: '16:9',
      bars: {
        primaryColor: '#EF4444',
        secondaryColor: '#F59E0B',
        accentColor: '#FFFFFF'
      },
      beatDetection: {
        sensitivity: 1.45,
        bassBoost: 2.9,
        bassShakeStrength: 0.9
      },
      overlays: {
        particles: true,
        particleCount: 60,
        particleColor: '#F59E0B',
        particleShape: 'circle',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.65,
        particleBurstStyle: 'radial_sparks'
      },
      typography: { fontFamily: 'Anton', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_neon_grid_runner',
    name: 'Outrun Vector Grid',
    author: '@retrowave_hq',
    genre: 'CYBERPUNK',
    description:
      '3D perspective neon floor paired with a rotating hexagonal audio core and crisp white/magenta laser streaks.',
    tags: ['cyberpunk', 'outrun', 'grid', '3d', 'hexagon', 'magenta', 'neon', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '100–126 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('neon_grid', {
      aspectRatio: '16:9',
      bars: {
        barCount: 100,
        primaryColor: '#EC4899',
        secondaryColor: '#38BDF8',
        accentColor: '#FFFFFF'
      },
      centerBadge: {
        enabled: true,
        badgeText: 'OUTRUN',
        shape: 'hexagon',
        size: 88,
        borderColor: '#38BDF8',
        glowColor: '#EC4899',
        spinSpeed: 0.4,
        pulseIntensity: 1.25,
        effect: 'beat_pulse'
      },
      overlays: {
        particles: true,
        particleCount: 70,
        particleColor: '#EC4899',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.3,
        particleBurstStyle: 'neon_streaks',
        crtScanlines: true
      },
      typography: { fontFamily: 'Orbitron', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_cube_warp_portal',
    name: 'Hyper-Cube Warp 9:16',
    author: '@hyperframe',
    genre: 'EDM / FESTIVAL',
    description:
      '3D perspective cube warp tunnel accelerated by sub kicks, formatted specifically for vertical Shorts and Reels.',
    tags: ['portal', '3d', 'cubes', 'warp', 'vertical', '9:16', 'shorts', 'blue', 'future'],
    aspectRatio: '9:16',
    bpmHint: '128–150 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('tunnel_portal', {
      aspectRatio: '9:16',
      bars: {
        primaryColor: '#38BDF8',
        secondaryColor: '#6366F1',
        accentColor: '#FFFFFF'
      },
      overlays: {
        particles: true,
        particleCount: 55,
        particleColor: '#38BDF8',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.5,
        particleBurstStyle: 'shock_confetti'
      },
      typography: { fontFamily: 'Orbitron', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_monstercat_dubstep',
    name: 'Sub-Zero Equalizer Bar',
    author: '@eq_architect',
    genre: 'TRAP / 808',
    description:
      'Clean bottom-anchored mirrored spectrum with crisp floating peak caps and stark ice-white & steel-blue contrast.',
    tags: ['equalizer', 'bars', 'monstercat', 'dubstep', 'clean', 'minimal', 'white', 'blue', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '140–174 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('monstercat_bars', {
      aspectRatio: '16:9',
      bars: {
        barCount: 80,
        barWidth: 7,
        primaryColor: '#F8FAFC',
        secondaryColor: '#38BDF8',
        accentColor: '#FF3B00',
        barCapStyle: 'flat',
        symmetric: true
      },
      centerBadge: {
        enabled: false
      },
      overlays: {
        particles: true,
        particleCount: 45,
        particleColor: '#38BDF8',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.15,
        particleBurstStyle: 'shock_confetti',
        vhsEffect: false,
        crtScanlines: false
      },
      typography: { fontFamily: 'JetBrains Mono', beatBounce: true, uppercase: true }
    })
  },
  {
    id: 'comm_neon_box_hearts',
    name: 'Pastel Box Frame Chill',
    author: '@cloud_tape',
    genre: 'LO-FI',
    description:
      'Four-sided inward/outward neon frame equalizer with floating heart particles suited for aesthetic mixes and vocal covers.',
    tags: ['box', 'frame', 'hearts', 'pastel', 'pink', 'aesthetic', 'vocal', '1:1', 'square'],
    aspectRatio: '1:1',
    bpmHint: '80–115 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('neon_box_frame', {
      aspectRatio: '1:1',
      bars: {
        barCount: 92,
        primaryColor: '#F472B6',
        secondaryColor: '#FFFFFF',
        accentColor: '#C084FC'
      },
      overlays: {
        particles: true,
        particleCount: 55,
        particleColor: '#F472B6',
        particleShape: 'heart',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.0,
        particleBurstStyle: 'radial_sparks'
      },
      typography: { fontFamily: 'Plus Jakarta Sans', beatBounce: false, uppercase: false }
    })
  },
  {
    id: 'comm_industrial_mono',
    name: 'Brutalist Mono Deck',
    author: '@zero_signal',
    genre: 'CYBERPUNK',
    description:
      'Stark monochrome white/ash spectrum rings with high-speed signal-orange edge chasers and sharp shockwave bursts.',
    tags: ['minimal', 'monochrome', 'white', 'black', 'orange', 'swiss', 'industrial', 'techno', '16:9'],
    aspectRatio: '16:9',
    bpmHint: '126–142 BPM',
    source: 'community',
    isBuiltIn: true,
    config: buildConfig('avee_classic', {
      aspectRatio: '16:9',
      bars: {
        barCount: 128,
        circleRadius: 132,
        barWidth: 2.5,
        primaryColor: '#FFFFFF',
        secondaryColor: '#A1A1AA',
        accentColor: '#FF3B00',
        barCapStyle: 'flat',
        waveLines: false,
        innerBars: true,
        symmetric: true
      },
      centerBadge: {
        enabled: true,
        badgeText: 'TECHNO',
        shape: 'hexagon',
        size: 86,
        borderColor: '#FFFFFF',
        glowColor: '#FF3B00',
        spinSpeed: 0.4,
        pulseIntensity: 1.28,
        effect: 'shockwave_ring'
      },
      overlays: {
        particles: true,
        particleCount: 50,
        particleColor: '#FFFFFF',
        particleShape: 'cube',
        particleBurstOnKick: true,
        particleBurstIntensity: 1.35,
        particleBurstStyle: 'shock_confetti',
        filmGrain: true,
        vhsEffect: false
      },
      runningEdgeLight: {
        enabled: true,
        color: '#FF3B00',
        secondaryColor: '#FFFFFF',
        speed: 1.15,
        thickness: 3,
        cornerRadius: 0
      },
      typography: { fontFamily: 'JetBrains Mono', beatBounce: true, uppercase: true }
    })
  }
];
