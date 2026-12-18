import { BeatDetectionState } from '../types/visualizer';

const MAX_DECODE_BYTES = 260 * 1024 * 1024; // 260 MB browser safety guard

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | AudioBufferSourceNode | null = null;
  private mediaElement: HTMLAudioElement | HTMLVideoElement | null = null;
  private streamDestination: MediaStreamAudioDestinationNode | null = null;
  private gainNode: GainNode | null = null;

  // Live analysis buffers
  private freqData: Uint8Array | null = null;
  private timeData: Uint8Array | null = null;

  // Live beat detection state
  private energyHistory: number[] = [];
  private readonly historySize = 45;
  private lastBeatTime = 0;
  private beatIntervals: number[] = [];
  private currentBpm = 130;
  private pulseEnvelope = 0;

  // Procedural audio buffers cache
  private proceduralBuffers: Map<string, AudioBuffer> = new Map();
  private isProceduralPlaying = false;
  private proceduralStartTime = 0;
  private proceduralPauseOffset = 0;

  // Decoded real PCM AudioBuffer & waveform peak caches
  private decodedBuffers: Map<string, AudioBuffer> = new Map();
  private waveformPeaksCache: Map<string, number[]> = new Map();
  private currentTrackKey: string | null = null;

  // Deterministic offline analysis state (used during faster-than-realtime rendering)
  private offlineEnergyHistory: number[] = [];
  private offlineLastBeatSec = -10;
  private offlinePulseEnvelope = 0;
  private offlineFreqData = new Uint8Array(512);
  private offlinePrevFreq = new Float32Array(512);
  private offlineTimeData = new Uint8Array(512).fill(128);
  private fftReal = new Float32Array(1024);
  private fftImag = new Float32Array(1024);

  constructor() {
    // Lazy initialized on first user interaction to comply with browser autoplay policy
  }

  public async init(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.8;

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1.0;

      this.streamDestination = this.ctx.createMediaStreamDestination();

      const bufferLength = this.analyser.frequencyBinCount;
      this.freqData = new Uint8Array(bufferLength);
      this.timeData = new Uint8Array(bufferLength);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private ensureAudioContextForDecode(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.8;

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1.0;

      this.streamDestination = this.ctx.createMediaStreamDestination();

      const bufferLength = this.analyser.frequencyBinCount;
      this.freqData = new Uint8Array(bufferLength);
      this.timeData = new Uint8Array(bufferLength);
    }
    return this.ctx;
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  public getStreamDestination(): MediaStreamAudioDestinationNode | null {
    return this.streamDestination;
  }

  public setVolume(volume: number): void {
    if (this.gainNode) {
      this.gainNode.gain.value = Math.max(0, Math.min(1, volume));
    }
  }

  public setSmoothing(smoothing: number): void {
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = Math.max(0.1, Math.min(0.95, smoothing));
    }
  }

  /**
   * Connect an HTMLMediaElement (<audio> or <video>)
   */
  public attachMediaElement(element: HTMLAudioElement | HTMLVideoElement): void {
    if (!this.ctx || !this.analyser || !this.gainNode || !this.streamDestination) return;

    this.stopProcedural();

    if (this.mediaElement === element && this.sourceNode) {
      return;
    }

    try {
      this.mediaElement = element;
      this.sourceNode = this.ctx.createMediaElementSource(element);
      this.sourceNode.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.analyser.connect(this.streamDestination);
    } catch {
      // Element already connected or CORS restricted
    }
  }

  /**
   * Play procedural beat preset (Trap 808, Synthwave, EDM, Lo-fi)
   */
  public async playProcedural(presetType: string, loop = true): Promise<void> {
    await this.init();
    if (!this.ctx || !this.analyser || !this.gainNode || !this.streamDestination) return;

    this.stopProcedural();

    let buffer = this.proceduralBuffers.get(presetType);
    if (!buffer) {
      buffer = this.generateProceduralTrack(presetType);
      this.proceduralBuffers.set(presetType, buffer);
    }
    this.decodedBuffers.set(presetType, buffer);
    this.currentTrackKey = presetType;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;

    source.connect(this.gainNode);
    this.gainNode.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.analyser.connect(this.streamDestination);

    const offset = this.proceduralPauseOffset % buffer.duration;
    source.start(0, offset);
    this.proceduralStartTime = this.ctx.currentTime - offset;
    this.sourceNode = source;
    this.isProceduralPlaying = true;
  }

  public pauseProcedural(): void {
    if (this.isProceduralPlaying && this.sourceNode && this.ctx) {
      try {
        (this.sourceNode as AudioBufferSourceNode).stop();
      } catch {
        // Ignored
      }
      this.proceduralPauseOffset = this.ctx.currentTime - this.proceduralStartTime;
      this.isProceduralPlaying = false;
    }
  }

  public stopProcedural(): void {
    if (this.sourceNode && 'stop' in this.sourceNode) {
      try {
        (this.sourceNode as AudioBufferSourceNode).stop();
      } catch {
        // Ignored
      }
    }
    this.isProceduralPlaying = false;
    this.proceduralPauseOffset = 0;
  }

  public getProceduralCurrentTime(): number {
    if (!this.ctx || !this.isProceduralPlaying) return this.proceduralPauseOffset;
    return (this.ctx.currentTime - this.proceduralStartTime) % 30;
  }

  /**
   * Decode an uploaded File into a cached AudioBuffer & waveform peak profile.
   */
  public async decodeAudioFromFile(file: File, trackKey: string): Promise<AudioBuffer | null> {
    if (file.size > MAX_DECODE_BYTES) {
      console.warn(`File exceeds ${MAX_DECODE_BYTES / (1024 * 1024)}MB offline decode cap.`);
      return null;
    }

    try {
      const ctx = this.ensureAudioContextForDecode();
      const arrayBuffer = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      this.decodedBuffers.set(trackKey, decoded);
      this.currentTrackKey = trackKey;
      this.waveformPeaksCache.delete(trackKey);
      return decoded;
    } catch (err) {
      console.warn('Failed to decode audio from uploaded file:', err);
      return null;
    }
  }

  /**
   * Decode an audio/video URL (or procedural preset) into a cached AudioBuffer.
   */
  public async decodeAudioFromUrl(url: string, trackKey: string): Promise<AudioBuffer | null> {
    if (!url) return null;

    if (url.startsWith('procedural_')) {
      const ctx = this.ensureAudioContextForDecode();
      let buf = this.proceduralBuffers.get(url);
      if (!buf && ctx) {
        buf = this.generateProceduralTrack(url);
        this.proceduralBuffers.set(url, buf);
      }
      if (buf) {
        this.decodedBuffers.set(trackKey, buf);
        this.currentTrackKey = trackKey;
        return buf;
      }
      return null;
    }

    const cached = this.decodedBuffers.get(trackKey) || this.decodedBuffers.get(url);
    if (cached) {
      this.currentTrackKey = trackKey;
      return cached;
    }

    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const contentLen = Number(res.headers.get('content-length') || 0);
      if (contentLen > MAX_DECODE_BYTES) {
        console.warn('Remote audio file too large for full PCM decode.');
        return null;
      }

      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_DECODE_BYTES) return null;

      const ctx = this.ensureAudioContextForDecode();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      this.decodedBuffers.set(trackKey, decoded);
      this.decodedBuffers.set(url, decoded);
      this.currentTrackKey = trackKey;
      return decoded;
    } catch (err) {
      console.warn('PCM decode skipped for source:', url, err);
      return null;
    }
  }

  public getDecodedBuffer(trackKey?: string): AudioBuffer | null {
    if (trackKey && this.decodedBuffers.has(trackKey)) {
      return this.decodedBuffers.get(trackKey) || null;
    }
    if (this.currentTrackKey && this.decodedBuffers.has(this.currentTrackKey)) {
      return this.decodedBuffers.get(this.currentTrackKey) || null;
    }
    return null;
  }

  /**
   * Extract normalized PCM amplitude peaks (0.04..1.0) for macro & zoomed timeline rendering
   */
  public extractWaveformPeaks(
    buffer: AudioBuffer,
    bucketCount = 1200,
    cacheKey?: string
  ): number[] {
    const key = cacheKey ? `${cacheKey}_${bucketCount}` : null;
    if (key && this.waveformPeaksCache.has(key)) {
      return this.waveformPeaksCache.get(key)!;
    }

    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const totalSamples = ch0.length;
    const step = Math.max(1, Math.floor(totalSamples / bucketCount));
    const sampleStride = Math.max(1, Math.floor(step / 48));

    const peaks = new Array<number>(bucketCount);
    let maxPeak = 0.0001;

    for (let b = 0; b < bucketCount; b++) {
      const start = Math.floor((b / bucketCount) * totalSamples);
      const end = Math.min(totalSamples, start + step);
      let peak = 0;

      for (let i = start; i < end; i += sampleStride) {
        const s0 = Math.abs(ch0[i]);
        const s1 = ch1 ? Math.abs(ch1[i]) : s0;
        const val = s0 > s1 ? s0 : s1;
        if (val > peak) peak = val;
      }

      peaks[b] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }

    for (let b = 0; b < bucketCount; b++) {
      peaks[b] = Math.max(0.05, Math.min(1, peaks[b] / maxPeak));
    }

    if (key) {
      this.waveformPeaksCache.set(key, peaks);
    }

    return peaks;
  }

  /**
   * Slice a full-resolution peak array into a zoomed sub-range for the Precision Timeline
   */
  public sliceWaveformPeaks(
    peaks: number[],
    startRatio: number,
    endRatio: number,
    targetBars = 140
  ): number[] {
    if (!peaks || peaks.length === 0) return [];
    const safeStart = Math.max(0, Math.min(1, startRatio));
    const safeEnd = Math.max(safeStart + 0.001, Math.min(1, endRatio));

    const startIdx = Math.floor(safeStart * peaks.length);
    const endIdx = Math.min(peaks.length, Math.ceil(safeEnd * peaks.length));
    const span = Math.max(1, endIdx - startIdx);

    const sliced = new Array<number>(targetBars);
    for (let i = 0; i < targetBars; i++) {
      const binStart = startIdx + Math.floor((i / targetBars) * span);
      const binEnd = Math.min(peaks.length, startIdx + Math.max(binStart - startIdx + 1, Math.floor(((i + 1) / targetBars) * span)));
      let maxVal = 0.05;
      for (let j = binStart; j < binEnd; j++) {
        if (peaks[j] > maxVal) maxVal = peaks[j];
      }
      sliced[i] = maxVal;
    }
    return sliced;
  }

  /**
   * Reset offline simulation state before starting an offline faster-than-realtime export
   */
  public resetOfflineAnalysis(): void {
    this.offlineEnergyHistory = [];
    this.offlineLastBeatSec = -10;
    this.offlinePulseEnvelope = 0;
    this.offlineFreqData.fill(0);
    this.offlinePrevFreq.fill(0);
    this.offlineTimeData.fill(128);
  }

  /**
   * Deterministic offline FFT & beat analysis for a specific timestamp inside an AudioBuffer.
   * Powers faster-than-realtime MP4 rendering with zero real-time wait!
   */
  public analyzeOfflineAtTime(
    buffer: AudioBuffer,
    timeSec: number,
    fps: number,
    sensitivity = 1.3,
    bassBoost = 2.0,
    smoothing = 0.82,
    manualBeats: Array<{ time: number; intensity: number }> = [],
    syncMode: 'hybrid' | 'auto_only' | 'manual_only' = 'hybrid',
    nudgeMs = 0,
    subBassThreshold = 0.15,
    decaySpeed = 0.88,
    bpmEstimate = 130
  ): {
    freqData: Uint8Array;
    timeData: Uint8Array;
    beatState: BeatDetectionState;
  } {
    const N = 1024;
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const totalSamples = ch0.length;

    const wrappedTime = timeSec % Math.max(0.01, buffer.duration);
    const centerSample = Math.floor(wrappedTime * buffer.sampleRate);
    const startSample = Math.max(0, centerSample - N / 2);

    // Populate FFT input with Hanning window + timeData
    for (let i = 0; i < N; i++) {
      const idx = (startSample + i) % totalSamples;
      const sample = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      const hann = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
      this.fftReal[i] = sample * hann;
      this.fftImag[i] = 0;

      if (i < 512) {
        const clamped = Math.max(-1, Math.min(1, sample));
        this.offlineTimeData[i] = Math.round(128 + clamped * 127);
      }
    }

    // In-place Cooley-Tukey Radix-2 FFT
    this.computeRadix2FFT(this.fftReal, this.fftImag);

    const smoothClamped = Math.max(0.05, Math.min(0.95, smoothing));
    const binCount = 512;

    for (let i = 0; i < binCount; i++) {
      const re = this.fftReal[i];
      const im = this.fftImag[i];
      const mag = Math.sqrt(re * re + im * im) / (N * 0.25);
      // Convert magnitude to dB-like byte scale (0..255) matching Web Audio AnalyserNode
      const db = mag > 1e-6 ? 20 * Math.log10(mag) : -100;
      const normalized = Math.max(0, Math.min(1, (db + 85) / 70));
      const smoothed =
        this.offlinePrevFreq[i] * smoothClamped + normalized * 255 * (1 - smoothClamped);
      this.offlinePrevFreq[i] = smoothed;
      this.offlineFreqData[i] = Math.max(0, Math.min(255, Math.round(smoothed)));
    }

    const bassEnd = 16;
    const midEnd = 116;

    let bassSum = 0;
    for (let i = 0; i < bassEnd; i++) bassSum += this.offlineFreqData[i];
    const bassEnergy = Math.min(255, (bassSum / bassEnd) * bassBoost) / 255;

    let midSum = 0;
    for (let i = bassEnd; i < midEnd; i++) midSum += this.offlineFreqData[i];
    const midEnergy = midSum / (midEnd - bassEnd) / 255;

    let highSum = 0;
    for (let i = midEnd; i < binCount; i++) highSum += this.offlineFreqData[i];
    const highEnergy = highSum / (binCount - midEnd) / 255;

    this.offlineEnergyHistory.push(bassEnergy);
    if (this.offlineEnergyHistory.length > this.historySize) {
      this.offlineEnergyHistory.shift();
    }

    let avgEnergy = 0;
    for (let i = 0; i < this.offlineEnergyHistory.length; i++) {
      avgEnergy += this.offlineEnergyHistory[i];
    }
    avgEnergy /= Math.max(1, this.offlineEnergyHistory.length);

    let variance = 0;
    for (let i = 0; i < this.offlineEnergyHistory.length; i++) {
      const d = this.offlineEnergyHistory[i] - avgEnergy;
      variance += d * d;
    }
    variance /= Math.max(1, this.offlineEnergyHistory.length);

    const dynamicCoeff = Math.max(1.05, sensitivity * (1 - variance * 0.5));
    const threshold = avgEnergy * dynamicCoeff;

    let isBeat = false;
    let isManualHit = false;
    let beatIntensity = 0;

    const effectiveTime = timeSec + nudgeMs / 1000;
    if (syncMode !== 'auto_only' && manualBeats.length > 0) {
      const hitWindow = 0.055;
      for (const mb of manualBeats) {
        if (Math.abs(effectiveTime - mb.time) < hitWindow && timeSec - this.offlineLastBeatSec > 0.14) {
          isBeat = true;
          isManualHit = true;
          beatIntensity = mb.intensity || 1.0;
          this.offlinePulseEnvelope = beatIntensity;
          this.offlineLastBeatSec = timeSec;
          break;
        }
      }
    }

    if (!isBeat && syncMode !== 'manual_only') {
      if (
        bassEnergy > threshold &&
        bassEnergy > subBassThreshold &&
        timeSec - this.offlineLastBeatSec > 0.18
      ) {
        isBeat = true;
        beatIntensity = Math.min(1.0, (bassEnergy - threshold) / (threshold + 0.001) + 0.3);
        this.offlinePulseEnvelope = 1.0;
        this.offlineLastBeatSec = timeSec;
      }
    }

    if (!isBeat) {
      // Scale decay normalized to 60fps equivalent
      const decayPerStep = Math.pow(Math.max(0.7, Math.min(0.98, decaySpeed)), 60 / Math.max(24, fps));
      this.offlinePulseEnvelope *= decayPerStep;
      if (this.offlinePulseEnvelope < 0.001) this.offlinePulseEnvelope = 0;
    }

    return {
      freqData: this.offlineFreqData,
      timeData: this.offlineTimeData,
      beatState: {
        isBeat,
        beatIntensity: isBeat ? beatIntensity : this.offlinePulseEnvelope,
        bassEnergy,
        midEnergy,
        highEnergy,
        pulseDecay: this.offlinePulseEnvelope,
        bpmEstimate,
        isManualHit
      }
    };
  }

  private computeRadix2FFT(real: Float32Array, imag: Float32Array): void {
    const n = real.length;
    let j = 0;
    for (let i = 1; i < n; i++) {
      let bit = n >> 1;
      while (j & bit) {
        j ^= bit;
        bit >>= 1;
      }
      j ^= bit;
      if (i < j) {
        const tr = real[i];
        real[i] = real[j];
        real[j] = tr;
        const ti = imag[i];
        imag[i] = imag[j];
        imag[j] = ti;
      }
    }

    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wlenRe = Math.cos(ang);
      const wlenIm = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wRe = 1;
        let wIm = 0;
        const half = len >> 1;
        for (let k = 0; k < half; k++) {
          const uRe = real[i + k];
          const uIm = imag[i + k];
          const vRe = real[i + k + half] * wRe - imag[i + k + half] * wIm;
          const vIm = real[i + k + half] * wIm + imag[i + k + half] * wRe;
          real[i + k] = uRe + vRe;
          imag[i + k] = uIm + vIm;
          real[i + k + half] = uRe - vRe;
          imag[i + k + half] = uIm - vIm;
          const nextWRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nextWRe;
        }
      }
    }
  }

  /**
   * Analyzes current live audio frame and runs adaptive beat detection
   */
  public analyze(
    sensitivity = 1.3,
    bassBoost = 2.0,
    smoothing = 0.82,
    playbackTime = 0,
    manualBeats: Array<{ time: number; intensity: number }> = [],
    syncMode: 'hybrid' | 'auto_only' | 'manual_only' = 'hybrid',
    nudgeMs = 0,
    subBassThreshold = 0.15,
    decaySpeed = 0.88
  ): {
    freqData: Uint8Array;
    timeData: Uint8Array;
    beatState: BeatDetectionState;
  } {
    if (!this.analyser || !this.freqData || !this.timeData) {
      const dummyFreq = new Uint8Array(512);
      const dummyTime = new Uint8Array(512).fill(128);
      return {
        freqData: dummyFreq,
        timeData: dummyTime,
        beatState: {
          isBeat: false,
          beatIntensity: 0,
          bassEnergy: 0,
          midEnergy: 0,
          highEnergy: 0,
          pulseDecay: 0,
          bpmEstimate: 130,
          isManualHit: false
        }
      };
    }

    this.analyser.smoothingTimeConstant = smoothing;
    this.analyser.getByteFrequencyData(this.freqData as Uint8Array<ArrayBuffer>);
    this.analyser.getByteTimeDomainData(this.timeData as Uint8Array<ArrayBuffer>);

    const length = this.freqData.length;
    const bassEnd = Math.min(length, 16);
    const midEnd = Math.min(length, 116);

    let bassSum = 0;
    for (let i = 0; i < bassEnd; i++) {
      bassSum += this.freqData[i];
    }
    const rawBassAvg = bassSum / Math.max(1, bassEnd);
    const bassEnergy = Math.min(255, rawBassAvg * bassBoost) / 255;

    let midSum = 0;
    for (let i = bassEnd; i < midEnd; i++) {
      midSum += this.freqData[i];
    }
    const midEnergy = midSum / Math.max(1, midEnd - bassEnd) / 255;

    let highSum = 0;
    for (let i = midEnd; i < length; i++) {
      highSum += this.freqData[i];
    }
    const highEnergy = highSum / Math.max(1, length - midEnd) / 255;

    const instantEnergy = bassEnergy;

    this.energyHistory.push(instantEnergy);
    if (this.energyHistory.length > this.historySize) {
      this.energyHistory.shift();
    }

    let avgEnergy = 0;
    for (let i = 0; i < this.energyHistory.length; i++) {
      avgEnergy += this.energyHistory[i];
    }
    avgEnergy = avgEnergy / Math.max(1, this.energyHistory.length);

    let variance = 0;
    for (let i = 0; i < this.energyHistory.length; i++) {
      const diff = this.energyHistory[i] - avgEnergy;
      variance += diff * diff;
    }
    variance = variance / Math.max(1, this.energyHistory.length);

    const dynamicCoeff = Math.max(1.05, sensitivity * (1 - variance * 0.5));
    const threshold = avgEnergy * dynamicCoeff;

    const now = performance.now();
    let isBeat = false;
    let isManualHit = false;
    let beatIntensity = 0;

    const effectiveTime = playbackTime + nudgeMs / 1000;
    if (syncMode !== 'auto_only' && manualBeats.length > 0) {
      const hitWindow = 0.055;
      for (const mb of manualBeats) {
        const diff = Math.abs(effectiveTime - mb.time);
        if (diff < hitWindow && now - this.lastBeatTime > 140) {
          isBeat = true;
          isManualHit = true;
          beatIntensity = mb.intensity || 1.0;
          this.pulseEnvelope = beatIntensity;
          this.lastBeatTime = now;
          break;
        }
      }
    }

    if (!isBeat && syncMode !== 'manual_only') {
      if (
        instantEnergy > threshold &&
        instantEnergy > subBassThreshold &&
        now - this.lastBeatTime > 180
      ) {
        isBeat = true;
        beatIntensity = Math.min(1.0, (instantEnergy - threshold) / (threshold + 0.001) + 0.3);
        this.pulseEnvelope = 1.0;

        if (this.lastBeatTime > 0) {
          const interval = now - this.lastBeatTime;
          if (interval >= 300 && interval <= 1200) {
            this.beatIntervals.push(interval);
            if (this.beatIntervals.length > 8) this.beatIntervals.shift();

            const avgInterval =
              this.beatIntervals.reduce((a, b) => a + b, 0) / this.beatIntervals.length;
            this.currentBpm = Math.round(60000 / avgInterval);
          }
        }
        this.lastBeatTime = now;
      }
    }

    if (!isBeat) {
      this.pulseEnvelope *= Math.max(0.7, Math.min(0.98, decaySpeed));
      if (this.pulseEnvelope < 0.001) this.pulseEnvelope = 0;
    }

    return {
      freqData: this.freqData,
      timeData: this.timeData,
      beatState: {
        isBeat,
        beatIntensity: isBeat ? beatIntensity : this.pulseEnvelope,
        bassEnergy,
        midEnergy,
        highEnergy,
        pulseDecay: this.pulseEnvelope,
        bpmEstimate: this.currentBpm,
        isManualHit
      }
    };
  }

  /**
   * Procedural music generator using Web Audio API synthesis
   */
  private generateProceduralTrack(type: string): AudioBuffer {
    if (!this.ctx) throw new Error('AudioContext not ready');

    const sampleRate = this.ctx.sampleRate;
    const duration = 30;
    const totalSamples = sampleRate * duration;
    const buffer = this.ctx.createBuffer(2, totalSamples, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    const bpm = type === 'procedural_trap' ? 140 : type === 'procedural_lofi' ? 84 : 128;
    const beatDuration = 60 / bpm;
    const beatSamples = Math.floor(sampleRate * beatDuration);

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const beatProgress = (i % beatSamples) / beatSamples;
      const beatIndex = Math.floor(i / beatSamples);

      let sampleL = 0;
      let sampleR = 0;

      if (type === 'procedural_trap') {
        const isKickBeat = beatIndex % 4 === 0 || (beatIndex % 8 === 2 && beatProgress < 0.2);
        if (isKickBeat) {
          const decay = Math.exp(-beatProgress * 7);
          const freq = 120 * Math.exp(-beatProgress * 15) + 38;
          const kick = Math.sin(2 * Math.PI * freq * (beatProgress * beatDuration)) * decay;
          sampleL += kick * 0.9;
          sampleR += kick * 0.9;
        }

        if (beatIndex % 2 === 1 && beatProgress < 0.3) {
          const snareEnv = Math.exp(-beatProgress * 25);
          const noise = (Math.random() * 2 - 1) * snareEnv;
          const tone = Math.sin(2 * Math.PI * 220 * t) * snareEnv * 0.4;
          sampleL += (noise * 0.5 + tone) * 0.7;
          sampleR += (noise * 0.5 + tone) * 0.7;
        }

        const hatSub = Math.floor(beatProgress * 4);
        const hatSubProg = (beatProgress * 4) % 1;
        if (hatSubProg < 0.2) {
          const hatEnv = Math.exp(-hatSubProg * 35);
          const hatNoise = (Math.random() * 2 - 1) * hatEnv * 0.22;
          sampleL += hatNoise * (hatSub % 2 === 0 ? 0.9 : 0.6);
          sampleR += hatNoise * (hatSub % 2 === 1 ? 0.9 : 0.6);
        }

        const chordNotes = [174.61, 207.65, 261.63, 311.13];
        const noteIndex = Math.floor((beatIndex % 8) / 2);
        const noteFreq = chordNotes[noteIndex % chordNotes.length];
        const synthEnv = Math.exp(-beatProgress * 3.5);
        const lead = Math.sin(2 * Math.PI * noteFreq * t) * 0.25 * synthEnv;
        sampleL += lead * 0.4;
        sampleR += lead * 0.6;
      } else if (type === 'procedural_synth') {
        const kickEnv = Math.exp(-beatProgress * 9);
        const kickFreq = 140 * Math.exp(-beatProgress * 18) + 45;
        const kick = Math.sin(2 * Math.PI * kickFreq * (beatProgress * beatDuration)) * kickEnv * 0.85;
        sampleL += kick;
        sampleR += kick;

        const bassSub = Math.floor(beatProgress * 4);
        const bassSubProg = (beatProgress * 4) % 1;
        if (bassSub === 1 || bassSub === 3) {
          const bassEnv = Math.exp(-bassSubProg * 6);
          const bassFreq = 65.41;
          const saw = (2 * ((bassFreq * t) % 1) - 1) * bassEnv * 0.35;
          sampleL += saw;
          sampleR += saw;
        }

        const arpScale = [261.63, 329.63, 392.0, 523.25];
        const arpStep = Math.floor(beatProgress * 4);
        const arpFreq = arpScale[arpStep % arpScale.length];
        const arpEnv = Math.exp(-((beatProgress * 4) % 1) * 8);
        const arpWave = Math.sin(2 * Math.PI * arpFreq * t) * arpEnv * 0.2;
        sampleL += arpWave * 0.7;
        sampleR += arpWave * 0.3;
      } else if (type === 'procedural_edm') {
        const kickEnv = Math.exp(-beatProgress * 8);
        const kickFreq = 160 * Math.exp(-beatProgress * 15) + 48;
        const kick = Math.sin(2 * Math.PI * kickFreq * (beatProgress * beatDuration)) * kickEnv * 0.95;
        sampleL += kick;
        sampleR += kick;

        if (beatProgress < 0.5) {
          const leadEnv = Math.exp(-beatProgress * 4);
          const chords = [440, 554.37, 659.25];
          let chordSum = 0;
          for (const f of chords) {
            chordSum += Math.sin(2 * Math.PI * f * t);
          }
          sampleL += chordSum * 0.1 * leadEnv;
          sampleR += chordSum * 0.1 * leadEnv;
        }
      } else {
        const vinylNoise = (Math.random() * 2 - 1) * 0.03;
        sampleL += vinylNoise;
        sampleR += vinylNoise;

        if (beatIndex % 2 === 0 && beatProgress < 0.4) {
          const kickEnv = Math.exp(-beatProgress * 6);
          const kickFreq = 90 * Math.exp(-beatProgress * 12) + 40;
          const kick = Math.sin(2 * Math.PI * kickFreq * (beatProgress * beatDuration)) * kickEnv * 0.65;
          sampleL += kick;
          sampleR += kick;
        }

        const lofiChord = [220, 277.18, 329.63, 392];
        let epSum = 0;
        for (const f of lofiChord) {
          epSum += Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t);
        }
        sampleL += epSum * 0.05;
        sampleR += epSum * 0.05;
      }

      left[i] = Math.max(-0.95, Math.min(0.95, sampleL));
      right[i] = Math.max(-0.95, Math.min(0.95, sampleR));
    }

    return buffer;
  }
}
