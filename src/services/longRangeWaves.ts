/** Full-stage ripple simulation shared by live preview and fixed-step video export.
 * The wave stores normalized coordinates, so resizing and portrait renders remain correct.
 */
export type WaveOptions = {
  enabled?: boolean;
  reach?: number;
  duration?: number;
  intensity?: number;
};

type Wave = {
  x: number; y: number; age: number; duration: number;
  reach: number; strength: number;
};

export type WaveRing = {
  x: number; y: number; radius: number; alpha: number; width: number;
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const finite = (n: number | undefined, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? n : fallback;

export class LongRangeWaves {
  private waves: Wave[] = [];
  private beatHeld = false;

  step(dt: number, isBeat: boolean, beatIntensity: number, x: number, y: number, options: WaveOptions): void {
    if (!options.enabled) {
      this.waves = [];
      this.beatHeld = false;
      return;
    }
    const elapsed = Math.max(0, finite(dt, 0));
    for (const wave of this.waves) wave.age += elapsed;
    this.waves = this.waves.filter(wave => wave.age < wave.duration);

    // A held beat flag must not spawn a new ripple every render frame.
    if (isBeat && !this.beatHeld) {
      this.waves.push({
        x: clamp(finite(x, 0.5), 0, 1),
        y: clamp(finite(y, 0.5), 0, 1),
        age: 0,
        duration: clamp(finite(options.duration, 1.8), 0.8, 3),
        reach: clamp(finite(options.reach, 1), 0.5, 1.25),
        strength: clamp(finite(options.intensity, 0.75), 0.1, 1) *
          (0.35 + 0.65 * clamp(finite(beatIntensity, 1), 0, 1))
      });
      if (this.waves.length > 12) this.waves.shift();
    }
    this.beatHeld = isBeat;
  }

  rings(width: number, height: number): WaveRing[] {
    if (width <= 0 || height <= 0) return [];
    const size = Math.min(width, height);
    return this.waves.map(wave => {
      const x = wave.x * width, y = wave.y * height;
      const farthestCorner = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const p = wave.age / wave.duration;
      const startRadius = size * 0.055;
      // Travel all the way to the chosen reach by 82% of the lifetime; then fade beyond it.
      const radius = startRadius + (farthestCorner * wave.reach - startRadius) * (p / 0.82);
      const entrance = Math.min(1, 0.4 + p * 12);
      const exit = Math.min(1, (1 - p) / 0.25);
      return {
        x, y, radius,
        alpha: wave.strength * entrance * exit * (1 - 0.42 * p),
        width: Math.max(1.25, size * (0.0025 + 0.004 * p))
      };
    });
  }
}
