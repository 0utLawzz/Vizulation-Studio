import {
  AudioClipSegment,
  ExportFormatPreset,
  ProfileSnapshot,
  VisualizerConfig
} from '../types/visualizer';
import { loadSavedCustomFormats } from '../constants/exportFormats';
import { ProfileManager } from './profileManager';

const FORMATS_STORAGE_KEY = 'pulsecraft_saved_formats_v1';
const PROFILES_STORAGE_KEY = 'pulsecraft_snapshot_profiles_v2';

export interface PulseCraftProjectBundle {
  version: 'pulsecraft_project_v2';
  appName: 'PulseCraft Studio';
  exportedAt: string;
  config: VisualizerConfig;
  clips: AudioClipSegment[];
  customFormats: ExportFormatPreset[];
  profiles: ProfileSnapshot[];
}

export interface ImportedBundleResult {
  config: VisualizerConfig;
  clips: AudioClipSegment[];
  customFormats: ExportFormatPreset[];
  profiles: ProfileSnapshot[];
  summary: string;
}

/**
 * Serialize complete studio setup (visualizer config, marked clipper segments,
 * custom export format presets, and snapshot profiles) into a downloadable JSON file.
 */
export function exportProjectBundle(
  config: VisualizerConfig,
  clips: AudioClipSegment[] = []
): void {
  const customFormats = loadSavedCustomFormats();
  const profiles = ProfileManager.loadProfiles();

  const bundle: PulseCraftProjectBundle = {
    version: 'pulsecraft_project_v2',
    appName: 'PulseCraft Studio',
    exportedAt: new Date().toISOString(),
    config: JSON.parse(JSON.stringify(config)),
    clips: clips.map((c) => ({ ...c, blobUrl: undefined, status: 'idle' })),
    customFormats,
    profiles
  };

  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const cleanTitle = (config.audio?.trackTitle || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 40);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `pulsecraft_project_${cleanTitle}_${dateStamp}.json`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 800);
}

/**
 * Parse and validate a PulseCraft Studio .json project bundle, merging saved custom
 * formats & snapshot profiles back into localStorage and returning hydrated state.
 */
export function importProjectBundleFromJson(
  jsonText: string,
  fallbackConfig: VisualizerConfig
): ImportedBundleResult {
  const parsed = JSON.parse(jsonText);

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON project file.');
  }

  // Support both full project bundles and single ProfileSnapshot JSON files
  const isFullBundle = parsed.version === 'pulsecraft_project_v2' || Array.isArray(parsed.clips) || Array.isArray(parsed.customFormats);

  if (!parsed.config || typeof parsed.config !== 'object') {
    throw new Error('Missing visualizer configuration in project JSON.');
  }

  const hydratedConfig: VisualizerConfig = {
    ...fallbackConfig,
    ...parsed.config,
    audio: { ...fallbackConfig.audio, ...(parsed.config.audio || {}) },
    bars: { ...fallbackConfig.bars, ...(parsed.config.bars || {}) },
    centerBadge: { ...fallbackConfig.centerBadge, ...(parsed.config.centerBadge || {}) },
    background: { ...fallbackConfig.background, ...(parsed.config.background || {}) },
    beatDetection: { ...fallbackConfig.beatDetection, ...(parsed.config.beatDetection || {}) },
    overlays: { ...fallbackConfig.overlays, ...(parsed.config.overlays || {}) },
    preview: { ...fallbackConfig.preview, ...(parsed.config.preview || {}) },
    layout: { ...fallbackConfig.layout, ...(parsed.config.layout || {}) },
    transitions: { ...fallbackConfig.transitions, ...(parsed.config.transitions || {}) }
  };

  let mergedFormats = loadSavedCustomFormats();
  if (isFullBundle && Array.isArray(parsed.customFormats)) {
    const existingIds = new Set(mergedFormats.map((f) => f.id));
    const incoming = parsed.customFormats.filter(
      (f: unknown): f is ExportFormatPreset =>
        Boolean(f && typeof f === 'object' && 'id' in f && 'name' in f)
    );
    for (const fmt of incoming) {
      if (!existingIds.has(fmt.id)) {
        mergedFormats = [fmt, ...mergedFormats];
      }
    }
    try {
      localStorage.setItem(FORMATS_STORAGE_KEY, JSON.stringify(mergedFormats));
    } catch (e) {
      console.warn('Could not persist imported formats to localStorage', e);
    }
  }

  let mergedProfiles = ProfileManager.loadProfiles();
  if (isFullBundle && Array.isArray(parsed.profiles)) {
    const existingProfileIds = new Set(mergedProfiles.map((p) => p.id));
    const incomingProfiles = parsed.profiles.filter(
      (p: unknown): p is ProfileSnapshot =>
        Boolean(p && typeof p === 'object' && 'id' in p && 'config' in p && 'name' in p)
    );
    for (const prof of incomingProfiles) {
      if (!existingProfileIds.has(prof.id)) {
        mergedProfiles = [prof, ...mergedProfiles];
      }
    }
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(mergedProfiles));
    } catch (e) {
      console.warn('Could not persist imported profiles to localStorage', e);
    }
  }

  const hydratedClips: AudioClipSegment[] = Array.isArray(parsed.clips)
    ? parsed.clips.map((c: AudioClipSegment) => ({
        ...c,
        status: 'idle',
        blobUrl: undefined
      }))
    : [];

  return {
    config: hydratedConfig,
    clips: hydratedClips,
    customFormats: mergedFormats,
    profiles: mergedProfiles,
    summary: `Imported setup (${hydratedClips.length} clips · ${mergedFormats.length} custom formats · ${mergedProfiles.length} snapshots)`
  };
}
