import { ProfileSnapshot, VisualizerConfig } from '../types/visualizer';
import { DEFAULT_CONFIG, TEMPLATE_CONFIGS } from '../constants/presets';

const STORAGE_KEY = 'pulsecraft_snapshot_profiles_v2';

export const INITIAL_PROFILES: ProfileSnapshot[] = [
  {
    id: 'snap_dialekt_sunset',
    name: 'Dialekt Melodic Sunset',
    description: 'Avee Classic dual-wing with radiant corner glow, optimized for melodic house & trance.',
    createdAt: 1731300000000,
    updatedAt: 1731300000000,
    isBuiltIn: true,
    config: {
      ...DEFAULT_CONFIG,
      template: 'avee_classic',
      bars: {
        ...DEFAULT_CONFIG.bars,
        primaryColor: '#ff2a55',
        secondaryColor: '#ffffff',
        accentColor: '#38bdf8',
        glowStrength: 18,
        barCount: 96
      },
      runningEdgeLight: {
        ...DEFAULT_CONFIG.runningEdgeLight,
        enabled: true,
        color: '#ff2a55',
        speed: 0.95
      }
    }
  },
  {
    id: 'snap_phonk_reaper',
    name: 'Phonk Reaper 808',
    description: 'Aggressive spiky crown with violent bass kick reactions and chromatic glitch.',
    createdAt: 1731300100000,
    updatedAt: 1731300100000,
    isBuiltIn: true,
    config: {
      ...DEFAULT_CONFIG,
      template: 'phonk_crown',
      aspectRatio: '9:16',
      bars: {
        ...DEFAULT_CONFIG.bars,
        ...(TEMPLATE_CONFIGS.phonk_crown?.bars as any),
        primaryColor: '#8b5cf6',
        secondaryColor: '#06b6d4',
        accentColor: '#ffffff',
        glowStrength: 24
      },
      centerBadge: {
        ...DEFAULT_CONFIG.centerBadge,
        badgeText: 'REAPER',
        shape: 'shield',
        pulseIntensity: 1.45
      },
      beatDetection: {
        ...DEFAULT_CONFIG.beatDetection,
        sensitivity: 1.55,
        bassBoost: 2.6,
        bassShakeStrength: 0.85
      }
    }
  },
  {
    id: 'snap_cyber_horizon',
    name: 'Cyber Horizon HUD',
    description: 'Retro-futuristic ceiling and floor spectrum HUD with CRT scanlines.',
    createdAt: 1731300200000,
    updatedAt: 1731300200000,
    isBuiltIn: true,
    config: {
      ...DEFAULT_CONFIG,
      template: 'cyber_horizon',
      bars: {
        ...DEFAULT_CONFIG.bars,
        ...(TEMPLATE_CONFIGS.cyber_horizon?.bars as any),
        primaryColor: '#10b981',
        secondaryColor: '#06b6d4',
        accentColor: '#f59e0b',
        glowStrength: 20
      },
      overlays: {
        ...DEFAULT_CONFIG.overlays,
        crtScanlines: true,
        vhsEffect: true,
        chromaticAberration: true
      }
    }
  },
  {
    id: 'snap_trap_monolith',
    name: 'Midnight Trap Monolith',
    description: '360° circular radial spikes with explosive particle bursts on heavy sub kicks.',
    createdAt: 1731300300000,
    updatedAt: 1731300300000,
    isBuiltIn: true,
    config: {
      ...DEFAULT_CONFIG,
      template: 'trap_nation',
      bars: {
        ...DEFAULT_CONFIG.bars,
        ...(TEMPLATE_CONFIGS.trap_nation?.bars as any),
        primaryColor: '#ef4444',
        secondaryColor: '#ffffff',
        accentColor: '#f97316',
        glowStrength: 25
      },
      overlays: {
        ...DEFAULT_CONFIG.overlays,
        particles: true,
        particleCount: 80,
        particleBurstOnKick: true,
        particleColor: '#ff2a55'
      }
    }
  }
];

export class ProfileManager {
  public static loadProfiles(): ProfileSnapshot[] {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to parse saved profiles from localStorage', e);
    }

    // Seed defaults if nothing saved yet
    this.saveProfilesToStorage(INITIAL_PROFILES);
    return INITIAL_PROFILES;
  }

  public static saveProfile(
    name: string,
    description: string,
    currentConfig: VisualizerConfig
  ): ProfileSnapshot {
    const existing = this.loadProfiles();
    const newSnapshot: ProfileSnapshot = {
      id: `profile_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim() || `Profile ${existing.length + 1}`,
      description: description.trim() || 'Custom visualizer preset setup',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isBuiltIn: false,
      config: JSON.parse(JSON.stringify(currentConfig))
    };

    const updated = [newSnapshot, ...existing];
    this.saveProfilesToStorage(updated);
    return newSnapshot;
  }

  public static updateProfile(
    id: string,
    updates: { name?: string; description?: string; config?: VisualizerConfig }
  ): ProfileSnapshot[] {
    const existing = this.loadProfiles();
    const updated = existing.map((p) => {
      if (p.id === id) {
        return {
          ...p,
          name: updates.name !== undefined ? updates.name : p.name,
          description: updates.description !== undefined ? updates.description : p.description,
          config: updates.config ? JSON.parse(JSON.stringify(updates.config)) : p.config,
          updatedAt: Date.now()
        };
      }
      return p;
    });

    this.saveProfilesToStorage(updated);
    return updated;
  }

  public static deleteProfile(id: string): ProfileSnapshot[] {
    const existing = this.loadProfiles();
    const updated = existing.filter((p) => p.id !== id);
    this.saveProfilesToStorage(updated);
    return updated;
  }

  public static resetToDefaultProfiles(): ProfileSnapshot[] {
    this.saveProfilesToStorage(INITIAL_PROFILES);
    return INITIAL_PROFILES;
  }

  public static exportProfileAsJson(profile: ProfileSnapshot): void {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const cleanName = profile.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const filename = `pulsecraft_profile_${cleanName}.json`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  public static importProfileFromJson(jsonStr: string): ProfileSnapshot {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.config || !parsed.name) {
      throw new Error('Invalid PulseCraft profile format. Missing name or visualizer configuration.');
    }

    const imported: ProfileSnapshot = {
      id: `profile_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: `${parsed.name} (Imported)`,
      description: parsed.description || 'Imported visualizer setup profile',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isBuiltIn: false,
      config: parsed.config
    };

    const existing = this.loadProfiles();
    const updated = [imported, ...existing];
    this.saveProfilesToStorage(updated);
    return imported;
  }

  private static saveProfilesToStorage(profiles: ProfileSnapshot[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
    } catch (e) {
      console.error('Failed to save profiles to localStorage', e);
    }
  }
}

export const profileStorageService = ProfileManager;
