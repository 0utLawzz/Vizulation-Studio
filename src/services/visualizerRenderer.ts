import { VisualizerConfig, BeatDetectionState, CustomOverlayItem, TransitionEffect } from '../types/visualizer';
import { LongRangeWaves } from './longRangeWaves';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  baseSize: number;
  alpha: number;
  color: string;
}

export interface BurstParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  rotSpeed: number;
}

export class VisualizerRenderer {
  private particles: Particle[] = [];
  private burstParticles: BurstParticle[] = [];
  private burstCooldown = 0;
  private lastTime = performance.now();
  private spinAngle = 0;
  private badgeSpinAngle = 0;
  private badgeKickVelocity = 0;
  private badgeShockwaves: Array<{ scale: number; alpha: number }> = [];
  private longRangeWaves = new LongRangeWaves();
  private peakBars: number[] = [];
  private noiseCanvas: HTMLCanvasElement | null = null;
  private noiseCtx: CanvasRenderingContext2D | null = null;
  private overlayImagesCache: Map<string, HTMLImageElement> = new Map();

  // Transition Engine
  private transitionSnapshot: HTMLCanvasElement | null = null;
  private transitionSnapshotCtx: CanvasRenderingContext2D | null = null;
  private isTransitioning = false;
  private transitionStartTime = 0;
  private transitionDuration = 0.6;
  private transitionEffect: TransitionEffect = 'blur_dissolve';

  // Smooth Beat Reactive Physics & Damped Harmonic Springs
  private smoothBeatPulse = 0;
  private smoothBassEnergy = 0;
  private smoothMidEnergy = 0;
  private smoothHighEnergy = 0;
  private cameraRecoilPos = { x: 0, y: 0 };
  private cameraRecoilVel = { x: 0, y: 0 };
  private cameraZoomPos = 0;
  private cameraZoomVel = 0;
  private smoothedBars = new Float32Array(512);

  // Running Glow Corner Edge Chaser
  private runningEdgeProgress = 0;

  // 3D Portal Warp Cubes (Tunnel Portal Template)
  private warpCubes: { x: number; y: number; z: number; size: number; alpha: number; rot: number }[] = [];

  constructor() {
    this.initNoiseCanvas();
    this.initWarpCubes(80);
  }

  private initWarpCubes(count = 80): void {
    this.warpCubes = [];
    for (let i = 0; i < count; i++) {
      this.warpCubes.push({
        x: (Math.random() - 0.5) * 1200,
        y: (Math.random() - 0.5) * 800,
        z: Math.random() * 900 + 40,
        size: Math.random() * 16 + 10,
        alpha: Math.random() * 0.7 + 0.3,
        rot: Math.random() * Math.PI * 2
      });
    }
  }

  private initNoiseCanvas(): void {
    try {
      this.noiseCanvas = document.createElement('canvas');
      this.noiseCanvas.width = 256;
      this.noiseCanvas.height = 256;
      this.noiseCtx = this.noiseCanvas.getContext('2d');
      if (this.noiseCtx) {
        const imgData = this.noiseCtx.createImageData(256, 256);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const val = Math.random() * 255;
          data[i] = val;
          data[i + 1] = val;
          data[i + 2] = val;
          data[i + 3] = 25; // light grain
        }
        this.noiseCtx.putImageData(imgData, 0, 0);
      }
    } catch {
      // Noise fallback
    }
  }

  public initParticles(count: number, width: number, height: number, color: string): void {
    this.particles = [];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -Math.random() * 1.5 - 0.2, // gentle upward drift
        size: Math.random() * 2.5 + 1,
        baseSize: Math.random() * 2.5 + 1,
        alpha: Math.random() * 0.7 + 0.3,
        color
      });
    }
  }

  private getOrLoadOverlayImage(url: string): HTMLImageElement | null {
    if (!url) return null;
    let img = this.overlayImagesCache.get(url);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      this.overlayImagesCache.set(url, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  /**
   * Captures the current canvas frame and initiates a transition (fade, blur, wipe, iris, glitch)
   */
  public triggerTransition(
    currentCanvas: HTMLCanvasElement,
    effect: TransitionEffect = 'blur_dissolve',
    durationSeconds = 0.6
  ): void {
    if (effect === 'none' || durationSeconds <= 0) return;

    if (!this.transitionSnapshot) {
      this.transitionSnapshot = document.createElement('canvas');
    }
    this.transitionSnapshot.width = currentCanvas.width;
    this.transitionSnapshot.height = currentCanvas.height;
    this.transitionSnapshotCtx = this.transitionSnapshot.getContext('2d');
    if (this.transitionSnapshotCtx) {
      this.transitionSnapshotCtx.clearRect(0, 0, currentCanvas.width, currentCanvas.height);
      this.transitionSnapshotCtx.drawImage(currentCanvas, 0, 0);
    }

    this.isTransitioning = true;
    this.transitionStartTime = performance.now();
    this.transitionDuration = durationSeconds;
    this.transitionEffect = effect;
  }

  private getGlowMode(config: VisualizerConfig): 'off' | 'fast_halo' | 'studio_bloom' {
    if (config.preview?.glowMode) {
      return config.preview.glowMode;
    }
    if (config.preview?.reduceGlowOnLowRes !== false && config.preview?.resolution === '480p') {
      return 'fast_halo';
    }
    return 'fast_halo';
  }

  private isBlurDisabled(config: VisualizerConfig): boolean {
    return config.preview?.disableBlur !== false || Boolean(config.preview?.zeroLoadTestMode);
  }

  private getStageFont(config: VisualizerConfig): string {
    return config.typography?.fontFamily || 'Orbitron';
  }

  /**
   * Main render loop for the visualizer
   */
  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState,
    bgMedia: HTMLImageElement | HTMLVideoElement | null,
    logoImage: HTMLImageElement | null,
    playbackTime: number,
    isDraggingElement?: string | null,
    fixedDt?: number
  ): void {
    const now = performance.now();
    const dt = fixedDt !== undefined ? fixedDt : Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    // Movement fluidity multiplier (0.1 snappy to 0.98 liquid)
    const fluidity = Math.max(0.1, Math.min(0.98, config.beatDetection.movementSmoothing ?? 0.78));

    // Instant attack on beat kick
    if (beatState.isBeat) {
      this.smoothBeatPulse = Math.max(this.smoothBeatPulse, beatState.beatIntensity || 1.0);

      // Center badge kick impulse & shockwave spawn
      const badgeEffect = config.centerBadge.effect || 'rotate_beat';
      if (badgeEffect === 'beat_spin_kick' || badgeEffect === 'rotate_beat') {
        this.badgeKickVelocity = Math.min(12, this.badgeKickVelocity + (beatState.beatIntensity || 1.0) * 6.5);
      }
      if (
        badgeEffect === 'beat_pulse' ||
        badgeEffect === 'rotate_beat' ||
        badgeEffect === 'shockwave_ring' ||
        badgeEffect === 'beat_spin_kick'
      ) {
        this.badgeShockwaves.push({ scale: 1.0, alpha: 0.75 });
        if (this.badgeShockwaves.length > 4) this.badgeShockwaves.shift();
      }

      // Organic harmonic recoil impulse for camera bounce
      const kickImpulse = (beatState.beatIntensity || 1.0) * 14 * (config.beatDetection.bassShakeStrength || 0.6);
      const angle = (playbackTime * 7.3 + this.spinAngle * 3.1) % (Math.PI * 2);
      this.cameraRecoilVel.x += Math.cos(angle) * kickImpulse;
      this.cameraRecoilVel.y += Math.sin(angle) * kickImpulse;
      this.cameraZoomVel += (beatState.beatIntensity || 1.0) * 0.045;
    }

    // Buttery exponential decay of pulse envelope
    const pulseDecayRate = Math.exp(-dt * (14 * (1.05 - fluidity)));
    this.smoothBeatPulse *= pulseDecayRate;
    if (this.smoothBeatPulse < 0.001) this.smoothBeatPulse = 0;

    // Smooth continuous frequency energy bands
    const energyLerp = Math.min(1.0, dt * (20 * (1.05 - fluidity)));
    this.smoothBassEnergy += (beatState.bassEnergy - this.smoothBassEnergy) * energyLerp;
    this.smoothMidEnergy += (beatState.midEnergy - this.smoothMidEnergy) * energyLerp;
    this.smoothHighEnergy += (beatState.highEnergy - this.smoothHighEnergy) * energyLerp;

    // Damped harmonic spring physics for camera recoil & shake
    const springK = 220;
    const dampingC = 16;
    this.cameraRecoilPos.x += this.cameraRecoilVel.x * dt;
    this.cameraRecoilVel.x += (-springK * this.cameraRecoilPos.x - dampingC * this.cameraRecoilVel.x) * dt;
    this.cameraRecoilPos.y += this.cameraRecoilVel.y * dt;
    this.cameraRecoilVel.y += (-springK * this.cameraRecoilPos.y - dampingC * this.cameraRecoilVel.y) * dt;

    // Smooth camera zoom bounce
    this.cameraZoomPos += this.cameraZoomVel * dt;
    this.cameraZoomVel += (-springK * this.cameraZoomPos - dampingC * this.cameraZoomVel) * dt;

    // Compute liquid smoothed frequency spectrum buffer
    const smoothFreq = this.computeSmoothedFrequencies(freqData, dt, fluidity);

    // Composite effective beat detection state with buttery organic physics
    const smoothBeatState: BeatDetectionState = {
      isBeat: beatState.isBeat,
      beatIntensity: Math.max(beatState.beatIntensity, this.smoothBeatPulse),
      bassEnergy: this.smoothBassEnergy,
      midEnergy: this.smoothMidEnergy,
      highEnergy: this.smoothHighEnergy,
      pulseDecay: this.smoothBeatPulse,
      bpmEstimate: beatState.bpmEstimate,
      isManualHit: beatState.isManualHit
    };

    // Apply spin speed with gentle rhythm surge
    this.spinAngle += (config.centerBadge.spinSpeed || 0.2) * dt * (1 + smoothBeatState.pulseDecay * 1.8);

    // Advance center badge rotation + shockwave rings deterministically with dt
    const badgeEffect = config.centerBadge.effect || 'rotate_beat';
    const baseSpin = config.centerBadge.spinSpeed ?? 0.45;
    if (badgeEffect === 'rotate') {
      this.badgeSpinAngle += Math.max(0.25, baseSpin) * 1.4 * dt;
    } else if (badgeEffect === 'rotate_beat') {
      this.badgeSpinAngle += Math.max(0.2, baseSpin) * dt * (1 + smoothBeatState.pulseDecay * 2.4) + this.badgeKickVelocity * 0.18 * dt;
    } else if (badgeEffect === 'beat_spin_kick') {
      this.badgeSpinAngle += (baseSpin * 0.35 + this.badgeKickVelocity * 0.9) * dt;
    }
    this.badgeKickVelocity *= Math.exp(-dt * 6.5);
    if (this.badgeKickVelocity < 0.01) this.badgeKickVelocity = 0;

    for (let i = this.badgeShockwaves.length - 1; i >= 0; i--) {
      this.badgeShockwaves[i].scale += dt * (badgeEffect === 'shockwave_ring' ? 1.85 : 1.4);
      this.badgeShockwaves[i].alpha -= dt * 1.35;
      if (this.badgeShockwaves[i].alpha <= 0.01) {
        this.badgeShockwaves.splice(i, 1);
      }
    }

    // CRITICAL FIX: Always clear the entire untransformed canvas before applying camera recoil/zoom
    // Prevents edge smearing & double-text ghosting seen during camera shake!
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, width, height);

    ctx.save();

    // Center camera zoom bounce
    const zoomScale = 1.0 + Math.max(-0.04, Math.min(0.12, this.cameraZoomPos));
    if (Math.abs(zoomScale - 1.0) > 0.001) {
      ctx.translate(width / 2, height / 2);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-width / 2, -height / 2);
    }

    // Camera shake / recoil translation
    ctx.translate(this.cameraRecoilPos.x, this.cameraRecoilPos.y);

    // Cooldown & beat-drop particle burst emission
    this.burstCooldown = Math.max(0, this.burstCooldown - dt);
    const vizCenterX = (config.layout.visualizerPos.x / 100) * width;
    const vizCenterY = (config.layout.visualizerPos.y / 100) * height;

    if (
      config.overlays.particles &&
      config.overlays.particleBurstOnKick &&
      (beatState.isBeat ||
        (beatState.beatIntensity > 0.78 && beatState.bassEnergy > 0.72 && this.burstCooldown <= 0))
    ) {
      this.spawnBeatDropBurst(width, height, vizCenterX, vizCenterY, config, beatState);
      this.burstCooldown = 0.14;
    }

    // 1. Render Background Layer (With Smart Social Media Aspect Ratio Framing)
    this.renderBackground(ctx, width, height, config, smoothBeatState, bgMedia);

    // Full-stage ripples are independent of the old badge effect, behind all bars and text.
    this.longRangeWaves.step(dt, beatState.isBeat, beatState.beatIntensity,
      vizCenterX / width, vizCenterY / height, {
        enabled: config.overlays.longRangeWaves,
        reach: config.overlays.longRangeWaveReach,
        duration: config.overlays.longRangeWaveDuration,
        intensity: config.overlays.longRangeWaveIntensity
      });
    this.renderLongRangeWaves(ctx, width, height, config);

    // 2. Render Floating Particle Sparks & Beat-Drop Radial Bursts
    if (config.overlays.particles || this.burstParticles.length > 0) {
      this.renderParticles(ctx, width, height, config, smoothBeatState, dt);
    }

    // 3. Render Visualizer Bars & Core Rings (with smooth frequency data)

    const hasBuiltInCenter = ['cyber_horizon', 'neon_box_frame', 'tunnel_portal', 'twin_woofers'].includes(config.template);

    this.renderVisualizer(
      ctx,
      width,
      height,
      vizCenterX,
      vizCenterY,
      config,
      smoothFreq,
      timeData,
      smoothBeatState,
      playbackTime
    );

    // 4. Render Center Badge / Logo (for templates with floating center badges)
    if (config.centerBadge.enabled && !hasBuiltInCenter) {
      this.renderCenterBadge(
        ctx,
        vizCenterX,
        vizCenterY,
        config,
        smoothBeatState,
        logoImage
      );
    }

    // 5. Render Track Info & Artist Badge (cyber_horizon has built-in typography)
    if (config.template !== 'cyber_horizon') {
      this.renderTrackInfo(ctx, width, height, config, playbackTime, smoothBeatState);
    }

    // 6. Render Custom Layered Graphic & Text Overlays
    if (config.customOverlays && config.customOverlays.length > 0) {
      this.renderCustomOverlays(ctx, width, height, config, smoothBeatState, playbackTime);
    }

    // 7. Render Built-in Aesthetic Overlays (Film Grain, VHS, Scanlines, Light Leaks)
    this.renderOverlays(ctx, width, height, config, smoothBeatState, playbackTime);

    // 8. Running Glow Light over Corner Frame Edges
    if (config.runningEdgeLight && config.runningEdgeLight.enabled) {
      this.renderRunningEdgeGlow(ctx, width, height, config, smoothBeatState, dt);
    }

    // 9. Mobile Safe Zone Guides in 9:16 vertical mode (if enabled)
    if (config.aspectRatio === '9:16' && config.overlays.mobileSafeGuides) {
      this.renderMobileSafeZones(ctx, width, height);
    }

    // 10. Render Layout Drag Guides if user is dragging an element
    if (isDraggingElement) {
      this.renderDragGuides(ctx, width, height, config, isDraggingElement);
    }

    // 11. Transition Engine Blend Pass (kinetic zoom_punch, flash_strobe, split_shutter, crossfade, iris, glitch)
    if (this.isTransitioning && this.transitionSnapshot) {
      const elapsed = (now - this.transitionStartTime) / 1000;
      const progress = Math.min(1.0, elapsed / Math.max(0.05, this.transitionDuration));
      if (progress >= 1.0) {
        this.isTransitioning = false;
      } else {
        this.applyTransitionBlend(
          ctx,
          width,
          height,
          progress,
          this.transitionEffect,
          this.transitionSnapshot,
          config
        );
      }
    }

    ctx.restore();
  }

  /**
   * Blends the previous canvas snapshot during transition with zero-lag kinetic passes
   */
  private applyTransitionBlend(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number,
    effect: TransitionEffect,
    snapshot: HTMLCanvasElement,
    config: VisualizerConfig
  ): void {
    const glowMode = this.getGlowMode(config);
    const disableBlur = this.isBlurDisabled(config);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    switch (effect) {
      case 'crossfade': {
        ctx.globalAlpha = Math.max(0, 1.0 - progress);
        ctx.drawImage(snapshot, 0, 0, width, height);
        break;
      }

      case 'blur_dissolve': {
        if (!disableBlur) {
          const blurAmount = Math.sin(progress * Math.PI) * 14;
          if (blurAmount > 0.5) {
            ctx.filter = `blur(${blurAmount.toFixed(1)}px)`;
          }
        } else {
          // Ultra-fast scale + alpha cross-dissolve when blur is disabled
          const scale = 1.0 + progress * 0.06;
          ctx.translate(width / 2, height / 2);
          ctx.scale(scale, scale);
          ctx.translate(-width / 2, -height / 2);
        }
        ctx.globalAlpha = Math.max(0, 1.0 - progress * 1.15);
        ctx.drawImage(snapshot, 0, 0, width, height);
        ctx.filter = 'none';
        break;
      }

      case 'zoom_punch': {
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const snapScale = 1.0 + easeOut * 0.35;
        ctx.globalAlpha = Math.max(0, 1.0 - easeOut);
        ctx.translate(width / 2, height / 2);
        ctx.scale(snapScale, snapScale);
        ctx.translate(-width / 2, -height / 2);
        ctx.drawImage(snapshot, 0, 0, width, height);

        // Crisp kinetic ring shockwave
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.strokeStyle = config.bars.primaryColor || '#ff3e00';
        ctx.lineWidth = Math.max(1.5, (1 - easeOut) * 6);
        ctx.globalAlpha = (1 - easeOut) * 0.65;
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, Math.max(width, height) * 0.55 * easeOut, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'flash_strobe': {
        if (progress < 0.32) {
          const localP = progress / 0.32;
          ctx.globalAlpha = 1.0 - localP;
          ctx.drawImage(snapshot, 0, 0, width, height);
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = Math.sin(localP * Math.PI) * 0.65;
          ctx.fillRect(0, 0, width, height);
        } else {
          const fade = Math.max(0, 1.0 - (progress - 0.32) / 0.68);
          ctx.fillStyle = config.bars.primaryColor || '#ff3e00';
          ctx.globalAlpha = fade * 0.25;
          ctx.fillRect(0, 0, width, height);
        }
        break;
      }

      case 'split_shutter': {
        const ease = progress * progress * (3 - 2 * progress);
        const halfW = width / 2;
        const offset = ease * halfW;

        // Left half sliding left
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, Math.max(0, halfW - offset), height);
        ctx.clip();
        ctx.drawImage(snapshot, -offset, 0, width, height);
        ctx.restore();

        // Right half sliding right
        ctx.save();
        ctx.beginPath();
        ctx.rect(halfW + offset, 0, Math.max(0, halfW - offset), height);
        ctx.clip();
        ctx.drawImage(snapshot, offset, 0, width, height);
        ctx.restore();

        // Laser seam edges
        ctx.strokeStyle = config.bars.accentColor || '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 1 - ease;
        ctx.beginPath();
        ctx.moveTo(halfW - offset, 0);
        ctx.lineTo(halfW - offset, height);
        ctx.moveTo(halfW + offset, 0);
        ctx.lineTo(halfW + offset, height);
        ctx.stroke();
        break;
      }

      case 'wipe_left': {
        const cutX = width * (1.0 - progress);
        ctx.beginPath();
        ctx.rect(0, 0, cutX, height);
        ctx.clip();
        ctx.drawImage(snapshot, 0, 0, width, height);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        if (glowMode === 'studio_bloom') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#f43f5e';
        }
        ctx.beginPath();
        ctx.moveTo(cutX, 0);
        ctx.lineTo(cutX, height);
        ctx.stroke();
        break;
      }

      case 'wipe_right': {
        const cutX = width * progress;
        ctx.beginPath();
        ctx.rect(cutX, 0, width - cutX, height);
        ctx.clip();
        ctx.drawImage(snapshot, 0, 0, width, height);

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        if (glowMode === 'studio_bloom') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#38bdf8';
        }
        ctx.beginPath();
        ctx.moveTo(cutX, 0);
        ctx.lineTo(cutX, height);
        ctx.stroke();
        break;
      }

      case 'radial_iris': {
        const maxR = Math.hypot(width, height) * 0.65;
        const r = progress * maxR;

        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2, true);
        ctx.clip();
        ctx.drawImage(snapshot, 0, 0, width, height);

        ctx.strokeStyle = config.bars.primaryColor || '#f43f5e';
        ctx.lineWidth = 3;
        if (glowMode === 'studio_bloom') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#f43f5e';
        }
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'glitch_cut': {
        const slices = 10;
        const sliceH = height / slices;
        const fade = Math.max(0, 1.0 - progress);
        ctx.globalAlpha = fade;

        for (let i = 0; i < slices; i++) {
          const jitter = Math.sin(i * 17.3 + progress * 40) * fade * 65;
          ctx.drawImage(
            snapshot,
            0,
            i * sliceH,
            width,
            sliceH,
            jitter,
            i * sliceH,
            width,
            sliceH
          );
        }
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }

  private renderLongRangeWaves(
    ctx: CanvasRenderingContext2D, width: number, height: number, config: VisualizerConfig
  ): void {
    const rings = this.longRangeWaves.rings(width, height);
    if (!rings.length) return;
    ctx.save();
    ctx.strokeStyle = config.centerBadge.glowColor || config.bars.primaryColor;
    ctx.globalCompositeOperation = 'screen';
    for (const ring of rings) {
      // Layered strokes provide a soft halo without expensive per-frame shadow blur.
      for (const [widthMultiplier, opacity] of [[5, 0.08], [2.5, 0.16], [1, 0.56]]) {
        ctx.globalAlpha = ring.alpha * opacity;
        ctx.lineWidth = ring.width * widthMultiplier;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Intelligently renders background to adapt perfectly to 16:9, 9:16, 1:1, or 4:5.
   * Zero-load mode & disableBlur skip expensive per-frame Gaussian blurs to sustain smooth 60 FPS!
   */
  private renderBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    bgMedia: HTMLImageElement | HTMLVideoElement | null
  ): void {
    const glowMode = this.getGlowMode(config);
    const disableBlur = this.isBlurDisabled(config);
    const isZeroLoad = Boolean(config.preview?.zeroLoadTestMode);

    ctx.save();

    // Bass zoom factor
    const zoomScale = 1.0 + beatState.pulseDecay * ((config.background.bassZoom || 1.15) - 1.0);

    ctx.translate(width / 2, height / 2);
    ctx.scale(zoomScale, zoomScale);
    ctx.translate(-width / 2, -height / 2);

    const hasMedia =
      !isZeroLoad &&
      bgMedia &&
      (bgMedia instanceof HTMLImageElement ? bgMedia.complete && bgMedia.naturalWidth > 0 : bgMedia.readyState >= 2);

    if (hasMedia && bgMedia) {
      const mediaW = bgMedia instanceof HTMLImageElement ? bgMedia.naturalWidth : (bgMedia as HTMLVideoElement).videoWidth;
      const mediaH = bgMedia instanceof HTMLImageElement ? bgMedia.naturalHeight : (bgMedia as HTMLVideoElement).videoHeight;
      const mediaAspect = mediaW / Math.max(1, mediaH);
      const canvasAspect = width / Math.max(1, height);

      const framing = config.framingMode || 'fit_blur';

      if (framing === 'fit_blur' && Math.abs(mediaAspect - canvasAspect) > 0.08) {
        // --- PASS 1: Fast Ambience Wing Fill (No heavy per-frame blur filter unless blur explicitly enabled) ---
        const coverScale = Math.max(width / mediaW, height / mediaH) * 1.15;
        const coverW = mediaW * coverScale;
        const coverH = mediaH * coverScale;
        const coverX = (width - coverW) / 2;
        const coverY = (height - coverH) / 2;

        ctx.save();
        if (!disableBlur) {
          ctx.filter = 'blur(18px) brightness(0.55)';
          ctx.drawImage(bgMedia, coverX, coverY, coverW, coverH);
          ctx.filter = 'none';
        } else {
          ctx.globalAlpha = 0.24;
          ctx.drawImage(bgMedia, coverX, coverY, coverW, coverH);
        }
        ctx.restore();

        // --- PASS 2: Sharp Centered Video Frame ---
        const fitScale = Math.min(width / mediaW, height / mediaH);
        const fitW = mediaW * fitScale;
        const fitH = mediaH * fitScale;
        const fitX = (width - fitW) / 2;
        const fitY = (height - fitH) / 2;

        ctx.save();
        if (glowMode === 'studio_bloom' && !disableBlur) {
          ctx.shadowBlur = 18;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        }
        ctx.drawImage(bgMedia, fitX, fitY, fitW, fitH);

        // Crisp glowing border around center frame
        ctx.strokeStyle = config.bars.primaryColor;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.35 + beatState.pulseDecay * 0.45;
        ctx.strokeRect(fitX, fitY, fitW, fitH);
        ctx.restore();
      } else {
        // Default Full-Bleed Cover Fit
        const scale = Math.max(width / mediaW, height / mediaH);
        const renderW = mediaW * scale;
        const renderH = mediaH * scale;
        const renderX = (width - renderW) / 2;
        const renderY = (height - renderH) / 2;

        if (!disableBlur && config.background.blur > 0) {
          ctx.filter = `blur(${Math.min(14, config.background.blur)}px)`;
        }
        ctx.drawImage(bgMedia, renderX, renderY, renderW, renderH);
        ctx.filter = 'none';
      }
    } else {
      // Procedural Atmospheric Gradient Background (overdrawn ±48px to prevent camera shake edge bleed)
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        20,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.78
      );

      if (config.template === 'avee_classic' || config.template === 'trap_nation') {
        grad.addColorStop(0, isZeroLoad ? '#2a040c' : '#38020a');
        grad.addColorStop(0.5, '#160307');
        grad.addColorStop(1, '#050103');
      } else if (config.template === 'neon_grid' || config.template === 'cyber_horizon') {
        grad.addColorStop(0, '#042b2a');
        grad.addColorStop(0.6, '#0d1526');
        grad.addColorStop(1, '#020617');
      } else if (config.template === 'monstercat_bars') {
        grad.addColorStop(0, '#064e3b');
        grad.addColorStop(0.6, '#061b17');
        grad.addColorStop(1, '#020b08');
      } else {
        grad.addColorStop(0, '#241130');
        grad.addColorStop(0.5, '#120a18');
        grad.addColorStop(1, '#07030a');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(-48, -48, width + 96, height + 96);

      // Crisp technical grid
      ctx.fillStyle = isZeroLoad ? 'rgba(255, 255, 255, 0.035)' : 'rgba(255, 255, 255, 0.02)';
      for (let y = 0; y < height; y += 44) {
        ctx.fillRect(-48, y, width + 96, 1);
      }
    }

    // Darkness / Brightness overlay
    const brightness = config.background.brightness ?? 0.85;
    if (brightness < 1.0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.82, 1.0 - brightness)})`;
      ctx.fillRect(-48, -48, width + 96, height + 96);
    }

    // Vignette
    const vignette = config.background.vignette ?? 0.6;
    if (vignette > 0) {
      const vGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.28,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      vGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vGrad.addColorStop(1, `rgba(0, 0, 0, ${vignette})`);
      ctx.fillStyle = vGrad;
      ctx.fillRect(-48, -48, width + 96, height + 96);
    }

    ctx.restore();
  }

  private spawnBeatDropBurst(
    width: number,
    height: number,
    cx: number,
    cy: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState
  ): void {
    const resScale = Math.min(width, height) / 720;
    const intensity = Math.max(0.5, Math.min(2.5, config.overlays.particleBurstIntensity ?? 1.25));
    const isHeavyDrop =
      beatState.beatIntensity >= 0.72 || beatState.isManualHit || beatState.bassEnergy >= 0.7;

    const baseCount = config.preview?.resolution === '480p' ? 14 : 22;
    const spawnCount = Math.round(
      baseCount * (isHeavyDrop ? 1.45 : 0.85) * (0.65 + intensity * 0.45)
    );

    const palette = [
      config.bars.primaryColor || '#ff3b00',
      config.bars.accentColor || '#38bdf8',
      config.overlays.particleColor || '#ff3b5c',
      '#ffffff'
    ];

    const ringRadius =
      Math.max(24, (config.bars.circleRadius || 120) * (config.layout.scale || 1.0) * 0.65) *
      resScale;

    for (let i = 0; i < spawnCount; i++) {
      const angle = (i / spawnCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const startR = ringRadius * (0.55 + Math.random() * 0.45);
      const sx = cx + Math.cos(angle) * startR;
      const sy = cy + Math.sin(angle) * startR;
      const speed =
        (isHeavyDrop ? 420 : 280) *
        (0.55 + Math.random() * 0.85) *
        intensity *
        resScale;
      const maxLife = 0.48 + Math.random() * 0.55;

      this.burstParticles.push({
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (isHeavyDrop ? 3.2 : 2.2) + Math.random() * 2.8,
        life: maxLife,
        maxLife,
        color: palette[i % palette.length],
        rotation: angle,
        rotSpeed: (Math.random() - 0.5) * 14
      });
    }

    const maxPool = config.preview?.resolution === '480p' ? 140 : 220;
    if (this.burstParticles.length > maxPool) {
      this.burstParticles.splice(0, this.burstParticles.length - maxPool);
    }
  }

  private renderParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    dt = 0.016
  ): void {
    const dtNorm = Math.max(0.25, Math.min(3.0, dt * 60));
    const vizCenterX = (config.layout.visualizerPos.x / 100) * width;
    const vizCenterY = (config.layout.visualizerPos.y / 100) * height;
    const shape = config.overlays.particleShape || 'circle';
    const particleColor = config.overlays.particleColor || '#ffffff';

    ctx.save();
    ctx.shadowBlur = 0; // Zero per-particle Gaussian blur for 60 FPS lock

    // A. Ambient Floating Particles
    if (config.overlays.particles) {
      const targetCount =
        config.preview?.resolution === '480p'
          ? Math.min(config.overlays.particleCount || 80, 75)
          : config.overlays.particleCount || 100;

      if (this.particles.length === 0 || this.particles.length !== targetCount) {
        this.initParticles(targetCount, width, height, config.overlays.particleColor);
      }

      ctx.fillStyle = particleColor;

      for (const p of this.particles) {
        if (beatState.isBeat && config.overlays.particleBurstOnKick) {
          const dx = p.x - vizCenterX;
          const dy = p.y - vizCenterY;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = beatState.beatIntensity * 12 * (config.overlays.particleBurstIntensity ?? 1.25);
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }

        p.x += p.vx * dtNorm;
        p.y += p.vy * dtNorm;

        // Smooth viscous damping
        const damp = Math.pow(0.95, dtNorm);
        p.vx *= damp;
        p.vy = p.vy * damp - 0.16 * dtNorm;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) {
          p.y = height;
          p.x = Math.random() * width;
        }
        if (p.y > height) p.y = 0;

        const currentSize = p.baseSize * (1 + beatState.pulseDecay * 0.75);
        ctx.globalAlpha = p.alpha * (0.55 + beatState.pulseDecay * 0.45);

        if (shape === 'heart') {
          const hSize = currentSize * 2.1;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.beginPath();
          ctx.moveTo(0, hSize * 0.3);
          ctx.bezierCurveTo(0, -hSize * 0.2, -hSize * 0.6, -hSize * 0.2, -hSize * 0.6, hSize * 0.3);
          ctx.bezierCurveTo(-hSize * 0.6, hSize * 0.7, 0, hSize * 1.1, 0, hSize * 1.3);
          ctx.bezierCurveTo(0, hSize * 1.1, hSize * 0.6, hSize * 0.7, hSize * 0.6, hSize * 0.3);
          ctx.bezierCurveTo(hSize * 0.6, -hSize * 0.2, 0, -hSize * 0.2, 0, hSize * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (shape === 'cube') {
          const cSize = currentSize * 2.2;
          ctx.fillRect(p.x - cSize / 2, p.y - cSize / 2, cSize, cSize);
        } else if (shape === 'star') {
          const sSize = currentSize * 2.0;
          ctx.fillRect(p.x - sSize, p.y - 0.75, sSize * 2, 1.5);
          ctx.fillRect(p.x - 0.75, p.y - sSize, 1.5, sSize * 2);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, currentSize, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // B. Beat-Drop Radial Burst Sparks & Trails
    if (this.burstParticles.length > 0) {
      const burstStyle = config.overlays.particleBurstStyle || 'radial_sparks';
      const drag = Math.exp(-dt * 3.1);
      ctx.lineCap = 'round';

      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const bp = this.burstParticles[i];
        bp.prevX = bp.x;
        bp.prevY = bp.y;
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        bp.vx *= drag;
        bp.vy = bp.vy * drag + 18 * dt;
        bp.rotation += bp.rotSpeed * dt;
        bp.life -= dt;

        if (bp.life <= 0) {
          this.burstParticles.splice(i, 1);
          continue;
        }

        const lifeRatio = Math.max(0, bp.life / bp.maxLife);
        const alpha = lifeRatio * (0.75 + beatState.pulseDecay * 0.25);
        const curSize = bp.size * (0.45 + lifeRatio * 0.75);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = bp.color;
        ctx.strokeStyle = bp.color;

        if (burstStyle === 'neon_streaks') {
          const tailLen = 0.045;
          ctx.lineWidth = Math.max(1.5, curSize * 0.75);
          ctx.beginPath();
          ctx.moveTo(bp.x - bp.vx * tailLen, bp.y - bp.vy * tailLen);
          ctx.lineTo(bp.x, bp.y);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, curSize * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (burstStyle === 'shock_confetti') {
          ctx.save();
          ctx.translate(bp.x, bp.y);
          ctx.rotate(bp.rotation);
          const w = curSize * 2.1;
          const h = curSize * 1.1;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.restore();
        } else {
          // radial_sparks: crisp kinetic spark tail + hot core
          ctx.lineWidth = Math.max(1.2, curSize * 0.55);
          ctx.beginPath();
          ctx.moveTo(bp.prevX, bp.prevY);
          ctx.lineTo(bp.x, bp.y);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(bp.x, bp.y, curSize * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  private renderVisualizer(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cx: number,
    cy: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState,
    playbackTime = 0
  ): void {
    const template = config.template;

    if (template === 'cyber_horizon') {
      this.renderCyberHorizon(ctx, width, height, config, freqData, timeData, beatState);
      return;
    }

    if (template === 'phonk_crown') {
      this.renderPhonkCrown(ctx, width, height, cx, cy, config, freqData, timeData, beatState);
      return;
    }

    if (template === 'neon_box_frame') {
      this.renderNeonBoxFrame(ctx, width, height, config, freqData, beatState, playbackTime);
      return;
    }

    if (template === 'tunnel_portal') {
      this.renderTunnelPortal(ctx, width, height, config, freqData, timeData, beatState, playbackTime);
      return;
    }

    if (template === 'twin_woofers') {
      this.renderTwinWoofers(ctx, width, height, config, freqData, timeData, beatState);
      return;
    }

    if (template === 'monstercat_bars') {
      this.renderMonstercatSpectrum(ctx, width, height, config, freqData, beatState);
      return;
    }

    if (template === 'neon_grid') {
      this.renderNeonGridPerspective(ctx, width, height, config, freqData, beatState);
    }

    // Circular Equalizer Templates: Avee Classic, Trap Nation, Vinyl Record, Starburst
    const barsCount = config.bars.barCount || 120;
    const glowMode = this.getGlowMode(config);
    const aspectFactor = config.aspectRatio === '9:16' ? 0.85 : 1.0;
    // Scale cleanly with canvas height so 480p and 1080p look identical proportionally
    const resScale = Math.min(width, height) / 720;
    const baseRadius = (config.bars.circleRadius || 130) * (config.layout.scale || 1.0) * aspectFactor * resScale;
    const activeRadius = baseRadius * (1.0 + beatState.pulseDecay * 0.2 + this.smoothBassEnergy * 0.08);
    const barWidth = Math.max(1.5, (config.bars.barWidth || 3.5) * resScale);
    const barMaxHeight = (config.bars.barMaxHeight || 180) * resScale;
    const halfCount = Math.floor(barsCount / 2);

    ctx.save();
    ctx.translate(cx, cy);

    // Side Horizontal Waveform Lines (Signature Avee Player Feature)
    if (config.bars.waveLines && (template === 'avee_classic' || template === 'vinyl_record')) {
      this.renderSideWaveforms(ctx, cx, width, activeRadius, timeData, config, beatState);
    }

    // Create ONE shared radial gradient for all circular bars (180x faster than per-bar gradients!)
    const ringGrad = ctx.createRadialGradient(0, 0, activeRadius, 0, 0, activeRadius + barMaxHeight);
    ringGrad.addColorStop(0, config.bars.primaryColor);
    ringGrad.addColorStop(0.6, config.bars.secondaryColor || '#ffffff');
    ringGrad.addColorStop(1, config.bars.accentColor || config.bars.primaryColor);

    ctx.lineCap = config.bars.barCapStyle === 'rounded' ? 'round' : 'square';

    // Lightweight Fast Halo pass (drawn behind bars instead of slow Gaussian shadowBlur!)
    if (glowMode === 'fast_halo') {
      ctx.save();
      ctx.strokeStyle = config.bars.primaryColor;
      ctx.lineWidth = barWidth * 2.2;
      ctx.globalAlpha = 0.16 + beatState.pulseDecay * 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, activeRadius + barMaxHeight * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (glowMode === 'studio_bloom') {
      ctx.shadowBlur = Math.min(10, (config.bars.glowStrength || 20) * 0.35);
      ctx.shadowColor = config.bars.primaryColor;
    } else {
      ctx.shadowBlur = 0;
    }

    // Batch outer bars into a single stroked path for huge GPU speedup!
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = barWidth;
    ctx.beginPath();

    const innerOffsets: { sx: number; sy: number; ex: number; ey: number }[] = [];

    for (let i = 0; i < barsCount; i++) {
      let binIndex: number;
      if (config.bars.symmetric) {
        const symIdx = i < halfCount ? i : barsCount - 1 - i;
        binIndex = Math.floor(Math.pow(symIdx / halfCount, 1.35) * (freqData.length * 0.48));
      } else {
        binIndex = Math.floor(Math.pow(i / barsCount, 1.35) * (freqData.length * 0.48));
      }

      binIndex = Math.min(freqData.length - 1, Math.max(0, binIndex));
      const rawVal = freqData[binIndex] || 0;
      // Add smooth harmonic traveling wave along spectrum with mid/high energy
      const harmonicRipple =
        1.0 +
        Math.sin(i * 0.25 - playbackTime * 6.5) * (0.12 * (0.4 + this.smoothMidEnergy));
      const normalizedVal = (rawVal / 255) * config.beatDetection.bassBoost * harmonicRipple;
      const barHeight = Math.max(3, normalizedVal * barMaxHeight * (0.85 + beatState.pulseDecay * 0.35));

      const angle = (i / barsCount) * Math.PI * 2 + this.spinAngle;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const startX = cos * activeRadius;
      const startY = sin * activeRadius;
      const endX = cos * (activeRadius + barHeight);
      const endY = sin * (activeRadius + barHeight);

      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);

      if (config.bars.innerBars) {
        const innerH = Math.min(activeRadius * 0.45, barHeight * 0.32);
        innerOffsets.push({
          sx: startX,
          sy: startY,
          ex: cos * (activeRadius - innerH),
          ey: sin * (activeRadius - innerH)
        });
      }
    }
    ctx.stroke();

    // Batch inner spikes into 1 draw call
    if (innerOffsets.length > 0) {
      ctx.strokeStyle = config.bars.secondaryColor || '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      for (const seg of innerOffsets) {
        ctx.moveTo(seg.sx, seg.sy);
        ctx.lineTo(seg.ex, seg.ey);
      }
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    // Central pulsing neon ring boundary
    ctx.strokeStyle = config.bars.primaryColor;
    ctx.lineWidth = Math.max(2, 2.8 * resScale);
    ctx.beginPath();
    ctx.arc(0, 0, activeRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private renderSideWaveforms(
    ctx: CanvasRenderingContext2D,
    cx: number,
    totalWidth: number,
    radius: number,
    timeData: Uint8Array,
    config: VisualizerConfig,
    beatState: BeatDetectionState
  ): void {
    const leftSpan = cx - radius - 20;
    const rightSpan = totalWidth - (cx + radius + 20);
    const glowMode = this.getGlowMode(config);

    ctx.save();
    ctx.strokeStyle = config.bars.accentColor || '#38bdf8';
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 8 : 0;
    ctx.shadowColor = config.bars.accentColor || '#38bdf8';
    ctx.lineWidth = 2.2;

    // Left line
    if (leftSpan > 20) {
      ctx.beginPath();
      const step = leftSpan / 36;
      for (let i = 0; i < 36; i++) {
        const x = -radius - 20 - i * step;
        const timeVal = (timeData[i % timeData.length] - 128) / 128;
        const y = timeVal * 26 * (1 + beatState.pulseDecay);
        if (i === 0) ctx.moveTo(-radius - 20, 0);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Right line
    if (rightSpan > 20) {
      ctx.beginPath();
      const step = rightSpan / 36;
      for (let i = 0; i < 36; i++) {
        const x = radius + 20 + i * step;
        const timeVal = (timeData[(i + 36) % timeData.length] - 128) / 128;
        const y = timeVal * 26 * (1 + beatState.pulseDecay);
        if (i === 0) ctx.moveTo(radius + 20, 0);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderMonstercatSpectrum(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    beatState: BeatDetectionState
  ): void {
    const barCount = Math.min(84, config.bars.barCount || 72);
    const barWidth = Math.max(3, (width * 0.8) / barCount - 3);
    const startX = width * 0.1;
    const baselineY = height * 0.76;
    const resScale = Math.min(width, height) / 720;
    const maxH = (config.bars.barMaxHeight || 260) * resScale;
    const glowMode = this.getGlowMode(config);

    if (this.peakBars.length !== barCount) {
      this.peakBars = new Array(barCount).fill(0);
    }

    ctx.save();
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 8 : 0;
    ctx.shadowColor = config.bars.primaryColor;

    // Single shared vertical gradient instead of per-bar allocation
    const sharedGrad = ctx.createLinearGradient(0, baselineY, 0, baselineY - maxH);
    sharedGrad.addColorStop(0, config.bars.primaryColor);
    sharedGrad.addColorStop(1, config.bars.accentColor);

    for (let i = 0; i < barCount; i++) {
      const bin = Math.floor(Math.pow(i / barCount, 1.45) * (freqData.length * 0.5));
      const val = (freqData[bin] || 0) / 255;
      const barH = val * maxH * (0.9 + beatState.pulseDecay * 0.35);

      const x = startX + i * (barWidth + 3);

      if (barH >= this.peakBars[i]) {
        this.peakBars[i] = barH;
      } else {
        this.peakBars[i] = Math.max(0, this.peakBars[i] - 3.2);
      }

      ctx.fillStyle = sharedGrad;
      ctx.fillRect(x, baselineY - barH, barWidth, barH);

      // Peak cap line
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, baselineY - this.peakBars[i] - 4, barWidth, 2.5);

      // Floor reflection
      ctx.fillStyle = config.bars.primaryColor;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x, baselineY + 2, barWidth, barH * 0.32);
      ctx.globalAlpha = 1.0;
    }

    // Floor divider line
    ctx.strokeStyle = config.bars.accentColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX - 20, baselineY);
    ctx.lineTo(startX + barCount * (barWidth + 3) + 20, baselineY);
    ctx.stroke();

    ctx.restore();
  }

  private renderNeonGridPerspective(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    _freqData: Uint8Array,
    beatState: BeatDetectionState
  ): void {
    const horizon = height * 0.62;
    const glowMode = this.getGlowMode(config);
    ctx.save();
    ctx.strokeStyle = config.bars.primaryColor;
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 6 : 0;
    ctx.shadowColor = config.bars.primaryColor;
    ctx.lineWidth = 1.5;

    const vpX = width / 2;
    ctx.beginPath();
    for (let x = -width * 0.5; x <= width * 1.5; x += 90) {
      ctx.moveTo(vpX, horizon);
      ctx.lineTo(x, height);
    }
    ctx.stroke();

    const offset = ((performance.now() * 0.1) % 50) * (1 + beatState.pulseDecay * 2);
    for (let y = horizon; y <= height; y += 22) {
      const currentY = y + offset;
      if (currentY <= height) {
        const alpha = (currentY - horizon) / (height - horizon);
        ctx.globalAlpha = alpha * 0.45;
        ctx.beginPath();
        ctx.moveTo(0, currentY);
        ctx.lineTo(width, currentY);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private renderCenterBadge(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    logoImage: HTMLImageElement | null
  ): void {
    const badge = config.centerBadge;
    const effect = badge.effect || 'rotate_beat';
    const resScale = Math.min(ctx.canvas.width, ctx.canvas.height) / 720;
    const baseSize = (badge.size || 90) * (config.layout.scale || 1.0) * resScale;

    const hasBeatScale = effect !== 'none' && effect !== 'rotate';
    const pulseAmt = hasBeatScale
      ? beatState.pulseDecay * ((badge.pulseIntensity || 1.25) - 1.0)
      : 0;
    const pulseFactor = 1.0 + pulseAmt;
    const currentRadius = (baseSize / 2) * pulseFactor;

    const hasRotate =
      effect === 'rotate' || effect === 'rotate_beat' || effect === 'beat_spin_kick';
    const tiltWobble =
      effect === 'beat_pulse' && beatState.pulseDecay > 0.08
        ? Math.sin(this.spinAngle * 14) * beatState.pulseDecay * 0.08
        : 0;
    const activeRotation = hasRotate ? this.badgeSpinAngle : tiltWobble;

    const stageFont = this.getStageFont(config);
    const glowMode = this.getGlowMode(config);
    const accentColor = badge.glowColor || badge.borderColor || '#ff2a55';

    ctx.save();
    ctx.translate(cx, cy);

    // 1. Expanding Beat Shockwave Rings (behind badge)
    if (effect !== 'none' && effect !== 'rotate' && this.badgeShockwaves.length > 0) {
      ctx.save();
      for (const wave of this.badgeShockwaves) {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = Math.max(1.5, 2.6 * resScale);
        ctx.globalAlpha = Math.max(0, wave.alpha * 0.75);
        ctx.beginPath();
        ctx.arc(0, 0, (baseSize / 2) * wave.scale * 1.15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Apply rotation after shockwave rings so circular wave rings remain uniform
    if (Math.abs(activeRotation) > 0.0001) {
      ctx.rotate(activeRotation);
    }

    if (glowMode === 'fast_halo') {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(3, badge.borderWidth * 2.2);
      ctx.globalAlpha = 0.2 + beatState.pulseDecay * 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, currentRadius + 3 * resScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    } else if (glowMode === 'studio_bloom') {
      ctx.shadowBlur = 12 * (1 + beatState.pulseDecay * 0.5);
      ctx.shadowColor = accentColor;
    } else {
      ctx.shadowBlur = 0;
    }

    // 2. Shape Path (Circle, Hexagon, Shield)
    if (badge.shape === 'hexagon') {
      this.drawPolygon(ctx, 0, 0, currentRadius, 6, badge.borderColor, badge.borderWidth);
    } else if (badge.shape === 'shield') {
      this.drawShield(ctx, 0, 0, currentRadius, badge.borderColor, badge.borderWidth);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, currentRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#08080c';
      ctx.fill();
      ctx.strokeStyle = badge.borderColor || '#ff2a55';
      ctx.lineWidth = Math.max(2, (badge.borderWidth || 3) * resScale);
      ctx.stroke();
    }

    // Rotating orbital notch markers on vinyl/rotate modes so rotation is vividly legible even on solid colors
    if (hasRotate) {
      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(1.5, 2 * resScale);
      ctx.globalAlpha = 0.65 + beatState.pulseDecay * 0.35;
      const notchR = currentRadius * 0.84;
      ctx.beginPath();
      ctx.arc(0, 0, notchR, -0.45, 0.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, notchR, Math.PI - 0.45, Math.PI + 0.45);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Logo Image or Dynamic Text Label
    if (logoImage && logoImage.complete && logoImage.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, currentRadius - badge.borderWidth - 1), 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        logoImage,
        -currentRadius,
        -currentRadius,
        currentRadius * 2,
        currentRadius * 2
      );
      ctx.restore();
    } else if (badge.badgeText) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label =
        config.typography?.uppercase !== false
          ? badge.badgeText.toUpperCase()
          : badge.badgeText;
      ctx.font = `800 ${Math.max(10, Math.floor(currentRadius * 0.34))}px '${stageFont}', 'Orbitron', sans-serif`;
      ctx.fillText(label, 0, -currentRadius * 0.05);

      ctx.font = `600 ${Math.max(7, Math.floor(currentRadius * 0.15))}px 'Space Mono', monospace`;
      ctx.fillStyle = badge.borderColor || '#ff2a55';
      ctx.fillText('PULSECRAFT AUDIO', 0, currentRadius * 0.38);
    }

    ctx.restore();
  }

  private drawShield(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    strokeColor: string,
    lineWidth: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius * 0.88, y - radius * 0.62);
    ctx.quadraticCurveTo(x + radius * 0.88, y + radius * 0.35, x, y + radius);
    ctx.quadraticCurveTo(x - radius * 0.88, y + radius * 0.35, x - radius * 0.88, y - radius * 0.62);
    ctx.closePath();
    ctx.fillStyle = '#0a0a0f';
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  private drawPolygon(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    sides: number,
    strokeColor: string,
    lineWidth: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides;
      const px = x + radius * Math.cos(a);
      const py = y + radius * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#0a0a0f';
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  /**
   * Renders user custom text and graphic overlay layers with exact timing & animations
   */
  private renderCustomOverlays(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    playbackTime: number
  ): void {
    const now = performance.now();

    for (const item of config.customOverlays) {
      if (!item.enabled) continue;

      // 1. Timing Check (Appear & Disappear with track)
      let timingAlpha = 1.0;
      if (item.hasTiming) {
        if (playbackTime < item.startTime || playbackTime > item.endTime) {
          continue; // outside time window
        }
        const fade = Math.max(0.05, item.fadeDuration || 0.4);
        if (playbackTime < item.startTime + fade) {
          timingAlpha = (playbackTime - item.startTime) / fade;
        } else if (playbackTime > item.endTime - fade) {
          timingAlpha = (item.endTime - playbackTime) / fade;
        }
        timingAlpha = Math.max(0, Math.min(1, timingAlpha));
      }

      ctx.save();

      // Base Position
      let posX = (item.x / 100) * width;
      let posY = (item.y / 100) * height;

      // 2. Animations & Dynamic Beat Reactive Calculations
      let dynamicScale = item.scale || 1.0;
      let dynamicRotation = (item.rotation || 0) * (Math.PI / 180);
      let animAlpha = 1.0;

      const reaction = item.beatReactionStrength || 1.0;

      switch (item.animation) {
        case 'beat_pulse':
          dynamicScale *= 1.0 + (beatState.pulseDecay * reaction * 0.28);
          break;

        case 'glitch_shake':
          if (beatState.isBeat || beatState.pulseDecay > 0.3) {
            const jitter = beatState.pulseDecay * reaction * 14;
            posX += (Math.random() - 0.5) * jitter;
            posY += (Math.random() - 0.5) * (jitter * 0.6);
            dynamicRotation += (Math.random() - 0.5) * 0.08 * reaction;
          }
          break;

        case 'fade':
          animAlpha = 0.75 + 0.25 * Math.sin(now * 0.003);
          break;

        case 'rotate_slow':
          dynamicRotation += (now * 0.0006) % (Math.PI * 2);
          break;

        case 'strobe':
          if (beatState.isBeat) {
            animAlpha = 1.0;
          } else {
            animAlpha = 0.3 + 0.7 * beatState.pulseDecay;
          }
          break;

        case 'slide_left':
        case 'slide_right': {
          if (item.hasTiming) {
            const elapsedSinceStart = playbackTime - item.startTime;
            if (elapsedSinceStart < 0.6) {
              const slideProgress = elapsedSinceStart / 0.6;
              const dir = item.animation === 'slide_left' ? -1 : 1;
              posX += dir * (1 - slideProgress) * 120;
            }
          }
          break;
        }
      }

      const finalAlpha = Math.max(0, Math.min(1, (item.opacity ?? 1.0) * timingAlpha * animAlpha));
      ctx.globalAlpha = finalAlpha;

      ctx.translate(posX, posY);
      ctx.rotate(dynamicRotation);
      ctx.scale(dynamicScale, dynamicScale);

      // 3. Render Text Element
      if (item.type === 'text' && item.text) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `${item.fontWeight || 'bold'} ${item.fontSize || 32}px '${item.fontFamily || 'Outfit'}', sans-serif`;

        // Glow blur
        if (item.glowColor && item.glowBlur) {
          ctx.shadowBlur = item.glowBlur * (1 + beatState.pulseDecay * 0.5);
          ctx.shadowColor = item.glowColor;
        }

        // Stroke outline
        if (item.strokeColor && item.strokeWidth && item.strokeWidth > 0) {
          ctx.strokeStyle = item.strokeColor;
          ctx.lineWidth = item.strokeWidth;
          ctx.strokeText(item.text, 0, 0);
        }

        // Fill
        ctx.fillStyle = item.color || '#ffffff';
        ctx.fillText(item.text, 0, 0);
      }
      // 4. Render Graphic / Logo Element
      else if (item.type === 'image' && item.imageUrl) {
        const img = this.getOrLoadOverlayImage(item.imageUrl);
        if (img) {
          const baseW = (img.naturalWidth || 100);
          const baseH = (img.naturalHeight || 100);
          const targetW = 120;
          const targetH = (baseH / baseW) * targetW;

          if (item.glowColor && item.glowBlur) {
            ctx.shadowBlur = item.glowBlur * (1 + beatState.pulseDecay);
            ctx.shadowColor = item.glowColor;
          }

          ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
        }
      }

      ctx.restore();
    }
  }

  private renderTrackInfo(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    playbackTime: number,
    beatState?: BeatDetectionState
  ): void {
    const titleX = (config.layout.titlePos.x / 100) * width;
    const titleY = (config.layout.titlePos.y / 100) * height;
    const resScale = Math.min(width, height) / 720;
    const stageFont = this.getStageFont(config);
    const beatBounce = config.typography?.beatBounce !== false && beatState
      ? 1.0 + beatState.pulseDecay * 0.06
      : 1.0;

    ctx.save();
    ctx.translate(titleX, titleY);
    ctx.scale(beatBounce, beatBounce);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.shadowBlur = 0;

    const mins = Math.floor(playbackTime / 60);
    const secs = Math.floor(playbackTime % 60);
    const timeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

    if (config.overlays.watermarkText) {
      ctx.font = `700 ${Math.max(10, Math.round(12 * resScale))}px 'Space Mono', monospace`;
      ctx.fillStyle = config.bars.accentColor || '#38bdf8';
      ctx.fillText(config.overlays.watermarkText.toUpperCase(), 0, -Math.round(22 * resScale));
    }

    const rawTitle = `${config.audio.artistName || 'Unknown'} — ${config.audio.trackTitle || 'Track'}`;
    const displayTitle = config.typography?.uppercase !== false ? rawTitle.toUpperCase() : rawTitle;
    const titleSize = Math.max(13, Math.round(18 * resScale));

    ctx.font = `800 ${titleSize}px '${stageFont}', 'Orbitron', sans-serif`;
    // Crisp dark legibility backing offset instead of expensive Gaussian blur
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillText(displayTitle, 1.5, 1.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(displayTitle, 0, 0);

    if (config.overlays.showTimestamp) {
      ctx.font = `600 ${Math.max(9, Math.round(11 * resScale))}px 'Space Mono', monospace`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillText(`TIME: ${timeStr} · ${config.audio.bpm} BPM`, 0, Math.round(16 * resScale));
    }

    ctx.restore();
  }

  private renderOverlays(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    playbackTime: number
  ): void {
    const glowMode = this.getGlowMode(config);
    ctx.save();

    // 1. Light Leak / Lens Flare (cheap radial fill, zero Gaussian blur)
    if (config.overlays.lightLeak) {
      const flareRadius = width * (0.32 + beatState.pulseDecay * 0.18);
      const flareGrad = ctx.createRadialGradient(
        width * 0.15,
        height * 0.15,
        10,
        width * 0.15,
        height * 0.15,
        flareRadius
      );
      flareGrad.addColorStop(0, 'rgba(255, 120, 60, 0.22)');
      flareGrad.addColorStop(0.5, 'rgba(255, 40, 100, 0.08)');
      flareGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = flareGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. VHS Cassette Overlay (Timestamp, PLAY mode)
    if (config.overlays.vhsEffect) {
      const resScale = Math.min(width, height) / 720;
      ctx.font = `600 ${Math.max(10, Math.round(12 * resScale))}px 'Space Mono', monospace`;
      ctx.fillStyle = '#00ffcc';
      ctx.shadowBlur = glowMode === 'studio_bloom' ? 5 : 0;
      ctx.shadowColor = '#00ffcc';

      const mins = Math.floor(playbackTime / 60);
      const secs = Math.floor(playbackTime % 60);
      const ms = Math.floor((playbackTime % 1) * 100);
      const vhsTime = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}:${ms.toString().padStart(2, '0')}`;

      ctx.fillText(`PLAY ▶  ${vhsTime}`, Math.round(28 * resScale), Math.round(36 * resScale));
      ctx.fillText(`SP · HI-FI STEREO`, width - Math.round(165 * resScale), Math.round(36 * resScale));

      // Lightweight scanlines every 6px
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < height; y += 6) {
        ctx.fillRect(0, y, width, 1.5);
      }
    }

    // 3. Film Grain
    if (config.overlays.filmGrain && this.noiseCanvas) {
      ctx.globalAlpha = 0.12 + beatState.pulseDecay * 0.05;
      const ptrn = ctx.createPattern(this.noiseCanvas, 'repeat');
      if (ptrn) {
        ctx.fillStyle = ptrn;
        ctx.fillRect(0, 0, width, height);
      }
    }

    ctx.restore();
  }

  /**
   * TikTok / Instagram Reels UI Safe Zones guides for 9:16 vertical video
   */
  private renderMobileSafeZones(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    // Top status / search safe margin (approx 140px on 1920h)
    const topSafe = 140;
    ctx.beginPath();
    ctx.moveTo(0, topSafe);
    ctx.lineTo(width, topSafe);
    ctx.stroke();

    // Bottom caption & sound title safe margin (approx 320px on 1920h)
    const bottomSafe = height - 320;
    ctx.beginPath();
    ctx.moveTo(0, bottomSafe);
    ctx.lineTo(width, bottomSafe);
    ctx.stroke();

    // Right icon column safe margin (approx 110px on 1080w)
    const rightSafe = width - 110;
    ctx.beginPath();
    ctx.moveTo(rightSafe, topSafe);
    ctx.lineTo(rightSafe, bottomSafe);
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 63, 94, 0.5)';
    ctx.font = `600 11px 'JetBrains Mono', monospace`;
    ctx.fillText('TIKTOK / REELS SAFE ZONE', 24, topSafe - 12);
    ctx.restore();
  }

  // =========================================================================
  // 1. CYBER HORIZON (Avee Gallery Template - image_93e7ec11.png)
  // Ceiling & Floor Inverted Equalizer Bars with Center Waveform HUD Banner
  // =========================================================================
  private renderCyberHorizon(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState
  ): void {
    const barCount = 44;
    const barWidth = Math.max(3, (width * 0.95) / (barCount * 2) - 2.5);
    const primary = config.bars.primaryColor || '#2dd4bf';
    const accent = config.bars.accentColor || '#ffffff';
    const resScale = Math.min(width, height) / 720;
    const glowMode = this.getGlowMode(config);
    const stageFont = this.getStageFont(config);

    ctx.save();
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 8 : 0;
    ctx.shadowColor = primary;

    // 1. Perspective Elliptical Arcs in Background
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, width * 0.48, height * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(width / 2, height / 2, width * 0.42, height * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Shared gradients (2 total instead of 88/frame!)
    const maxSpectrumH = 120 * resScale;
    const topGrad = ctx.createLinearGradient(0, 0, 0, maxSpectrumH);
    topGrad.addColorStop(0, primary);
    topGrad.addColorStop(1, accent);

    const botGrad = ctx.createLinearGradient(0, height, 0, height - maxSpectrumH);
    botGrad.addColorStop(0, primary);
    botGrad.addColorStop(1, accent);

    // 2. Ceiling Inverted Spectrum Bars
    for (let i = 0; i < barCount; i++) {
      const bin = Math.floor(Math.pow(i / barCount, 1.35) * (freqData.length * 0.5));
      const val = (freqData[bin] || 0) / 255;
      const barH = Math.max(4, val * maxSpectrumH * config.beatDetection.bassBoost * (0.8 + beatState.pulseDecay * 0.4));

      const lx = width / 2 - (i + 1) * (barWidth + 2.5);
      const rx = width / 2 + i * (barWidth + 2.5);

      ctx.fillStyle = topGrad;
      ctx.fillRect(lx, 0, barWidth, barH);
      ctx.fillRect(rx, 0, barWidth, barH);

      ctx.fillStyle = botGrad;
      ctx.fillRect(lx, height - barH, barWidth, barH);
      ctx.fillRect(rx, height - barH, barWidth, barH);

      // Tip dots
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx, barH + 2, barWidth, Math.max(2, barWidth * 0.6));
      ctx.fillRect(rx, barH + 2, barWidth, Math.max(2, barWidth * 0.6));
      ctx.fillRect(lx, height - barH - 4, barWidth, Math.max(2, barWidth * 0.6));
      ctx.fillRect(rx, height - barH - 4, barWidth, Math.max(2, barWidth * 0.6));
    }

    // 4. Center Audio HUD Glass Banner
    const bannerW = Math.min(width * 0.88, 720 * resScale);
    const bannerH = 104 * resScale;
    const bannerX = (width - bannerW) / 2;
    const bannerY = (height - bannerH) / 2;

    ctx.fillStyle = 'rgba(5, 15, 20, 0.82)';
    ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bannerX, bannerY, bannerW, bannerH);

    // Side HUD wave bars
    const leftTriX = bannerX + 42 * resScale;
    const rightTriX = bannerX + bannerW - 42 * resScale;
    const centerLineY = height / 2;
    const waveStartX = leftTriX + 12;
    const waveEndX = rightTriX - 12;
    const waveWidth = waveEndX - waveStartX;
    const wavePoints = 36;
    const step = waveWidth / wavePoints;

    for (let i = 0; i < wavePoints; i++) {
      const wx = waveStartX + i * step;
      const distFromCenter = Math.abs(wx - width / 2);
      if (distFromCenter < bannerW * 0.24) continue;

      const tIdx = Math.floor((i / wavePoints) * timeData.length);
      const tVal = ((timeData[tIdx] || 128) - 128) / 128;
      const waveH = tVal * 26 * resScale * (1.0 + beatState.pulseDecay * 0.8);

      ctx.fillStyle = primary;
      ctx.fillRect(wx - 1.5, centerLineY - Math.abs(waveH) / 2, 3, Math.max(3, Math.abs(waveH)));
    }

    // Centered Dynamic Typography
    const beatBounce = config.typography?.beatBounce !== false ? 1 + beatState.pulseDecay * 0.06 : 1;
    ctx.save();
    ctx.translate(width / 2, centerLineY);
    ctx.scale(beatBounce, beatBounce);
    ctx.textAlign = 'center';

    const artistTxt = config.typography?.uppercase !== false
      ? (config.audio.artistName || 'Your Name').toUpperCase()
      : (config.audio.artistName || 'Your Name');
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(14, Math.round(22 * resScale))}px '${stageFont}', sans-serif`;
    ctx.fillText(artistTxt, 0, -Math.round(8 * resScale));

    ctx.fillStyle = primary;
    ctx.font = `600 ${Math.max(10, Math.round(14 * resScale))}px 'Space Mono', monospace`;
    ctx.fillText(config.audio.trackTitle || 'Song Title / Tagline', 0, Math.round(22 * resScale));
    ctx.restore();

    ctx.restore();
  }

  private renderPhonkCrown(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cx: number,
    cy: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState
  ): void {
    const resScale = Math.min(width, height) / 720;
    const radius = (config.bars.circleRadius || 135) * (config.layout.scale || 1.0) * resScale * (1.0 + beatState.pulseDecay * 0.22);
    const primary = config.bars.primaryColor || '#3b82f6';
    const secondary = config.bars.secondaryColor || '#8b5cf6';
    const accent = config.bars.accentColor || '#60a5fa';
    const glowMode = this.getGlowMode(config);
    const stageFont = this.getStageFont(config);

    ctx.save();

    // 1. Phonk Eerie Radial Aura (cheap radial fill, zero Gaussian blur)
    const aura = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 2.1);
    aura.addColorStop(0, 'rgba(59, 130, 246, 0.22)');
    aura.addColorStop(0.5, 'rgba(139, 92, 246, 0.1)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(-32, -32, width + 64, height + 64);

    ctx.translate(cx, cy);

    const points = 72;
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 10 : 0;
    ctx.shadowColor = primary;
    ctx.lineWidth = Math.max(2, 3.2 * resScale);

    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const idx = i % points;
      const angle = (idx / points) * Math.PI * 2 - Math.PI / 2;
      const freqBin = Math.floor((idx / points) * (freqData.length * 0.45));
      const val = (freqData[freqBin] || 0) / 255;

      const topFactor = Math.abs(angle + Math.PI / 2);
      const isCrownZone = topFactor < Math.PI * 0.35;
      const crownMultiplier = isCrownZone ? 1.8 + Math.sin(idx * 2) * 0.5 : 1.0;

      const spikeH = val * 85 * resScale * config.beatDetection.bassBoost * crownMultiplier * (0.85 + beatState.pulseDecay * 0.4);
      const r = radius + spikeH;

      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const crownGrad = ctx.createLinearGradient(0, -radius - 80, 0, radius + 80);
    crownGrad.addColorStop(0, '#ffffff');
    crownGrad.addColorStop(0.5, primary);
    crownGrad.addColorStop(1, secondary);

    ctx.strokeStyle = crownGrad;
    ctx.stroke();

    // Inner Smooth Oscillating Waveform Ring
    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const idx = i % points;
      const angle = (idx / points) * Math.PI * 2;
      const tIdx = Math.floor((idx / points) * timeData.length);
      const tVal = ((timeData[tIdx] || 128) - 128) / 128;

      const r = radius * 0.88 + tVal * 22 * resScale * (1.0 + beatState.pulseDecay);
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, 2.2 * resScale);
    ctx.stroke();

    // Central Phonk Reaper Badge & Crown
    const badgeR = radius * 0.72;
    ctx.fillStyle = '#050814';
    ctx.beginPath();
    ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(2, 2.8 * resScale);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    const cScale = resScale;
    ctx.beginPath();
    ctx.moveTo(-30 * cScale, 10 * cScale);
    ctx.lineTo(-38 * cScale, -16 * cScale);
    ctx.lineTo(-14 * cScale, -5 * cScale);
    ctx.lineTo(0, -26 * cScale);
    ctx.lineTo(14 * cScale, -5 * cScale);
    ctx.lineTo(38 * cScale, -16 * cScale);
    ctx.lineTo(30 * cScale, 10 * cScale);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Lower Left Stamp using Dynamic Stage Font
    ctx.save();
    ctx.shadowBlur = 0;
    const tagX = 36 * resScale;
    const tagY = height - 64 * resScale;
    ctx.fillStyle = accent;
    ctx.fillRect(tagX, tagY - 20 * resScale, 4, 28 * resScale);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(14, Math.round(22 * resScale))}px '${stageFont}', sans-serif`;
    ctx.fillText('PHONK EDITION', tagX + 12, tagY - 2);
    ctx.restore();
  }

  // =========================================================================
  // 3. NEON BOX FRAME (Avee Gallery Template - image_4bb5b174.png)
  // 4-Sided Equalizer Frame with Floating Glowing Hearts and Top Script
  // =========================================================================
  private renderNeonBoxFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    beatState: BeatDetectionState,
    playbackTime: number
  ): void {
    const resScale = Math.min(width, height) / 720;
    const boxW = Math.min(width * 0.72, 680 * resScale);
    const boxH = Math.min(height * 0.65, 480 * resScale);
    const bx = (width - boxW) / 2;
    const by = (height - boxH) / 2;

    const primary = config.bars.primaryColor || '#38bdf8';
    const accent = config.bars.accentColor || '#ffffff';
    const glowMode = this.getGlowMode(config);
    const stageFont = this.getStageFont(config);

    ctx.save();
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 8 : 0;
    ctx.shadowColor = primary;
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.5, 2.4 * resScale);
    ctx.strokeRect(bx, by, boxW, boxH);

    // Corner Bracket Highlights
    const cornerSize = Math.max(12, 22 * resScale);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 3.2 * resScale);

    ctx.beginPath();
    ctx.moveTo(bx, by + cornerSize); ctx.lineTo(bx, by); ctx.lineTo(bx + cornerSize, by);
    ctx.moveTo(bx + boxW - cornerSize, by); ctx.lineTo(bx + boxW, by); ctx.lineTo(bx + boxW, by + cornerSize);
    ctx.moveTo(bx, by + boxH - cornerSize); ctx.lineTo(bx, by + boxH); ctx.lineTo(bx + cornerSize, by + boxH);
    ctx.moveTo(bx + boxW - cornerSize, by + boxH); ctx.lineTo(bx + boxW, by + boxH); ctx.lineTo(bx + boxW, by + boxH - cornerSize);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // Equalizer Bars along all 4 Frame Edges
    const hBarCount = 34;
    const vBarCount = 22;
    const barWidth = Math.max(2, 3 * resScale);

    for (let i = 0; i < hBarCount; i++) {
      const bin = Math.floor((i / hBarCount) * (freqData.length * 0.4));
      const val = (freqData[bin] || 0) / 255;
      const barH = val * 50 * resScale * config.beatDetection.bassBoost * (0.8 + beatState.pulseDecay * 0.4);
      const x = bx + 16 * resScale + (i / (hBarCount - 1)) * (boxW - 32 * resScale);

      ctx.fillStyle = primary;
      ctx.fillRect(x - barWidth / 2, by, barWidth, barH);
      ctx.fillRect(x - barWidth / 2, by + boxH - barH, barWidth, barH);

      ctx.fillStyle = accent;
      ctx.fillRect(x - barWidth / 2, by - barH * 0.55, barWidth, barH * 0.55);
      ctx.fillRect(x - barWidth / 2, by + boxH, barWidth, barH * 0.55);
    }

    for (let i = 0; i < vBarCount; i++) {
      const bin = Math.floor((i / vBarCount) * (freqData.length * 0.4));
      const val = (freqData[bin] || 0) / 255;
      const barH = val * 42 * resScale * config.beatDetection.bassBoost * (0.8 + beatState.pulseDecay * 0.4);
      const y = by + 16 * resScale + (i / (vBarCount - 1)) * (boxH - 32 * resScale);

      ctx.fillStyle = primary;
      ctx.fillRect(bx, y - barWidth / 2, barH, barWidth);
      ctx.fillRect(bx + boxW - barH, y - barWidth / 2, barH, barWidth);

      ctx.fillStyle = accent;
      ctx.fillRect(bx - barH * 0.55, y - barWidth / 2, barH * 0.55, barWidth);
      ctx.fillRect(bx + boxW, y - barWidth / 2, barH * 0.55, barWidth);
    }

    // Center Track Title with Dynamic Typography
    const beatBounce = config.typography?.beatBounce !== false ? 1 + beatState.pulseDecay * 0.06 : 1;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(beatBounce, beatBounce);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(16, Math.round(28 * resScale))}px '${stageFont}', sans-serif`;
    const titleLabel = config.typography?.uppercase !== false
      ? (config.audio.trackTitle || 'PULSECRAFT').toUpperCase()
      : (config.audio.trackTitle || 'PulseCraft');
    ctx.fillText(titleLabel, 0, -4 * resScale);
    ctx.restore();

    // Bottom Seeker Bar & Time
    const mins = Math.floor(playbackTime / 60);
    const secs = Math.floor(playbackTime % 60).toString().padStart(2, '0');
    const timeStr = `${mins}:${secs}`;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.max(11, Math.round(14 * resScale))}px 'Space Mono', monospace`;
    ctx.fillText(timeStr, width / 2, by + boxH + 28 * resScale);

    const progressW = boxW * 0.65;
    const progressX = (width - progressW) / 2;
    const progressY = by + boxH + 42 * resScale;
    const pct = Math.min(1.0, playbackTime / Math.max(1, config.audio.duration || 30));

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(progressX, progressY, progressW, 3);
    ctx.fillStyle = primary;
    ctx.fillRect(progressX, progressY, progressW * pct, 3);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(progressX + progressW * pct, progressY + 1.5, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.restore();
  }

  private renderTunnelPortal(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    _freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState,
    playbackTime: number
  ): void {
    const primary = config.bars.primaryColor || '#0ea5e9';
    const accent = config.bars.accentColor || '#38bdf8';
    const resScale = Math.min(width, height) / 720;
    const glowMode = this.getGlowMode(config);
    const stageFont = this.getStageFont(config);

    ctx.save();

    const frameW = Math.min(width * 0.75, 720 * resScale);
    const frameH = Math.min(height * 0.72, 520 * resScale);
    const fx = (width - frameW) / 2;
    const fy = (height - frameH) / 2;

    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.5, 2.4 * resScale);
    ctx.shadowBlur = glowMode === 'studio_bloom' ? 8 : 0;
    ctx.shadowColor = primary;

    ctx.beginPath();
    const segments = 36;
    for (let i = 0; i <= segments; i++) {
      const x = fx + (i / segments) * frameW;
      const tVal = ((timeData[i % timeData.length] || 128) - 128) / 128;
      const y = fy + tVal * 11 * resScale * (1 + beatState.pulseDecay);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(fx + frameW, fy + frameH);
    for (let i = segments; i >= 0; i--) {
      const x = fx + (i / segments) * frameW;
      const tVal = ((timeData[(i + 18) % timeData.length] || 128) - 128) / 128;
      const y = fy + frameH + tVal * 11 * resScale * (1 + beatState.pulseDecay);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(fx, fy);
    ctx.closePath();
    ctx.stroke();

    ctx.shadowBlur = 0;

    // 3D Warping Cubes (capped to 45 cubes at 480p with zero shadowBlur overhead)
    const vpX = width / 2;
    const vpY = height / 2;
    const warpSpeed = 10 + beatState.beatIntensity * 42;
    const cubeLimit = config.preview?.resolution === '480p' ? 45 : this.warpCubes.length;

    for (let i = 0; i < cubeLimit; i++) {
      const cube = this.warpCubes[i];
      cube.z -= warpSpeed;
      if (cube.z <= 25) {
        cube.z = 900;
        cube.x = (Math.random() - 0.5) * 1100;
        cube.y = (Math.random() - 0.5) * 750;
      }

      const focal = 320 * resScale;
      const projX = vpX + (cube.x * focal) / cube.z;
      const projY = vpY + (cube.y * focal) / cube.z;
      const distScale = Math.min(4.2, focal / cube.z);
      const curSize = cube.size * distScale * (0.9 + beatState.pulseDecay * 0.4);

      if (projX < -50 || projX > width + 50 || projY < -50 || projY > height + 50) {
        continue;
      }

      ctx.save();
      ctx.translate(projX, projY);
      ctx.rotate(cube.rot + playbackTime * 0.4);
      ctx.fillStyle = i % 2 === 0 ? primary : accent;
      ctx.globalAlpha = Math.min(0.9, cube.alpha * distScale * 0.65);
      ctx.fillRect(-curSize / 2, -curSize / 2, curSize, curSize);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(-curSize / 2, -curSize / 2, curSize, curSize);
      ctx.restore();
    }

    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.max(16, Math.round(28 * resScale))}px '${stageFont}', sans-serif`;
    ctx.fillText((config.audio.trackTitle || 'PORTAL MIX').toUpperCase(), fx + 24 * resScale, fy + frameH - 28 * resScale);

    const mins = Math.floor(playbackTime / 60);
    const secs = Math.floor(playbackTime % 60).toString().padStart(2, '0');
    const timeStr = `${mins}:${secs}`;

    ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
    ctx.fillRect(fx + frameW - 96 * resScale, fy + frameH - 54 * resScale, 72 * resScale, 26 * resScale);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1;
    ctx.strokeRect(fx + frameW - 96 * resScale, fy + frameH - 54 * resScale, 72 * resScale, 26 * resScale);

    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.max(10, Math.round(13 * resScale))}px 'Space Mono', monospace`;
    ctx.fillText(timeStr, fx + frameW - 80 * resScale, fy + frameH - 36 * resScale);

    ctx.restore();
  }

  // =========================================================================
  // 5. TWIN BASS WOOFERS (Avee Gallery Template - image_be9f7c65.png)
  // Dual Subwoofers with Fiery Sunburst Spikes & Bottom Triple Sine Waves
  // =========================================================================
  private renderTwinWoofers(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    freqData: Uint8Array,
    timeData: Uint8Array,
    beatState: BeatDetectionState
  ): void {
    const woofer1X = width * 0.23;
    const woofer2X = width * 0.77;
    const wooferY = height * 0.42;
    const resScale = Math.min(width, height) / 720;
    const glowMode = this.getGlowMode(config);
    const stageFont = this.getStageFont(config);

    const baseR = Math.min(width * 0.145, 130 * resScale) * (config.layout.scale || 1.0);
    const activeR = baseR * (1.0 + beatState.bassEnergy * 0.32);

    ctx.save();

    const drawWoofer = (wx: number, wy: number) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.shadowBlur = 0;

      // Single shared radial gradient for all 44 sunburst flares (44x faster!)
      const flareGrad = ctx.createRadialGradient(0, 0, activeR + 8, 0, 0, activeR + 115 * resScale);
      flareGrad.addColorStop(0, '#ffffff');
      flareGrad.addColorStop(0.35, '#f59e0b');
      flareGrad.addColorStop(0.75, '#ef4444');
      flareGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');

      ctx.strokeStyle = flareGrad;
      ctx.lineWidth = Math.max(2, 3.5 * resScale);
      ctx.beginPath();

      const flareCount = 44;
      for (let i = 0; i < flareCount; i++) {
        const bin = Math.floor((i / flareCount) * (freqData.length * 0.35));
        const val = (freqData[bin] || 0) / 255;
        const flareH = Math.max(6, val * 100 * resScale * config.beatDetection.bassBoost * (0.85 + beatState.pulseDecay * 0.45));

        const angle = (i / flareCount) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        ctx.moveTo(cos * (activeR + 8), sin * (activeR + 8));
        ctx.lineTo(cos * (activeR + 8 + flareH), sin * (activeR + 8 + flareH));
      }
      ctx.stroke();

      // Speaker Outer Rubber Surround
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(0, 0, activeR + 10 * resScale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2, 3.5 * resScale);
      if (glowMode === 'studio_bloom') {
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#ef4444';
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Vibrating Speaker Cone
      const coneGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, activeR);
      coneGrad.addColorStop(0, '#0c0a09');
      coneGrad.addColorStop(0.6, '#292524');
      coneGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.arc(0, 0, activeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, activeR * 0.75, 0, Math.PI * 2);
      ctx.arc(0, 0, activeR * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      const capR = activeR * 0.35;
      const capGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, capR);
      capGrad.addColorStop(0, '#fca5a5');
      capGrad.addColorStop(0.4, '#dc2626');
      capGrad.addColorStop(1, '#450a0a');

      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.arc(0, 0, capR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    };

    drawWoofer(woofer1X, wooferY);
    drawWoofer(woofer2X, wooferY);

    // Bottom Triple Sinewave Ribbons (zero shadowBlur overhead)
    const ribbonY = height * 0.82;
    const waveCount = 64;
    const step = width / waveCount;
    ctx.shadowBlur = 0;

    const ribbons = [
      { color: '#ef4444', lw: 3, amp: 42 * resScale, yOff: 0, phase: 0, tOff: 0 },
      { color: '#ffffff', lw: 2.2, amp: 35 * resScale, yOff: -12 * resScale, phase: 1.2, tOff: 15 },
      { color: '#a855f7', lw: 1.8, amp: 28 * resScale, yOff: 14 * resScale, phase: 2.4, tOff: 30 }
    ];

    for (const r of ribbons) {
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lw;
      ctx.beginPath();
      for (let i = 0; i <= waveCount; i++) {
        const x = i * step;
        const tIdx = Math.floor(((i + r.tOff) / waveCount) * timeData.length) % timeData.length;
        const tVal = ((timeData[tIdx] || 128) - 128) / 128;
        const y = ribbonY + r.yOff + tVal * r.amp * (1.0 + beatState.pulseDecay * 0.7) + Math.sin(i * 0.18 + r.phase) * 14 * resScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Center Emblem with Dynamic Typography
    const centerBadgeX = width / 2;
    const centerBadgeY = height * 0.72;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(13, Math.round(19 * resScale))}px '${stageFont}', sans-serif`;
    ctx.fillText((config.centerBadge.badgeText || 'SUBWOOFERS').toUpperCase(), centerBadgeX, centerBadgeY + 18 * resScale);
    ctx.restore();

    ctx.restore();
  }

  private renderDragGuides(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    activeElement: string
  ): void {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);

    if (activeElement === 'visualizer') {
      const cx = (config.layout.visualizerPos.x / 100) * width;
      const cy = (config.layout.visualizerPos.y / 100) * height;
      const r = (config.bars.circleRadius || 130) * (config.layout.scale || 1.0) + 40;

      // Snapping crosshairs
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.stroke();

      // Bounding box
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
    } else if (activeElement === 'title') {
      const tx = (config.layout.titlePos.x / 100) * width;
      const ty = (config.layout.titlePos.y / 100) * height;
      ctx.strokeRect(tx - 10, ty - 35, 340, 60);
    } else {
      // Check if it's a custom overlay item
      const overlayItem = config.customOverlays.find((o) => o.id === activeElement);
      if (overlayItem) {
        const ox = (overlayItem.x / 100) * width;
        const oy = (overlayItem.y / 100) * height;
        const boxSize = 140 * (overlayItem.scale || 1.0);
        ctx.strokeRect(ox - boxSize / 2, oy - 28, boxSize, 56);
      }
    }

    ctx.restore();
  }

  /**
   * Computes a smoothed FFT frequency spectrum buffer with dual-rate attack/decay physics.
   * Kicks register instantly while bars glide down smoothly without steppy jitter.
   */
  private computeSmoothedFrequencies(freqData: Uint8Array, dt: number, fluidity: number): Uint8Array {
    if (!freqData || freqData.length === 0) return freqData;

    if (this.smoothedBars.length !== freqData.length) {
      this.smoothedBars = new Float32Array(freqData.length);
      for (let i = 0; i < freqData.length; i++) {
        this.smoothedBars[i] = (freqData[i] || 0) / 255;
      }
    }

    const result = new Uint8Array(freqData.length);
    const attackRate = Math.min(1.0, dt * 52); // rapid response on kick attack
    const fallRate = Math.min(1.0, dt * (13 * (1.05 - fluidity))); // liquid buttery falloff

    for (let i = 0; i < freqData.length; i++) {
      const raw = (freqData[i] || 0) / 255;
      if (raw > this.smoothedBars[i]) {
        this.smoothedBars[i] += (raw - this.smoothedBars[i]) * attackRate;
      } else {
        this.smoothedBars[i] += (raw - this.smoothedBars[i]) * fallRate;
      }
      result[i] = Math.min(255, Math.round(this.smoothedBars[i] * 255));
    }

    return result;
  }

  /**
   * Renders the running glow light / neon laser chaser along the corner frame edges.
   * Traces around the rounded perimeter with blazing hot head, fading trail, ambient bloom,
   * and responsive corner bracket accents that ignite when passed.
   */
  private renderRunningEdgeGlow(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    config: VisualizerConfig,
    beatState: BeatDetectionState,
    dt: number
  ): void {
    const edgeCfg = config.runningEdgeLight;
    if (!edgeCfg || !edgeCfg.enabled) return;

    const primaryColor = edgeCfg.color || config.bars.primaryColor || '#ff2a55';
    const secondaryColor = edgeCfg.secondaryColor || '#ffffff';
    const speed = edgeCfg.speed ?? 0.85;
    const thickness = edgeCfg.thickness ?? 4.0;
    const trailLength = Math.max(0.04, Math.min(0.45, edgeCfg.length ?? 0.18));
    const glowBlur = edgeCfg.glowBlur ?? 24;
    const margin = Math.max(8, edgeCfg.margin ?? 24);
    const cornerRadius = Math.max(0, edgeCfg.cornerRadius ?? 22);
    const beamCount = edgeCfg.beamCount || 2;
    const beatBoost = edgeCfg.beatBoost !== false;
    const cornerBrackets = edgeCfg.cornerBrackets !== false;

    // Bounding frame box
    const frameW = width - 2 * margin;
    const frameH = height - 2 * margin;
    if (frameW <= 20 || frameH <= 20) return;

    const x0 = margin;
    const y0 = margin;
    const R = Math.min(cornerRadius, frameW / 2, frameH / 2);

    // Perimeter segment lengths
    const L_top = frameW - 2 * R;
    const L_arc = (Math.PI / 2) * R;
    const L_right = frameH - 2 * R;
    const L_bot = frameW - 2 * R;
    const L_left = frameH - 2 * R;
    const perimeter = 2 * L_top + 2 * L_right + 4 * L_arc;

    if (perimeter <= 0) return;

    // Helper: evaluate (x, y) coordinate at normalized perimeter distance u in [0, 1)
    const getPointAtU = (u: number): { x: number; y: number } => {
      let normU = u % 1.0;
      if (normU < 0) normU += 1.0;
      let d = normU * perimeter;

      // 1. Top straight: left to right (from x0 + R to x0 + frameW - R)
      if (d <= L_top) {
        return { x: x0 + R + d, y: y0 };
      }
      d -= L_top;

      // 2. Top-right corner arc
      if (d <= L_arc) {
        const theta = -Math.PI / 2 + (R > 0 ? d / R : 0);
        return {
          x: x0 + frameW - R + R * Math.cos(theta),
          y: y0 + R + R * Math.sin(theta)
        };
      }
      d -= L_arc;

      // 3. Right straight: top to bottom
      if (d <= L_right) {
        return { x: x0 + frameW, y: y0 + R + d };
      }
      d -= L_right;

      // 4. Bottom-right corner arc
      if (d <= L_arc) {
        const theta = 0 + (R > 0 ? d / R : 0);
        return {
          x: x0 + frameW - R + R * Math.cos(theta),
          y: y0 + frameH - R + R * Math.sin(theta)
        };
      }
      d -= L_arc;

      // 5. Bottom straight: right to left
      if (d <= L_bot) {
        return { x: x0 + frameW - R - d, y: y0 + frameH };
      }
      d -= L_bot;

      // 6. Bottom-left corner arc
      if (d <= L_arc) {
        const theta = Math.PI / 2 + (R > 0 ? d / R : 0);
        return {
          x: x0 + R + R * Math.cos(theta),
          y: y0 + frameH - R + R * Math.sin(theta)
        };
      }
      d -= L_arc;

      // 7. Left straight: bottom to top
      if (d <= L_left) {
        return { x: x0, y: y0 + frameH - R - d };
      }
      d -= L_left;

      // 8. Top-left corner arc
      const theta = Math.PI + (R > 0 ? d / R : 0);
      return {
        x: x0 + R + R * Math.cos(theta),
        y: y0 + R + R * Math.sin(theta)
      };
    };

    // Advance running progress along perimeter
    const beatSpeedMult = beatBoost ? (1.0 + this.smoothBeatPulse * 2.2) : 1.0;
    this.runningEdgeProgress = (this.runningEdgeProgress + dt * (speed * 0.18) * beatSpeedMult) % 1.0;
    const glowMode = this.getGlowMode(config);

    ctx.save();

    // 1. Faint Guideway / Glass Frame Perimeter Track (zero shadowBlur overhead)
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = 0.18 + this.smoothBeatPulse * 0.12;
    ctx.shadowBlur = 0;

    ctx.beginPath();
    if (typeof (ctx as any).roundRect === 'function') {
      (ctx as any).roundRect(x0, y0, frameW, frameH, R);
    } else {
      ctx.strokeRect(x0, y0, frameW, frameH);
    }
    ctx.stroke();

    const beamHeads: { x: number; y: number }[] = [];

    // 2. Render Each Running Glow Chaser Beam (optimized 16 steps, no per-step shadowBlur!)
    const numSteps = 16;
    ctx.lineCap = 'round';
    for (let b = 0; b < beamCount; b++) {
      const headU = (this.runningEdgeProgress + b / beamCount) % 1.0;
      const headPt = getPointAtU(headU);
      beamHeads.push(headPt);

      for (let s = 1; s <= numSteps; s++) {
        const t0 = (s - 1) / numSteps;
        const t1 = s / numSteps;

        const uA = headU - (1.0 - t0) * trailLength;
        const uB = headU - (1.0 - t1) * trailLength;

        const ptA = getPointAtU(uA);
        const ptB = getPointAtU(uB);

        const segmentAlpha = Math.pow(t1, 1.8) * (0.72 + this.smoothBeatPulse * 0.25);
        const segWidth = thickness * (0.25 + 0.75 * t1);

        ctx.beginPath();
        ctx.moveTo(ptA.x, ptA.y);
        ctx.lineTo(ptB.x, ptB.y);

        ctx.lineWidth = segWidth;
        ctx.globalAlpha = segmentAlpha;
        ctx.strokeStyle = t1 > 0.85 ? secondaryColor : primaryColor;
        ctx.stroke();
      }

      // 3. Blazing Head Halo & White Core (lightweight circle halo, zero Gaussian blur unless studio_bloom)
      const headRadius = thickness * (1.05 + this.smoothBeatPulse * 0.35);

      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, headRadius * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = primaryColor;
      ctx.globalAlpha = 0.28 + this.smoothBeatPulse * 0.25;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, headRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 1.0;
      if (glowMode === 'studio_bloom') {
        ctx.shadowBlur = Math.min(10, glowBlur * 0.4);
        ctx.shadowColor = secondaryColor;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // 4. Crisp Corner Frame Brackets
    if (cornerBrackets) {
      const corners = [
        { x: x0, y: y0, dirX: 1, dirY: 1 },
        { x: x0 + frameW, y: y0, dirX: -1, dirY: 1 },
        { x: x0 + frameW, y: y0 + frameH, dirX: -1, dirY: -1 },
        { x: x0, y: y0 + frameH, dirX: 1, dirY: -1 }
      ];

      for (const corner of corners) {
        let minDist = 9999;
        for (const h of beamHeads) {
          const d = Math.hypot(h.x - corner.x, h.y - corner.y);
          if (d < minDist) minDist = d;
        }

        const proximity = Math.max(0, Math.min(1, 1 - minDist / 160));
        const bracketLen = 20 + proximity * 12 + this.smoothBeatPulse * 5;
        const bracketW = 2 + proximity * 2;

        ctx.lineWidth = bracketW;
        ctx.strokeStyle = proximity > 0.4 ? '#ffffff' : primaryColor;
        ctx.globalAlpha = 0.65 + proximity * 0.35;

        ctx.beginPath();
        ctx.moveTo(corner.x, corner.y + corner.dirY * bracketLen);
        ctx.lineTo(corner.x, corner.y);
        ctx.lineTo(corner.x + corner.dirX * bracketLen, corner.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

