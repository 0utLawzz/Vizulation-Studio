import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

export interface ExportOptions {
  durationSeconds: number;
  fps: 24 | 30 | 60 | number;
  bitrateBps: number;
  filename: string;
}

export interface OfflineMp4Options {
  startTime: number;
  durationSeconds: number;
  fps: 24 | 30 | 60 | number;
  bitrateBps: number;
  width: number;
  height: number;
  audioBuffer?: AudioBuffer | null;
}

export class VideoExporter {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isExporting = false;
  private cancelRequested = false;
  private startTime = 0;
  private timerId: number | null = null;

  public getIsExporting(): boolean {
    return this.isExporting;
  }

  public cancelExport(): void {
    this.cancelRequested = true;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isExporting = false;
    this.recordedChunks = [];
  }

  /**
   * Detect whether hardware-accelerated WebCodecs H.264 MP4 encoding is available
   */
  public static async isWebCodecsMp4Supported(
    width = 1280,
    height = 720,
    fps = 30
  ): Promise<string | null> {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return null;
    }
    const w = Math.max(2, width & ~1);
    const h = Math.max(2, height & ~1);
    const candidateCodecs = [
      'avc1.4d002a', // H.264 Main Level 4.2
      'avc1.42002a', // H.264 Baseline Level 4.2
      'avc1.640028', // H.264 High Level 4.0
      'avc1.42001f'  // H.264 Baseline Level 3.1
    ];

    for (const codec of candidateCodecs) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width: w,
          height: h,
          framerate: fps,
          bitrate: 8_000_000
        });
        if (res.supported) return codec;
      } catch {
        // Try next codec
      }
    }
    return null;
  }

  /**
   * Faster-than-realtime deterministic frame-by-frame MP4 exporter (H.264 + AAC via WebCodecs & mp4-muxer).
   * Steps canvas simulation timestamps without waiting for wall-clock playback!
   */
  public async exportOfflineMp4(
    canvas: HTMLCanvasElement,
    drawFrameAtTime: (simTimeSec: number) => void,
    options: OfflineMp4Options,
    onProgress: (percent: number, elapsedSim: number, total: number) => void
  ): Promise<Blob> {
    const width = Math.max(2, options.width & ~1);
    const height = Math.max(2, options.height & ~1);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const fps = options.fps || 30;
    const totalFrames = Math.max(1, Math.round(options.durationSeconds * fps));

    const videoCodec = await VideoExporter.isWebCodecsMp4Supported(width, height, fps);
    if (!videoCodec) {
      throw new Error('WebCodecs H.264 VideoEncoder is not supported in this browser.');
    }

    // Check optional AAC AudioEncoder support when audioBuffer is present
    let audioCodecConfig: { codec: 'mp4a.40.2'; numberOfChannels: number; sampleRate: number; bitrate: number } | null = null;
    if (options.audioBuffer && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      const channels = Math.min(2, Math.max(1, options.audioBuffer.numberOfChannels));
      const sr = options.audioBuffer.sampleRate;
      try {
        const aRes = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          numberOfChannels: channels,
          sampleRate: sr,
          bitrate: 192_000
        });
        if (aRes.supported) {
          audioCodecConfig = {
            codec: 'mp4a.40.2',
            numberOfChannels: channels,
            sampleRate: sr,
            bitrate: 192_000
          };
        }
      } catch {
        audioCodecConfig = null;
      }
    }

    this.isExporting = true;
    this.cancelRequested = false;

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width,
        height
      },
      ...(audioCodecConfig
        ? {
            audio: {
              codec: 'aac',
              numberOfChannels: audioCodecConfig.numberOfChannels,
              sampleRate: audioCodecConfig.sampleRate
            }
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset'
    });

    let encoderError: Error | null = null;

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      }
    });

    videoEncoder.configure({
      codec: videoCodec,
      width,
      height,
      bitrate: options.bitrateBps || 8_000_000,
      framerate: fps,
      latencyMode: 'quality'
    });

    let audioEncoder: AudioEncoder | null = null;
    if (audioCodecConfig && options.audioBuffer) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          muxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          console.warn('AAC AudioEncoder error (continuing):', err);
        }
      });
      audioEncoder.configure(audioCodecConfig);
    }

    try {
      // 1. Encode all audio chunks quickly upfront if AAC encoder is ready
      if (audioEncoder && audioCodecConfig && options.audioBuffer) {
        const buf = options.audioBuffer;
        const sr = buf.sampleRate;
        const chCount = audioCodecConfig.numberOfChannels;
        const totalSamplesToEncode = Math.floor(options.durationSeconds * sr);
        const startSample = Math.floor(options.startTime * sr);
        const chunkFrames = 1024;
        const ch0 = buf.getChannelData(0);
        const ch1 = chCount > 1 && buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;

        for (let offset = 0; offset < totalSamplesToEncode; offset += chunkFrames) {
          if (this.cancelRequested) break;
          const count = Math.min(chunkFrames, totalSamplesToEncode - offset);
          const planar = new Float32Array(count * chCount);

          for (let i = 0; i < count; i++) {
            const srcIdx = (startSample + offset + i) % buf.length;
            planar[i] = ch0[srcIdx];
            if (chCount > 1) {
              planar[count + i] = ch1[srcIdx];
            }
          }

          const timestampUs = Math.round((offset / sr) * 1_000_000);
          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: sr,
            numberOfFrames: count,
            numberOfChannels: chCount,
            timestamp: timestampUs,
            data: planar
          });

          audioEncoder.encode(audioData);
          audioData.close();

          if (audioEncoder.encodeQueueSize > 16) {
            await new Promise((r) => setTimeout(r, 4));
          }
        }
      }

      // 2. Render & encode deterministic video frames faster-than-realtime
      const keyFrameInterval = Math.max(15, Math.round(fps * 2));
      const frameDurationUs = Math.round(1_000_000 / fps);

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        if (this.cancelRequested) {
          throw new Error('Export cancelled by user');
        }
        if (encoderError) {
          throw encoderError;
        }

        const simElapsed = frameIdx / fps;
        const simTime = options.startTime + simElapsed;

        // Draw deterministic canvas frame at exact simulation timestamp
        drawFrameAtTime(simTime);

        const timestampUs = Math.round(simElapsed * 1_000_000);
        const frame = new VideoFrame(canvas, {
          timestamp: timestampUs,
          duration: frameDurationUs
        });

        videoEncoder.encode(frame, { keyFrame: frameIdx % keyFrameInterval === 0 });
        frame.close();

        // Backpressure valve + yield to keep UI responsive
        if (videoEncoder.encodeQueueSize > 6) {
          await new Promise((r) => setTimeout(r, 6));
        } else if (frameIdx % 3 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }

        if (frameIdx % 2 === 0 || frameIdx === totalFrames - 1) {
          const pct = Math.min(99, Math.floor(((frameIdx + 1) / totalFrames) * 100));
          onProgress(pct, simElapsed, options.durationSeconds);
        }
      }

      if (this.cancelRequested) {
        throw new Error('Export cancelled by user');
      }

      await videoEncoder.flush();
      if (audioEncoder) {
        await audioEncoder.flush();
      }
      muxer.finalize();

      onProgress(100, options.durationSeconds, options.durationSeconds);
      return new Blob([target.buffer], { type: 'video/mp4' });
    } finally {
      try {
        if (videoEncoder.state !== 'closed') videoEncoder.close();
      } catch {
        // Ignored
      }
      try {
        if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
      } catch {
        // Ignored
      }
      this.isExporting = false;
    }
  }

  /**
   * Real-time MediaRecorder fallback (WebM) when WebCodecs or AudioBuffer isn't used
   */
  public async startExport(
    canvas: HTMLCanvasElement,
    audioStream: MediaStream | null,
    options: ExportOptions,
    onProgress: (percent: number, elapsed: number, total: number) => void
  ): Promise<Blob> {
    this.isExporting = true;
    this.cancelRequested = false;
    this.recordedChunks = [];

    const videoStream = canvas.captureStream(options.fps || 30);

    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream && audioStream.getAudioTracks().length > 0) {
      combinedTracks.push(...audioStream.getAudioTracks());
    }

    const combinedStream = new MediaStream(combinedTracks);

    const mimeTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=h264,opus',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/webm'
    ];

    let selectedMime = 'video/webm';
    for (const mime of mimeTypes) {
      if (MediaRecorder.isTypeSupported(mime)) {
        selectedMime = mime;
        break;
      }
    }

    return new Promise((resolve, reject) => {
      try {
        this.mediaRecorder = new MediaRecorder(combinedStream, {
          mimeType: selectedMime,
          videoBitsPerSecond: options.bitrateBps || 8000000
        });

        this.mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            this.recordedChunks.push(event.data);
          }
        };

        this.mediaRecorder.onerror = (event) => {
          this.isExporting = false;
          if (this.timerId) clearInterval(this.timerId);
          reject(event);
        };

        this.mediaRecorder.onstop = () => {
          this.isExporting = false;
          if (this.timerId) clearInterval(this.timerId);
          const blob = new Blob(this.recordedChunks, { type: selectedMime });
          resolve(blob);
        };

        this.startTime = performance.now();
        this.mediaRecorder.start(250);

        this.timerId = window.setInterval(() => {
          if (!this.isExporting) return;
          const elapsed = (performance.now() - this.startTime) / 1000;
          const percent = Math.min(100, Math.floor((elapsed / options.durationSeconds) * 100));
          onProgress(percent, elapsed, options.durationSeconds);

          if (elapsed >= options.durationSeconds) {
            if (this.timerId) clearInterval(this.timerId);
            this.timerId = null;
            if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
              this.mediaRecorder.stop();
            }
          }
        }, 200);
      } catch (err) {
        this.isExporting = false;
        reject(err);
      }
    });
  }

  public downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  public captureSnapshot(canvas: HTMLCanvasElement, filename: string): void {
    const dataUrl = canvas.toDataURL('image/png', 1.0);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 1000);
  }
}
