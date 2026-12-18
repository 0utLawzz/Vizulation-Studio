import { SuggestedHitPoint } from '../types/visualizer';

export class BeatDetector {
  private lastBassEnergy = 0;
  private energyHistory: number[] = [];
  private maxHistoryLen = 40;

  /**
   * Scan a real decoded PCM AudioBuffer to auto-detect genuine drops, sub-bass surges,
   * and post-breakdown energy transitions.
   */
  public detectDropsFromAudioBuffer(
    buffer: AudioBuffer,
    maxHits = 18
  ): SuggestedHitPoint[] {
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const sampleRate = buffer.sampleRate;
    const duration = buffer.duration;
    if (!duration || duration < 4) return [];

    // Analyze in 0.25s frames using low-pass filtered bass RMS + fullband RMS
    const frameDuration = 0.25;
    const frameSamples = Math.max(256, Math.floor(sampleRate * frameDuration));
    const totalFrames = Math.floor(ch0.length / frameSamples);
    if (totalFrames < 4) return [];

    const bassSeries = new Float32Array(totalFrames);
    const rmsSeries = new Float32Array(totalFrames);

    // One-pole lowpass filter (~150Hz) across strided samples for ultra-fast scan
    const stride = Math.max(1, Math.floor(sampleRate / 4000)); // ~4kHz scan rate
    const dt = stride / sampleRate;
    const rc = 1 / (2 * Math.PI * 150);
    const alpha = dt / (rc + dt);
    let lpState = 0;

    let maxRms = 0.0001;
    let maxBass = 0.0001;

    for (let f = 0; f < totalFrames; f++) {
      const start = f * frameSamples;
      const end = Math.min(ch0.length, start + frameSamples);
      let sumSq = 0;
      let bassSumSq = 0;
      let count = 0;

      for (let i = start; i < end; i += stride) {
        const s = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        lpState = lpState + alpha * (s - lpState);
        sumSq += s * s;
        bassSumSq += lpState * lpState;
        count++;
      }

      const rms = Math.sqrt(sumSq / Math.max(1, count));
      const bass = Math.sqrt(bassSumSq / Math.max(1, count));
      rmsSeries[f] = rms;
      bassSeries[f] = bass;
      if (rms > maxRms) maxRms = rms;
      if (bass > maxBass) maxBass = bass;
    }

    // Score each frame by combining normalized bass surge + contrast after trailing valley
    const lookbackFrames = Math.min(24, Math.max(6, Math.floor(6 / frameDuration))); // 6s trailing window
    const candidates: Array<{
      time: number;
      score: number;
      bassNorm: number;
      rmsNorm: number;
      contrast: number;
      type: 'drop' | 'transition' | 'kick';
    }> = [];

    for (let f = 2; f < totalFrames - 1; f++) {
      const rmsNorm = rmsSeries[f] / maxRms;
      const bassNorm = bassSeries[f] / maxBass;
      const prevBassNorm = bassSeries[f - 1] / maxBass;

      let prevWindowAvg = 0;
      let count = 0;
      for (let k = Math.max(0, f - lookbackFrames); k < f; k++) {
        prevWindowAvg += (rmsSeries[k] / maxRms + bassSeries[k] / maxBass) * 0.5;
        count++;
      }
      prevWindowAvg /= Math.max(1, count);

      const currCombined = rmsNorm * 0.45 + bassNorm * 0.55;
      const contrast = Math.max(0, currCombined - prevWindowAvg);
      const flux = Math.max(0, bassNorm - prevBassNorm);

      // Weight drops that follow quiet breakdowns highest, plus strong absolute bass impact
      const score = contrast * 1.45 + flux * 0.9 + bassNorm * 0.55;

      if (currCombined > 0.36 && (contrast > 0.1 || flux > 0.12 || bassNorm > 0.72)) {
        const type: 'drop' | 'transition' | 'kick' =
          contrast > 0.18 && bassNorm > 0.6
            ? 'drop'
            : contrast > 0.12
            ? 'transition'
            : 'kick';

        candidates.push({
          time: parseFloat((f * frameDuration).toFixed(2)),
          score,
          bassNorm,
          rmsNorm,
          contrast,
          type
        });
      }
    }

    // Non-maximum suppression with adaptive minimum time separation
    candidates.sort((a, b) => b.score - a.score);
    const minSpacingSec = Math.max(6, Math.min(28, duration / maxHits));
    const selected: typeof candidates = [];

    for (const c of candidates) {
      if (selected.length >= maxHits) break;
      const tooClose = selected.some((s) => Math.abs(s.time - c.time) < minSpacingSec);
      if (!tooClose) {
        selected.push(c);
      }
    }

    selected.sort((a, b) => a.time - b.time);

    if (selected.length === 0) {
      return this.generateSuggestedHits(duration, 128);
    }

    let dropNum = 1;
    return selected.map((item, idx) => {
      const surgePct = Math.round(item.contrast * 200);
      let label = 'PCM Kick Peak';
      if (item.type === 'drop') {
        label = `PCM Drop #${dropNum++}${surgePct > 15 ? ` (+${surgePct}% Surge)` : ''}`;
      } else if (item.type === 'transition') {
        label = `Energy Shift${surgePct > 10 ? ` (+${surgePct}%)` : ''}`;
      } else {
        label = `Sub-Bass Peak (${Math.round(item.bassNorm * 100)}%)`;
      }

      return {
        id: `hit_pcm_${idx}_${Math.round(item.time * 10)}`,
        time: item.time,
        label,
        intensity: parseFloat(Math.min(1, item.bassNorm).toFixed(2)),
        type: item.type,
        confidence: parseFloat(Math.min(0.99, 0.72 + item.score * 0.25).toFixed(2))
      };
    });
  }

  /**
   * Algorithmic BPM-bar hit estimation fallback for un-decoded / synthetic ultra-long demos
   */
  public generateSuggestedHits(
    duration: number,
    bpm = 128,
    existingHits: number[] = []
  ): SuggestedHitPoint[] {
    const hits: SuggestedHitPoint[] = [];

    if (existingHits && existingHits.length > 0) {
      existingHits.forEach((time, index) => {
        if (time <= duration) {
          hits.push({
            id: `hit_existing_${index}_${Math.round(time)}`,
            time: parseFloat(time.toFixed(2)),
            label: `Detected Hit #${index + 1}`,
            intensity: 0.85,
            type: index % 4 === 0 ? 'drop' : 'kick',
            confidence: 0.92
          });
        }
      });
      return hits.sort((a, b) => a.time - b.time);
    }

    const secondsPerBeat = 60 / (bpm || 128);
    const secondsPer16Bars = secondsPerBeat * 64;
    const secondsPer32Bars = secondsPerBeat * 128;

    const firstDrop = Math.min(duration * 0.1, Math.max(15, secondsPer16Bars));
    hits.push({
      id: `hit_drop_1`,
      time: parseFloat(firstDrop.toFixed(1)),
      label: 'Opening Build & Main Drop',
      intensity: 0.95,
      type: 'drop',
      confidence: 0.94
    });

    if (duration > 60) {
      let currentTime = firstDrop + secondsPer32Bars;
      let counter = 2;

      while (currentTime < duration - 15) {
        const isMajorDrop = counter % 3 === 0;
        const isBreakdown = counter % 2 === 0;

        hits.push({
          id: `hit_sugg_${counter}`,
          time: parseFloat(currentTime.toFixed(1)),
          label: isMajorDrop
            ? `Major Drop #${Math.ceil(counter / 3)}`
            : isBreakdown
            ? `Breakdown Transition`
            : `Bass Hook & Kick`,
          intensity: isMajorDrop ? 0.98 : isBreakdown ? 0.75 : 0.85,
          type: isMajorDrop ? 'drop' : isBreakdown ? 'transition' : 'kick',
          confidence: isMajorDrop ? 0.95 : 0.88
        });

        currentTime += isMajorDrop ? secondsPer32Bars * 1.5 : secondsPer32Bars;
        counter++;
      }
    } else {
      const mid = duration * 0.5;
      hits.push({
        id: `hit_short_mid`,
        time: parseFloat(mid.toFixed(1)),
        label: 'Peak Energy Chorus',
        intensity: 0.92,
        type: 'drop',
        confidence: 0.9
      });
    }

    return hits.sort((a, b) => a.time - b.time);
  }

  /**
   * Real-time transient spike detection from AnalyserNode frequency data
   */
  public detectRealTimeTransient(
    freqData: Uint8Array,
    playbackTime: number,
    sensitivity = 1.3
  ): SuggestedHitPoint | null {
    if (!freqData || freqData.length < 16) return null;

    let bassSum = 0;
    const binCount = 12;
    for (let i = 0; i < binCount; i++) {
      bassSum += freqData[i];
    }
    const currentBass = bassSum / (binCount * 255);

    this.energyHistory.push(currentBass);
    if (this.energyHistory.length > this.maxHistoryLen) {
      this.energyHistory.shift();
    }

    const avg =
      this.energyHistory.reduce((acc, v) => acc + v, 0) /
      Math.max(1, this.energyHistory.length);

    const flux = currentBass - this.lastBassEnergy;
    this.lastBassEnergy = currentBass;

    if (currentBass > 0.45 && flux > 0.18 && currentBass > avg * sensitivity) {
      const isBigDrop = currentBass > 0.8 && flux > 0.3;
      return {
        id: `hit_rt_${Date.now()}`,
        time: parseFloat(playbackTime.toFixed(2)),
        label: isBigDrop ? 'Real-Time Peak Drop' : 'Transient Kick Hit',
        intensity: parseFloat(currentBass.toFixed(2)),
        type: isBigDrop ? 'drop' : 'kick',
        confidence: 0.9
      };
    }

    return null;
  }
}
