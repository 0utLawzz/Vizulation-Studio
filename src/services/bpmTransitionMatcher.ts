import { BeatDetectionState, DynamicFontFamily, TransitionEffect } from '../types/visualizer';

export interface BpmTransitionRecommendation {
  effect: TransitionEffect;
  label: string;
  duration: number;
  bpm: number;
  tempoCategory: string;
  reason: string;
}

export const TRANSITION_OPTIONS: { id: TransitionEffect; label: string; tag: string }[] = [
  { id: 'zoom_punch', label: 'Zoom Punch', tag: 'Kinetic' },
  { id: 'flash_strobe', label: 'Flash Strobe', tag: 'Club Hit' },
  { id: 'split_shutter', label: 'Split Shutter', tag: 'Mechanical' },
  { id: 'glitch_cut', label: 'Glitch Cut', tag: 'High Energy' },
  { id: 'radial_iris', label: 'Radial Iris', tag: 'Focus' },
  { id: 'wipe_left', label: 'Wipe Left', tag: 'Slide' },
  { id: 'wipe_right', label: 'Wipe Right', tag: 'Slide' },
  { id: 'crossfade', label: 'Smooth Crossfade', tag: 'Ambient' },
  { id: 'blur_dissolve', label: 'Blur Dissolve', tag: 'Classic' },
  { id: 'none', label: 'Direct Cut (None)', tag: 'Instant' }
];

export const DYNAMIC_FONTS: { id: DynamicFontFamily; label: string; styleTag: string }[] = [
  { id: 'Orbitron', label: 'Orbitron', styleTag: 'Cyber HUD' },
  { id: 'Syne', label: 'Syne Heavy', styleTag: 'Editorial' },
  { id: 'Bebas Neue', label: 'Bebas Neue', styleTag: 'Poster Tall' },
  { id: 'Righteous', label: 'Righteous', styleTag: 'Synth Groove' },
  { id: 'Anton', label: 'Anton', styleTag: 'Impact Bass' },
  { id: 'Outfit', label: 'Outfit', styleTag: 'Geometric' },
  { id: 'Plus Jakarta Sans', label: 'Jakarta Sans', styleTag: 'Modern Clean' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono', styleTag: 'Terminal' },
  { id: 'Cinzel', label: 'Cinzel', styleTag: 'Cinematic' }
];

/**
 * Computes the optimal transition effect and beat-synced duration based on detected BPM.
 */
export function getSuggestedTransitionForBpm(bpm: number): BpmTransitionRecommendation {
  const safeBpm = Math.max(55, Math.min(220, Math.round(bpm || 128)));
  const oneBeatSec = 60 / safeBpm;

  if (safeBpm < 95) {
    // Lo-Fi, Chillhop, Ambient -> 2-beat smooth crossfade
    return {
      effect: 'crossfade',
      label: 'Smooth Crossfade',
      duration: Math.min(1.5, Math.max(0.65, parseFloat((oneBeatSec * 1.5).toFixed(2)))),
      bpm: safeBpm,
      tempoCategory: 'Down-Tempo / Chill',
      reason: 'Gentle 1.5-beat fade locks seamlessly to laid-back grooves.'
    };
  }

  if (safeBpm < 120) {
    // Mid-tempo Melodic, Pop, Hip-Hop -> 1-beat Split Shutter or Radial Iris
    return {
      effect: 'radial_iris',
      label: 'Radial Iris',
      duration: Math.min(1.0, Math.max(0.45, parseFloat(oneBeatSec.toFixed(2)))),
      bpm: safeBpm,
      tempoCategory: 'Mid-Tempo / Groove',
      reason: '1-beat expanding iris tracks vocal chops & snare pockets.'
    };
  }

  if (safeBpm < 134) {
    // Progressive House, Synthwave, EDM (120-133 BPM) -> Kinetic Zoom Punch synced to 1 beat
    return {
      effect: 'zoom_punch',
      label: 'Zoom Punch',
      duration: Math.min(0.75, Math.max(0.38, parseFloat(oneBeatSec.toFixed(2)))),
      bpm: safeBpm,
      tempoCategory: 'House / Synthwave',
      reason: '1-beat kinetic punch lands directly on four-on-the-floor kicks.'
    };
  }

  if (safeBpm < 150) {
    // Trap, Phonk, Dubstep (134-149 BPM) -> Split Shutter or Flash Strobe
    return {
      effect: 'flash_strobe',
      label: 'Flash Strobe',
      duration: Math.min(0.6, Math.max(0.28, parseFloat((oneBeatSec * 0.85).toFixed(2)))),
      bpm: safeBpm,
      tempoCategory: 'Trap / Phonk / Bass',
      reason: 'Sharp transient flash slices right across heavy 808 drops.'
    };
  }

  // Drum & Bass, Hyperpop, Hardstyle (150+ BPM) -> Glitch Cut
  return {
    effect: 'glitch_cut',
    label: 'Glitch Cut',
    duration: Math.min(0.45, Math.max(0.22, parseFloat((oneBeatSec * 0.75).toFixed(2)))),
    bpm: safeBpm,
    tempoCategory: 'DnB / Hyper-Tempo',
    reason: 'Sub-beat digital slice keeps up with rapid high-BPM breaks.'
  };
}

// Pre-allocated buffers for zero-GC synthetic test mode
const synthFreqBuffer = new Uint8Array(512);
const synthTimeBuffer = new Uint8Array(512);

/**
 * Generates a lightweight mathematical audio spectrum and beat pulse aligned to BPM.
 * Allows testing any visualizer template, edge chaser, and transition with ZERO audio/video load!
 */
export function generateSyntheticTestFrame(
  timeSec: number,
  bpm = 128
): {
  freqData: Uint8Array;
  timeData: Uint8Array;
  beatState: BeatDetectionState;
} {
  const safeBpm = Math.max(60, Math.min(200, bpm || 128));
  const beatDuration = 60 / safeBpm;
  const beatPhase = (timeSec % beatDuration) / beatDuration; // 0..1 inside each beat

  // Sharp kick envelope on beat start (0..0.12)
  const kickDecay = Math.exp(-beatPhase * 6.5);
  const isBeat = beatPhase < 0.085;
  const bassEnergy = Math.min(1.0, 0.25 + kickDecay * 0.75);
  const midEnergy = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(timeSec * 3.1));
  const highEnergy = 0.2 + 0.3 * (0.5 + 0.5 * Math.cos(timeSec * 7.4));

  for (let i = 0; i < 512; i++) {
    const ratio = i / 512;
    let val = 0;
    if (ratio < 0.08) {
      // Sub-bass pump
      val = (165 + 90 * kickDecay) * (1 - ratio * 4) + Math.sin(i * 0.4 + timeSec * 12) * 18;
    } else if (ratio < 0.35) {
      // Melodic synth mids wave
      val = (85 + 110 * midEnergy) * (0.65 + 0.35 * Math.sin(ratio * 28 - timeSec * 6));
    } else {
      // Sparkling hi-hats / harmonics
      const hatPulse = Math.exp(-((beatPhase * 2) % 1) * 9);
      val = (40 + 95 * hatPulse * highEnergy) * (0.5 + 0.5 * Math.cos(ratio * 45 + timeSec * 14));
    }
    synthFreqBuffer[i] = Math.max(0, Math.min(255, val));

    // Smooth oscillating time-domain waveform
    const wave =
      Math.sin(i * 0.09 + timeSec * 14) * (35 + 48 * kickDecay) +
      Math.sin(i * 0.23 - timeSec * 9) * (18 * midEnergy);
    synthTimeBuffer[i] = Math.max(0, Math.min(255, Math.round(128 + wave)));
  }

  return {
    freqData: synthFreqBuffer,
    timeData: synthTimeBuffer,
    beatState: {
      isBeat,
      beatIntensity: kickDecay,
      bassEnergy,
      midEnergy,
      highEnergy,
      pulseDecay: kickDecay,
      bpmEstimate: safeBpm,
      isManualHit: false
    }
  };
}
