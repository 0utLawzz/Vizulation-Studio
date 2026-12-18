import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  AudioClipSegment,
  ExportFormatPreset,
  VisualizerConfig,
  AspectRatio,
  TemplateId,
  BatchQueueItem,
  ExportHistoryItem,
  SuggestedHitPoint
} from '../types/visualizer';
import {
  DEFAULT_FORMAT_PRESETS,
  loadSavedCustomFormats,
  saveCustomFormat,
  deleteSavedCustomFormat,
  formatLongTime,
  estimateClipFileSize
} from '../constants/exportFormats';
import { AudioEngine } from '../services/audioEngine';
import { VideoExporter } from '../services/videoExporter';
import { BeatDetector } from '../services/beatDetector';
import { VisualizerRenderer } from '../services/visualizerRenderer';
import { generateSyntheticTestFrame } from '../services/bpmTransitionMatcher';
import { exportProjectBundle, importProjectBundleFromJson } from '../services/projectBundle';
import { TEMPLATE_CONFIGS } from '../constants/presets';
import { BatchQueue } from './BatchQueue';
import { MiniVisualizerPreview } from './MiniVisualizerPreview';
import { ExportHistoryPanel } from './ExportHistoryPanel';

interface LongAudioClipperPageProps {
  config: VisualizerConfig;
  onUpdateConfig: React.Dispatch<React.SetStateAction<VisualizerConfig>>;
  audioEngine: AudioEngine;
  videoExporter: VideoExporter;
  renderer?: VisualizerRenderer;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  bgMedia: HTMLImageElement | HTMLVideoElement | null;
  logoImage?: HTMLImageElement | null;
  onSwitchToStudio: () => void;
  playbackTime: number;
  duration: number;
  isPlaying: boolean;
  onTogglePlay: () => Promise<void>;
  onSeek: (timeSec: number) => void;
  onUploadAudioFile: (file: File) => void;
  audioMediaRef: React.RefObject<HTMLAudioElement | null>;
  videoMediaRef: React.RefObject<HTMLVideoElement | null>;
  decodedAudioBuffer?: AudioBuffer | null;
  waveformPeaks?: number[];
  isDecodingPcm?: boolean;
  onDecodeTrackUrl?: (url: string, trackKey: string) => Promise<void>;
  clips?: AudioClipSegment[];
  onUpdateClips?: React.Dispatch<React.SetStateAction<AudioClipSegment[]>>;
  onRestoreProject?: (config: VisualizerConfig, clips: AudioClipSegment[]) => void;
  onNotify?: (msg: string) => void;
}

const DIALEKT_SAMPLE_URL = '/assets/aistudio/DIALEKT_RADIO__351__mp3cut.net__776115a6.mp3';

export const LongAudioClipperPage: React.FC<LongAudioClipperPageProps> = ({
  config,
  onUpdateConfig,
  audioEngine,
  videoExporter,
  renderer,
  canvasRef,
  bgMedia,
  logoImage = null,
  onSwitchToStudio,
  playbackTime,
  duration,
  isPlaying,
  onTogglePlay,
  onSeek,
  onUploadAudioFile,
  audioMediaRef,
  videoMediaRef,
  decodedAudioBuffer = null,
  waveformPeaks = [],
  isDecodingPcm = false,
  onDecodeTrackUrl,
  clips: clipsProp,
  onUpdateClips,
  onRestoreProject,
  onNotify
}) => {
  void canvasRef;
  void renderer;

  const [skipPreviewWindow, setSkipPreviewWindow] = useState<boolean>(true);
  const [savedPresets, setSavedPresets] = useState<ExportFormatPreset[]>(() =>
    loadSavedCustomFormats()
  );
  const [selectedFormatId, setSelectedFormatId] = useState<string>('tiktok_reels_60');
  const [presetCategory, setPresetCategory] = useState<'defaults' | 'saved'>('defaults');

  // Custom Preset Modal
  const [isNewPresetOpen, setIsNewPresetOpen] = useState(false);
  const [customPresetName, setCustomPresetName] = useState('');
  const [customPresetRatio, setCustomPresetRatio] = useState<AspectRatio>('9:16');
  const [customPresetFps, setCustomPresetFps] = useState<24 | 30 | 60>(60);
  const [customPresetBitrate, setCustomPresetBitrate] = useState<number>(12000000);
  const [customPresetTemplate, setCustomPresetTemplate] = useState<TemplateId>('phonk_crown');

  // Marked Clips State (uses lifted App state if supplied, with local fallback)
  const [localClips, setLocalClips] = useState<AudioClipSegment[]>([
    {
      id: 'clip_demo_1',
      name: 'Part 01: High Energy Drop (Hook)',
      startTime: 0,
      endTime: Math.min(30, Math.max(10, duration)),
      aspectRatio: '9:16',
      template: 'phonk_crown',
      fps: 60,
      bitrateBps: 12000000,
      status: 'idle',
      createdAt: Date.now()
    }
  ]);

  const clips = clipsProp ?? localClips;
  const setClips = onUpdateClips ?? setLocalClips;

  // Selected clip for Mini-Visualizer Preview
  const [selectedPreviewClipId, setSelectedPreviewClipId] = useState<string>(
    () => clips[0]?.id || 'clip_demo_1'
  );

  // Current Mark In & Mark Out markers
  const [markIn, setMarkIn] = useState<number>(0);
  const [markOut, setMarkOut] = useState<number>(() => Math.min(30, Math.max(15, duration)));

  // Timeline Zoom & Pan (1x to 30x)
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [timelineScrollRatio, setTimelineScrollRatio] = useState<number>(0);

  // Active clip loop preview state
  const [previewingClipId, setPreviewingClipId] = useState<string | null>(null);

  // Sidebar Tab Switcher: 'preview' | 'queue' | 'history' | 'hits'
  const [activeSidebarTab, setActiveSidebarTab] = useState<
    'preview' | 'queue' | 'history' | 'hits'
  >('preview');

  // Batch Queue State
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>(() => {
    const first = clips[0];
    if (!first) return [];
    return [
      {
        id: 'task_demo_1',
        clipId: first.id,
        name: first.name,
        startTime: first.startTime,
        endTime: first.endTime,
        aspectRatio: first.aspectRatio,
        template: first.template,
        fps: first.fps,
        bitrateBps: first.bitrateBps,
        status: 'pending',
        progressPercent: 0,
        queuedAt: Date.now()
      }
    ];
  });
  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [currentExportingTaskId, setCurrentExportingTaskId] = useState<string | null>(null);
  const [batchOverallProgress, setBatchOverallProgress] = useState(0);

  // Export History (Session Storage Vault)
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>(() => {
    try {
      const raw = sessionStorage.getItem('pulsecraft_session_exports_v1');
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignored
    }
    return [];
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('pulsecraft_session_exports_v1', JSON.stringify(exportHistory));
    } catch {
      // Ignored
    }
  }, [exportHistory]);

  // Automatic Beat & PCM Drop Detection
  const beatDetector = useMemo(() => new BeatDetector(), []);
  const [suggestedHits, setSuggestedHits] = useState<SuggestedHitPoint[]>(() =>
    beatDetector.generateSuggestedHits(duration || 60, config.audio.bpm || 128)
  );
  const [isPcmAnalyzedHits, setIsPcmAnalyzedHits] = useState<boolean>(false);

  // Re-analyze real decoded PCM drops whenever buffer loads, or fall back to BPM grid
  useEffect(() => {
    if (decodedAudioBuffer) {
      const pcmHits = beatDetector.detectDropsFromAudioBuffer(decodedAudioBuffer);
      setSuggestedHits(pcmHits);
      setIsPcmAnalyzedHits(true);
    } else if (duration > 0) {
      setSuggestedHits(beatDetector.generateSuggestedHits(duration, config.audio.bpm || 128));
      setIsPcmAnalyzedHits(false);
    }
  }, [decodedAudioBuffer, duration, config.audio.bpm, beatDetector]);

  // Video Preview Modal Data
  const [previewModalVideo, setPreviewModalVideo] = useState<{
    isOpen: boolean;
    name: string;
    blobUrl: string;
    sizeMb: number;
    filename: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectImportInputRef = useRef<HTMLInputElement | null>(null);
  const macroTimelineRef = useRef<HTMLDivElement | null>(null);
  const zoomTimelineRef = useRef<HTMLDivElement | null>(null);

  // Keep selectedPreviewClipId pointing to a valid clip
  useEffect(() => {
    if (clips.length > 0 && !clips.some((c) => c.id === selectedPreviewClipId)) {
      setSelectedPreviewClipId(clips[0].id);
    }
  }, [clips, selectedPreviewClipId]);

  // Active format preset resolution
  const activePreset = useMemo(() => {
    const all = [...DEFAULT_FORMAT_PRESETS, ...savedPresets];
    return all.find((p) => p.id === selectedFormatId) || DEFAULT_FORMAT_PRESETS[0];
  }, [selectedFormatId, savedPresets]);

  // Active clip object for Mini-Visualizer Preview
  const activePreviewClip = useMemo<AudioClipSegment | null>(() => {
    return clips.find((c) => c.id === selectedPreviewClipId) || clips[0] || null;
  }, [clips, selectedPreviewClipId]);

  // Downsampled real PCM bars for Macro Overview & Precision Zoom Viewport
  const safeDuration = Math.max(1, duration);
  const visibleWindowDuration = safeDuration / zoomLevel;
  const maxWindowStart = Math.max(0, safeDuration - visibleWindowDuration);
  const windowStart = zoomLevel <= 1 ? 0 : timelineScrollRatio * maxWindowStart;
  const windowEnd = windowStart + visibleWindowDuration;

  const macroWaveformBars = useMemo(() => {
    if (!waveformPeaks || waveformPeaks.length === 0) return [];
    return audioEngine.sliceWaveformPeaks(waveformPeaks, 0, 1, 150);
  }, [waveformPeaks, audioEngine]);

  const zoomedWaveformBars = useMemo(() => {
    if (!waveformPeaks || waveformPeaks.length === 0) return [];
    return audioEngine.sliceWaveformPeaks(
      waveformPeaks,
      windowStart / safeDuration,
      windowEnd / safeDuration,
      140
    );
  }, [waveformPeaks, windowStart, windowEnd, safeDuration, audioEngine]);

  // Keep markIn / markOut bounded
  useEffect(() => {
    if (duration > 0 && markOut > duration) {
      setMarkOut(duration);
    }
  }, [duration, markOut]);

  // Handle preview clip loop boundary
  useEffect(() => {
    if (!previewingClipId || !isPlaying) return;
    const clip = clips.find((c) => c.id === previewingClipId);
    if (!clip) return;

    if (playbackTime >= clip.endTime || playbackTime < clip.startTime - 0.2) {
      onSeek(clip.startTime);
    }
  }, [playbackTime, previewingClipId, isPlaying, clips, onSeek]);

  const handleSetZoomLevel = (z: number) => {
    setZoomLevel(z);
    if (z <= 1) {
      setTimelineScrollRatio(0);
    } else if (duration > 0) {
      const nextWindow = safeDuration / z;
      const nextMaxStart = Math.max(0.001, safeDuration - nextWindow);
      const targetStart = Math.max(0, Math.min(nextMaxStart, playbackTime - nextWindow * 0.5));
      setTimelineScrollRatio(targetStart / nextMaxStart);
    }
  };

  const handleCenterZoomOnPlayhead = () => {
    if (zoomLevel <= 1 || maxWindowStart <= 0) return;
    const targetStart = Math.max(
      0,
      Math.min(maxWindowStart, playbackTime - visibleWindowDuration * 0.5)
    );
    setTimelineScrollRatio(targetStart / maxWindowStart);
  };

  // Mark In / Mark Out at current playhead
  const handleSetMarkInCurrent = () => {
    const newIn = Math.max(0, parseFloat(playbackTime.toFixed(1)));
    setMarkIn(newIn);
    if (newIn >= markOut) {
      setMarkOut(Math.min(duration, newIn + 30));
    }
  };

  const handleSetMarkOutCurrent = () => {
    const newOut = Math.min(duration, parseFloat(playbackTime.toFixed(1)));
    if (newOut > markIn) {
      setMarkOut(newOut);
    } else {
      setMarkOut(Math.min(duration, markIn + 15));
    }
  };

  // Quick preset clip add (+15s, +30s, +60s)
  const handleAddQuickClip = (lengthSec: number, label: string) => {
    const start = Math.max(0, parseFloat(playbackTime.toFixed(1)));
    const end = Math.min(duration, start + lengthSec);
    const newClip: AudioClipSegment = {
      id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: `Part ${clips.length + 1}: ${label} (${Math.round(end - start)}s)`,
      startTime: start,
      endTime: end,
      aspectRatio: activePreset.aspectRatio,
      template: activePreset.template,
      fps: activePreset.fps,
      bitrateBps: activePreset.bitrateBps,
      status: 'idle',
      createdAt: Date.now()
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedPreviewClipId(newClip.id);
  };

  // Add Clip from current Mark In / Mark Out range
  const handleAddMarkedClip = () => {
    const start = Math.min(markIn, markOut);
    const end = Math.max(markIn, markOut);
    if (end - start < 0.5) return;

    const newClip: AudioClipSegment = {
      id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: `Part ${clips.length + 1}: Cut (${formatLongTime(start)} → ${formatLongTime(end)})`,
      startTime: parseFloat(start.toFixed(1)),
      endTime: parseFloat(end.toFixed(1)),
      aspectRatio: activePreset.aspectRatio,
      template: activePreset.template,
      fps: activePreset.fps,
      bitrateBps: activePreset.bitrateBps,
      status: 'idle',
      createdAt: Date.now()
    };

    setClips((prev) => [...prev, newClip]);
    setSelectedPreviewClipId(newClip.id);
  };

  // Batch Queue Controls
  const handleAddToBatchQueue = (clip: AudioClipSegment) => {
    const newTask: BatchQueueItem = {
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      clipId: clip.id,
      name: clip.name,
      startTime: clip.startTime,
      endTime: clip.endTime,
      aspectRatio: clip.aspectRatio,
      template: clip.template,
      fps: clip.fps,
      bitrateBps: clip.bitrateBps,
      status: 'pending',
      progressPercent: 0,
      queuedAt: Date.now()
    };
    setBatchQueue((prev) => [...prev, newTask]);
    setActiveSidebarTab('queue');
    onNotify?.(`Queued "${clip.name}"`);
  };

  const handleAddAllToBatchQueue = () => {
    const newTasks: BatchQueueItem[] = clips.map((c, i) => ({
      id: `task_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
      clipId: c.id,
      name: c.name,
      startTime: c.startTime,
      endTime: c.endTime,
      aspectRatio: c.aspectRatio,
      template: c.template,
      fps: c.fps,
      bitrateBps: c.bitrateBps,
      status: 'pending',
      progressPercent: 0,
      queuedAt: Date.now() + i
    }));
    setBatchQueue((prev) => [...prev, ...newTasks]);
    setActiveSidebarTab('queue');
    onNotify?.(`Added ${newTasks.length} clips to batch queue`);
  };

  const handleRemoveFromBatchQueue = (id: string) => {
    setBatchQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearBatchQueue = () => {
    setBatchQueue([]);
  };

  // Clip CRUD
  const handleDeleteClip = (id: string) => {
    const remaining = clips.filter((c) => c.id !== id);
    setClips(remaining);
    if (previewingClipId === id) setPreviewingClipId(null);
    if (selectedPreviewClipId === id && remaining.length > 0) {
      setSelectedPreviewClipId(remaining[0].id);
    }
  };

  const handleDuplicateClip = (clip: AudioClipSegment) => {
    const newClip: AudioClipSegment = {
      ...clip,
      id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: `${clip.name} (Copy)`,
      status: 'idle',
      blobUrl: undefined,
      createdAt: Date.now()
    };
    setClips((prev) => [...prev, newClip]);
  };

  const handleUpdateClip = (id: string, updates: Partial<AudioClipSegment>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
  };

  // Preview / Loop Clip audio
  const handleTogglePreviewClip = (clip: AudioClipSegment) => {
    setSelectedPreviewClipId(clip.id);
    if (previewingClipId === clip.id && isPlaying) {
      onTogglePlay();
      setPreviewingClipId(null);
    } else {
      setPreviewingClipId(clip.id);
      onSeek(clip.startTime);
      if (!isPlaying) {
        onTogglePlay();
      }
    }
  };

  // Macro Timeline Click to seek anywhere
  const handleMacroTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!macroTimelineRef.current || duration <= 0) return;
    const rect = macroTimelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  // Zoom Precision Scrubber Click mapped to zoomed viewport
  const handleZoomTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomTimelineRef.current || duration <= 0) return;
    const rect = zoomTimelineRef.current.getBoundingClientRect();
    const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = windowStart + clickRatio * visibleWindowDuration;
    onSeek(Math.max(0, Math.min(duration, targetTime)));
  };

  // Snap Mark In or Mark Out to nearest suggested hit/drop
  const handleSnapToNearestHit = (type: 'in' | 'out') => {
    if (suggestedHits.length === 0) return;
    const target = type === 'in' ? markIn : markOut;
    let closest = suggestedHits[0];
    let minDiff = Math.abs(closest.time - target);

    for (const hit of suggestedHits) {
      const diff = Math.abs(hit.time - target);
      if (diff < minDiff) {
        minDiff = diff;
        closest = hit;
      }
    }

    if (type === 'in') {
      setMarkIn(closest.time);
      onSeek(closest.time);
    } else {
      setMarkOut(closest.time);
      onSeek(closest.time);
    }
  };

  const handleCreateClipFromHit = (hit: SuggestedHitPoint) => {
    const start = hit.time;
    const end = Math.min(duration, start + 30);
    const newClip: AudioClipSegment = {
      id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: `${hit.label} Cut (${formatLongTime(start)} → ${formatLongTime(end)})`,
      startTime: start,
      endTime: end,
      aspectRatio: activePreset.aspectRatio,
      template: activePreset.template,
      fps: activePreset.fps,
      bitrateBps: activePreset.bitrateBps,
      status: 'idle',
      createdAt: Date.now()
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedPreviewClipId(newClip.id);
    onSeek(start);
  };

  // Scan real PCM drops if buffer exists, else BPM grid fallback
  const handleScanBeatsAndDrops = () => {
    if (decodedAudioBuffer) {
      const hits = beatDetector.detectDropsFromAudioBuffer(decodedAudioBuffer);
      setSuggestedHits(hits);
      setIsPcmAnalyzedHits(true);
      onNotify?.(`PCM Drop Scan found ${hits.length} energy peaks`);
    } else {
      const hits = beatDetector.generateSuggestedHits(duration, config.audio.bpm || 128);
      setSuggestedHits(hits);
      setIsPcmAnalyzedHits(false);
      onNotify?.(`Scanned ${hits.length} BPM bar markers`);
    }
    setActiveSidebarTab('hits');
  };

  // Save/Delete Custom Format Preset
  const handleSaveCustomPreset = () => {
    if (!customPresetName.trim()) return;
    const newPreset = saveCustomFormat({
      name: customPresetName.trim(),
      description: `${customPresetRatio} · ${customPresetFps} FPS · ${(
        customPresetBitrate / 1000000
      ).toFixed(0)} Mbps · ${customPresetTemplate}`,
      platform: 'custom',
      aspectRatio: customPresetRatio,
      fps: customPresetFps,
      bitrateBps: customPresetBitrate,
      template: customPresetTemplate
    });
    setSavedPresets(loadSavedCustomFormats());
    setSelectedFormatId(newPreset.id);
    setPresetCategory('saved');
    setIsNewPresetOpen(false);
    setCustomPresetName('');
    onNotify?.(`Saved format "${newPreset.name}"`);
  };

  const handleDeleteCustomPreset = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteSavedCustomFormat(id);
    const remaining = loadSavedCustomFormats();
    setSavedPresets(remaining);
    if (selectedFormatId === id) {
      setSelectedFormatId(DEFAULT_FORMAT_PRESETS[0].id);
    }
  };

  const handleApplyFormatToAllClips = () => {
    setClips((prev) =>
      prev.map((c) => ({
        ...c,
        aspectRatio: activePreset.aspectRatio,
        fps: activePreset.fps,
        bitrateBps: activePreset.bitrateBps,
        template: activePreset.template
      }))
    );
    onNotify?.(`Applied ${activePreset.name} to all clips`);
  };

  // Full Project JSON Export / Import
  const handleExportProjectJson = () => {
    exportProjectBundle(config, clips);
    onNotify?.('Exported full PulseCraft .JSON project bundle');
  };

  const handleImportProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importProjectBundleFromJson(text, config);
      setSavedPresets(loadSavedCustomFormats());
      if (onRestoreProject) {
        onRestoreProject(result.config, result.clips);
      } else {
        onUpdateConfig(result.config);
        if (result.clips.length > 0) setClips(result.clips);
      }
      onNotify?.(result.summary);
    } catch (err) {
      console.error('JSON bundle import failed:', err);
      onNotify?.('Invalid PulseCraft .JSON bundle');
    } finally {
      e.target.value = '';
    }
  };

  // Load Dialekt Radio 351 sample + decode PCM waveform
  const handleLoadDialektSample = () => {
    onUpdateConfig((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        trackTitle: 'Dialekt Radio 351 (All What You Need)',
        artistName: 'Sultan + Shepard / Dialekt',
        bpm: 124,
        duration: 237,
        sourceUrl: DIALEKT_SAMPLE_URL
      }
    }));

    if (audioMediaRef.current) {
      const audio = audioMediaRef.current;
      if (!audio.src.endsWith(DIALEKT_SAMPLE_URL) && audio.src !== DIALEKT_SAMPLE_URL) {
        audio.src = DIALEKT_SAMPLE_URL;
        audio.load();
      }
      audio.currentTime = 0;
      audioEngine.attachMediaElement(audio);
    }

    onDecodeTrackUrl?.(DIALEKT_SAMPLE_URL, 'dialekt_351');

    const dialektClips: AudioClipSegment[] = [
      {
        id: 'clip_dialekt_1',
        name: 'Part 01: Melodic House Intro (0:00 - 0:30)',
        startTime: 0,
        endTime: 30,
        aspectRatio: '9:16',
        template: 'avee_classic',
        fps: 60,
        bitrateBps: 12000000,
        status: 'idle',
        createdAt: Date.now()
      },
      {
        id: 'clip_dialekt_2',
        name: 'Part 02: Progressive Bass Drop (1:02 - 1:32)',
        startTime: 62,
        endTime: 92,
        aspectRatio: '9:16',
        template: 'phonk_crown',
        fps: 60,
        bitrateBps: 12000000,
        status: 'idle',
        createdAt: Date.now() + 1
      },
      {
        id: 'clip_dialekt_3',
        name: 'Part 03: Peak Energy Climax (2:15 - 2:45)',
        startTime: 135,
        endTime: 165,
        aspectRatio: '16:9',
        template: 'cyber_horizon',
        fps: 60,
        bitrateBps: 14000000,
        status: 'idle',
        createdAt: Date.now() + 2
      }
    ];
    setClips(dialektClips);
    setSelectedPreviewClipId(dialektClips[0].id);
    setMarkIn(0);
    setMarkOut(30);
    onNotify?.('Loaded Dialekt Radio 351 sample');
  };

  // Load 72-Minute DJ Session Demo
  const handleLoadDemoLongAudio = () => {
    onUpdateConfig((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        trackTitle: 'Ibiza Sunset Horizon (72-Minute Live Festival Set)',
        artistName: 'PulseCraft Resident DJ',
        bpm: 128,
        duration: 4320
      }
    }));

    const demoClips: AudioClipSegment[] = [
      {
        id: 'clip_mix_1',
        name: 'Part 01: Sunset Intro & Melodic Chords',
        startTime: 15,
        endTime: 45,
        aspectRatio: '9:16',
        template: 'avee_classic',
        fps: 60,
        bitrateBps: 12000000,
        status: 'idle',
        createdAt: Date.now()
      },
      {
        id: 'clip_mix_2',
        name: 'Part 02: 15-Minute Peak Drop (TikTok Viral)',
        startTime: 920,
        endTime: 950,
        aspectRatio: '9:16',
        template: 'phonk_crown',
        fps: 60,
        bitrateBps: 12000000,
        status: 'idle',
        createdAt: Date.now() + 1
      },
      {
        id: 'clip_mix_3',
        name: 'Part 03: 35-Minute Synthwave Breakdown',
        startTime: 2130,
        endTime: 2190,
        aspectRatio: '16:9',
        template: 'cyber_horizon',
        fps: 60,
        bitrateBps: 14000000,
        status: 'idle',
        createdAt: Date.now() + 2
      },
      {
        id: 'clip_mix_4',
        name: 'Part 04: Hour-Mark Climax & Outro',
        startTime: 3600,
        endTime: 3645,
        aspectRatio: '1:1',
        template: 'twin_woofers',
        fps: 30,
        bitrateBps: 8000000,
        status: 'idle',
        createdAt: Date.now() + 3
      }
    ];
    setClips(demoClips);
    setSelectedPreviewClipId(demoClips[0].id);
    setMarkIn(920);
    setMarkOut(950);
    onNotify?.('Loaded 72-minute demo timeline');
  };

  // Send a specific clip to the Live Studio Stage
  const handleSendClipToStudio = (clip: AudioClipSegment) => {
    const templatePreset = TEMPLATE_CONFIGS[clip.template];
    onUpdateConfig((prev) => ({
      ...prev,
      template: clip.template,
      aspectRatio: clip.aspectRatio,
      bars: templatePreset?.bars ? { ...prev.bars, ...(templatePreset.bars as any) } : prev.bars,
      centerBadge: templatePreset?.centerBadge
        ? { ...prev.centerBadge, ...(templatePreset.centerBadge as any) }
        : prev.centerBadge,
      background: templatePreset?.background
        ? { ...prev.background, ...(templatePreset.background as any) }
        : prev.background,
      overlays: templatePreset?.overlays
        ? { ...prev.overlays, ...(templatePreset.overlays as any) }
        : prev.overlays,
      beatDetection: templatePreset?.beatDetection
        ? { ...prev.beatDetection, ...(templatePreset.beatDetection as any) }
        : prev.beatDetection
    }));
    onSeek(clip.startTime);
    onSwitchToStudio();
  };

  /**
   * Faster-than-realtime Headless Offscreen Clip Executor:
   * Uses WebCodecs H.264 + AAC + mp4-muxer when supported & AudioBuffer is decoded,
   * automatically falling back to real-time MediaRecorder WebM otherwise.
   */
  const renderClipInternal = async (
    clip: {
      id: string;
      name: string;
      startTime: number;
      endTime: number;
      template: TemplateId;
      aspectRatio: AspectRatio;
      fps: 24 | 30 | 60;
      bitrateBps: number;
    },
    onProgressUpdate?: (percent: number) => void
  ): Promise<Blob | null> => {
    const templateConfig = TEMPLATE_CONFIGS[clip.template];
    const clipConfig: VisualizerConfig = {
      ...config,
      template: clip.template,
      aspectRatio: clip.aspectRatio,
      fps: (clip.fps === 24 ? 30 : clip.fps) as 30 | 60,
      bars: templateConfig?.bars ? { ...config.bars, ...(templateConfig.bars as any) } : config.bars,
      centerBadge: templateConfig?.centerBadge
        ? { ...config.centerBadge, ...(templateConfig.centerBadge as any) }
        : config.centerBadge,
      background: templateConfig?.background
        ? { ...config.background, ...(templateConfig.background as any) }
        : config.background,
      overlays: templateConfig?.overlays
        ? { ...config.overlays, ...(templateConfig.overlays as any) }
        : config.overlays,
      beatDetection: templateConfig?.beatDetection
        ? { ...config.beatDetection, ...(templateConfig.beatDetection as any) }
        : config.beatDetection
    };

    const scale = config.exportQuality === '1080p' ? 1.0 : 0.6667;
    let w = Math.round(1920 * scale) & ~1;
    let h = Math.round(1080 * scale) & ~1;
    if (clip.aspectRatio === '9:16') {
      w = Math.round(1080 * scale) & ~1;
      h = Math.round(1920 * scale) & ~1;
    } else if (clip.aspectRatio === '1:1') {
      w = Math.round(1080 * scale) & ~1;
      h = Math.round(1080 * scale) & ~1;
    } else if (clip.aspectRatio === '4:5') {
      w = Math.round(1080 * scale) & ~1;
      h = Math.round(1350 * scale) & ~1;
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const offscreenCtx = offscreen.getContext('2d', { alpha: false });
    if (!offscreenCtx) return null;

    const exportRenderer = new VisualizerRenderer();
    const isZeroLoad = Boolean(config.preview?.zeroLoadTestMode);
    const clipDuration = Math.max(0.5, clip.endTime - clip.startTime);
    const fixedDt = 1 / (clip.fps || 30);

    // 1. Faster-than-realtime WebCodecs MP4 Path
    const mp4Codec = await VideoExporter.isWebCodecsMp4Supported(w, h, clip.fps);
    if (mp4Codec && (decodedAudioBuffer || isZeroLoad)) {
      const media = videoMediaRef.current || audioMediaRef.current;
      if (media && !media.paused) {
        media.pause();
      }
      audioEngine.resetOfflineAnalysis();

      try {
        const mp4Blob = await videoExporter.exportOfflineMp4(
          offscreen,
          (simTime) => {
            const analysis =
              isZeroLoad || !decodedAudioBuffer
                ? generateSyntheticTestFrame(simTime, clipConfig.audio.bpm || 128)
                : audioEngine.analyzeOfflineAtTime(
                    decodedAudioBuffer,
                    simTime,
                    clip.fps,
                    clipConfig.beatDetection.sensitivity,
                    clipConfig.beatDetection.bassBoost,
                    clipConfig.beatDetection.smoothing,
                    clipConfig.beatDetection.manualBeats || [],
                    clipConfig.beatDetection.syncMode || 'hybrid',
                    clipConfig.beatDetection.nudgeMs || 0,
                    clipConfig.beatDetection.subBassThreshold || 0.15,
                    clipConfig.beatDetection.decaySpeed || 0.88,
                    clipConfig.audio.bpm || 128
                  );

            exportRenderer.render(
              offscreenCtx,
              w,
              h,
              clipConfig,
              analysis.freqData,
              analysis.timeData,
              analysis.beatState,
              isZeroLoad ? null : bgMedia,
              logoImage,
              simTime,
              null,
              fixedDt
            );
          },
          {
            startTime: clip.startTime,
            durationSeconds: clipDuration,
            fps: clip.fps,
            bitrateBps: clip.bitrateBps,
            width: w,
            height: h,
            audioBuffer: isZeroLoad ? null : decodedAudioBuffer
          },
          (percent) => {
            onProgressUpdate?.(percent);
          }
        );
        return mp4Blob;
      } catch (err) {
        console.warn('Offline MP4 encode failed, attempting WebM fallback:', err);
        if (err instanceof Error && err.message.includes('cancelled')) {
          return null;
        }
      }
    }

    // 2. Real-time MediaRecorder WebM Fallback
    if (!isZeroLoad) {
      onSeek(clip.startTime);
      await new Promise((r) => setTimeout(r, 250));
      if (!isPlaying) {
        await onTogglePlay();
      }
    }

    const audioStream = isZeroLoad ? null : audioEngine.getStreamDestination()?.stream || null;
    const startPerf = performance.now();
    const drawFrame = () => {
      const elapsed = (performance.now() - startPerf) / 1000;
      const simTime = clip.startTime + elapsed;
      const analysis = isZeroLoad
        ? generateSyntheticTestFrame(simTime, clipConfig.audio.bpm || 128)
        : audioEngine.analyze(
            clipConfig.beatDetection.sensitivity,
            clipConfig.beatDetection.bassBoost,
            clipConfig.beatDetection.smoothing,
            simTime,
            clipConfig.beatDetection.manualBeats || [],
            clipConfig.beatDetection.syncMode || 'hybrid',
            clipConfig.beatDetection.nudgeMs || 0,
            clipConfig.beatDetection.subBassThreshold || 0.15,
            clipConfig.beatDetection.decaySpeed || 0.88
          );

      exportRenderer.render(
        offscreenCtx,
        w,
        h,
        clipConfig,
        analysis.freqData,
        analysis.timeData,
        analysis.beatState,
        isZeroLoad ? null : bgMedia,
        logoImage,
        simTime
      );
    };

    drawFrame();
    const frameInterval = Math.max(14, Math.round(1000 / clip.fps));
    const renderTimer = window.setInterval(drawFrame, frameInterval);

    try {
      const blob = await videoExporter.startExport(
        offscreen,
        audioStream,
        {
          durationSeconds: clipDuration,
          fps: clip.fps,
          bitrateBps: clip.bitrateBps,
          filename: `${clip.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.webm`
        },
        (percent) => {
          onProgressUpdate?.(percent);
        }
      );

      const media = videoMediaRef.current || audioMediaRef.current;
      if (media && !media.paused) {
        media.pause();
      }

      return blob;
    } catch (err) {
      console.error('Clip rendering failed', err);
      return null;
    } finally {
      window.clearInterval(renderTimer);
    }
  };

  // Single Clip Render
  const handleRenderSingleClip = async (clip: AudioClipSegment) => {
    if (isBatchExporting) return;

    handleUpdateClip(clip.id, { status: 'rendering' });

    const blob = await renderClipInternal(clip);

    if (blob) {
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const filename = `${clip.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
      const blobUrl = URL.createObjectURL(blob);
      const sizeMb = parseFloat((blob.size / (1024 * 1024)).toFixed(2));

      handleUpdateClip(clip.id, {
        status: 'completed',
        blobUrl,
        fileSizeMb: sizeMb
      });

      const historyItem: ExportHistoryItem = {
        id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        clipName: clip.name,
        filename,
        startTime: clip.startTime,
        endTime: clip.endTime,
        duration: clip.endTime - clip.startTime,
        aspectRatio: clip.aspectRatio,
        template: clip.template,
        fps: clip.fps,
        blobUrl,
        blobSizeMb: sizeMb,
        exportedAt: Date.now()
      };
      setExportHistory((prev) => [historyItem, ...prev]);

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      onNotify?.(`Exported ${ext.toUpperCase()} (${sizeMb} MB)`);

      if (!skipPreviewWindow) {
        setPreviewModalVideo({
          isOpen: true,
          name: clip.name,
          blobUrl,
          sizeMb,
          filename
        });
      } else {
        setActiveSidebarTab('history');
      }
    } else {
      handleUpdateClip(clip.id, { status: 'error' });
      onNotify?.('Clip export failed');
    }
  };

  // Sequential Batch Render Engine
  const handleStartBatchExport = async () => {
    const pendingTasks = batchQueue.filter((t) => t.status === 'pending');
    if (isBatchExporting || pendingTasks.length === 0) return;

    setIsBatchExporting(true);
    setBatchOverallProgress(0);

    for (let i = 0; i < batchQueue.length; i++) {
      const task = batchQueue[i];
      if (task.status === 'completed') continue;

      setCurrentExportingTaskId(task.id);
      setBatchQueue((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: 'rendering', progressPercent: 0 } : t))
      );

      const blob = await renderClipInternal(task, (pct) => {
        setBatchQueue((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, progressPercent: pct } : t))
        );
        const overall = ((i + pct / 100) / batchQueue.length) * 100;
        setBatchOverallProgress(overall);
      });

      if (blob) {
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        const filename = `${task.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
        const blobUrl = URL.createObjectURL(blob);
        const sizeMb = parseFloat((blob.size / (1024 * 1024)).toFixed(2));

        setBatchQueue((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  status: 'completed',
                  blobUrl,
                  blobSizeMb: sizeMb,
                  filename,
                  progressPercent: 100
                }
              : t
          )
        );

        const historyItem: ExportHistoryItem = {
          id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          clipName: task.name,
          filename,
          startTime: task.startTime,
          endTime: task.endTime,
          duration: task.endTime - task.startTime,
          aspectRatio: task.aspectRatio,
          template: task.template,
          fps: task.fps,
          blobUrl,
          blobSizeMb: sizeMb,
          exportedAt: Date.now()
        };
        setExportHistory((prev) => [historyItem, ...prev]);

        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        setBatchQueue((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, status: 'failed' } : t))
        );
      }

      await new Promise((r) => setTimeout(r, 400));
    }

    setIsBatchExporting(false);
    setCurrentExportingTaskId(null);
    setBatchOverallProgress(100);
    onNotify?.('Batch export sequence complete');
  };

  const handleCancelBatchExport = () => {
    videoExporter.cancelExport();
    setIsBatchExporting(false);
    setCurrentExportingTaskId(null);
    const media = videoMediaRef.current || audioMediaRef.current;
    if (media && !media.paused) media.pause();
  };

  const handleDownloadHistoryItem = (item: ExportHistoryItem) => {
    const a = document.createElement('a');
    a.href = item.blobUrl;
    a.download = item.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePreviewHistoryItem = (item: ExportHistoryItem) => {
    setPreviewModalVideo({
      isOpen: true,
      name: item.clipName,
      blobUrl: item.blobUrl,
      sizeMb: item.blobSizeMb,
      filename: item.filename
    });
  };

  const handleRemoveHistoryItem = (id: string) => {
    setExportHistory((prev) => prev.filter((h) => h.id !== id));
  };

  const handleClearHistory = () => {
    setExportHistory([]);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F2F1ED] text-black overflow-hidden">
      {/* 1. Swiss Brutalist Clipper Sub-Header Toolbar */}
      <header className="min-h-[56px] border-b-[1.5px] border-black bg-[#F7F6F2] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onSwitchToStudio}
            className="flex items-center gap-1.5 font-mono-tech text-[11px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black px-3 py-1.5 border-[1.5px] border-black transition-colors uppercase cursor-pointer shrink-0"
          >
            <span>←</span>
            <span>LIVE STUDIO</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <span className="font-mono-tech text-[10px] bg-black text-white font-bold px-1.5 py-0.5 uppercase tracking-wider shrink-0">
              MODULE.02
            </span>
            <span className="font-display-condensed text-base font-bold text-black uppercase tracking-wide truncate">
              60M+ CLIPPER & BATCH MP4 ENGINE
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <input
            type="file"
            ref={fileInputRef}
            accept="audio/*,video/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                onUploadAudioFile(e.target.files[0]);
              }
            }}
          />

          <input
            type="file"
            ref={projectImportInputRef}
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportProjectJson}
          />

          <button
            type="button"
            onClick={handleLoadDialektSample}
            className="font-mono-tech text-[11px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black px-2.5 py-1.5 transition-colors flex items-center gap-1 uppercase cursor-pointer"
            title="Load sample track Dialekt Radio 351"
          >
            <span>▶</span>
            <span>DIALEKT 351</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="font-mono-tech text-[11px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-2.5 py-1.5 transition-colors flex items-center gap-1.5 uppercase cursor-pointer"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <span>IMPORT AUDIO</span>
          </button>

          <button
            type="button"
            onClick={handleLoadDemoLongAudio}
            className="hidden md:inline-flex font-mono-tech text-[11px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-2.5 py-1.5 transition-colors uppercase cursor-pointer"
            title="Load a 72-minute live festival set demo to test scrubbing and clipping"
          >
            72-MIN DEMO
          </button>

          <div className="hidden sm:block h-5 w-[1.5px] bg-black/25 mx-0.5" />

          <button
            type="button"
            onClick={handleExportProjectJson}
            className="font-mono-tech text-[10px] font-bold bg-black hover:bg-[#FF3B00] text-white border-[1.5px] border-black px-2.5 py-1.5 transition-colors uppercase cursor-pointer"
            title="Download full project state, clips, presets, and snapshots as .json"
          >
            EXPORT .JSON
          </button>

          <button
            type="button"
            onClick={() => projectImportInputRef.current?.click()}
            className="font-mono-tech text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-2.5 py-1.5 transition-colors uppercase cursor-pointer"
            title="Restore project setup, clips, and saved presets from .json"
          >
            IMPORT .JSON
          </button>
        </div>
      </header>

      {/* 2. Main Scrollable Workspace */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
        {/* Section A: Master Audio Banner & High-Precision PCM Scrubber */}
        <section className="bg-[#F7F6F2] border-2 border-black shadow-[4px_4px_0_#FF3B00] p-4 sm:p-5 relative overflow-hidden">
          {/* Top Info Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b-[1.5px] border-black">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech text-[10px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 uppercase tracking-wider">
                  MASTER_AUDIO
                </span>
                <span className="font-mono-tech text-[10px] bg-black text-white font-bold px-1.5 py-0.5 uppercase">
                  {duration > 3600 ? '60M+ LONG-FORM' : 'STANDARD TRACK'}
                </span>
                {isDecodingPcm ? (
                  <span className="font-mono-tech text-[10px] bg-[#E9E8E3] border border-black text-black font-bold px-1.5 py-0.5 animate-pulse">
                    DECODING PCM...
                  </span>
                ) : decodedAudioBuffer ? (
                  <span className="font-mono-tech text-[10px] bg-[#E9E8E3] border border-black text-black font-bold px-1.5 py-0.5">
                    PCM BUFFER READY ({waveformPeaks.length} PEAKS)
                  </span>
                ) : null}
              </div>

              <h1 className="font-display-condensed text-2xl sm:text-3xl font-bold text-black uppercase tracking-tight mt-1.5 truncate">
                {config.audio.trackTitle || 'Audio Track'}
              </h1>

              <div className="font-mono-tech text-xs text-[#62615C] mt-0.5">
                ARTIST: <span className="text-black font-bold">{config.audio.artistName || 'Unknown Artist'}</span>{' '}
                · LENGTH:{' '}
                <span className="text-[#FF3B00] font-bold tabular-nums">
                  {formatLongTime(duration, false)}
                </span>{' '}
                <span className="tabular-nums">({Math.round(duration)}s)</span>
              </div>
            </div>

            {/* Playhead Time Counter & Transport Controls */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 bg-[#E9E8E3] p-3 border-[1.5px] border-black shrink-0">
              <div className="text-left sm:text-right">
                <div className="font-mono-tech text-[9px] text-[#62615C] uppercase font-bold tracking-wider">
                  PLAYHEAD_POS
                </div>
                <div className="font-mono-tech text-xl sm:text-2xl font-bold text-black tracking-tight tabular-nums">
                  {formatLongTime(playbackTime, true)}
                </div>
              </div>

              <div className="hidden sm:block h-8 w-[1.5px] bg-black/20" />

              <button
                type="button"
                onClick={onTogglePlay}
                className="w-11 h-11 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black font-bold flex items-center justify-center shadow-[2px_2px_0_#000] active:translate-y-0.5 transition-all shrink-0 cursor-pointer"
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              >
                {isPlaying ? (
                  <span className="text-sm font-black">❚❚</span>
                ) : (
                  <span className="text-base font-black ml-0.5">▶</span>
                )}
              </button>

              {/* Quick Seek Buttons */}
              <div className="grid grid-cols-4 gap-1 font-mono-tech">
                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, playbackTime - 30))}
                  className="text-[10px] font-bold px-2 py-1.5 bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black cursor-pointer"
                >
                  -30s
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, playbackTime - 5))}
                  className="text-[10px] font-bold px-2 py-1.5 bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black cursor-pointer"
                >
                  -5s
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.min(duration, playbackTime + 5))}
                  className="text-[10px] font-bold px-2 py-1.5 bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black cursor-pointer"
                >
                  +5s
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.min(duration, playbackTime + 30))}
                  className="text-[10px] font-bold px-2 py-1.5 bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black cursor-pointer"
                >
                  +30s
                </button>
              </div>
            </div>
          </div>

          {/* LAYER 1: Full-Length Macro Overview Timeline (Real PCM Waveform) */}
          <div className="mt-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] text-[#62615C] font-bold">
              <span className="tabular-nums">00:00:00 (MACRO OVERVIEW)</span>
              <span className="text-black">
                CLICK TO SEEK · ◆ AMBER DIAMONDS = {isPcmAnalyzedHits ? 'PCM DETECTED DROPS' : 'BPM HIT MARKERS'}
              </span>
              <span className="tabular-nums">{formatLongTime(duration, false)}</span>
            </div>

            <div
              ref={macroTimelineRef}
              onClick={handleMacroTimelineClick}
              className="relative h-14 bg-[#0D0E10] border-2 border-black cursor-pointer select-none overflow-hidden"
            >
              {/* Real PCM Waveform Bars */}
              {macroWaveformBars.length > 0 ? (
                <div className="absolute inset-0 flex items-center gap-[1px] px-1 pointer-events-none">
                  {macroWaveformBars.map((peak, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-white/55"
                      style={{ height: `${Math.max(8, peak * 86)}%` }}
                    />
                  ))}
                </div>
              ) : (
                <div className="absolute inset-0 flex justify-between pointer-events-none opacity-25 px-2">
                  {Array.from({ length: 28 }).map((_, i) => (
                    <div key={i} className="h-full w-px bg-white" />
                  ))}
                </div>
              )}

              {/* Zoom Window Highlight Box when zoomed in */}
              {zoomLevel > 1 && (
                <div
                  className="absolute top-0 bottom-0 border-2 border-white bg-white/10 pointer-events-none z-10"
                  style={{
                    left: `${(windowStart / safeDuration) * 100}%`,
                    width: `${(visibleWindowDuration / safeDuration) * 100}%`
                  }}
                />
              )}

              {/* Marked Clips Overlay */}
              {clips.map((clip, idx) => {
                const left = Math.min(100, Math.max(0, (clip.startTime / safeDuration) * 100));
                const width = Math.min(
                  100 - left,
                  Math.max(0.7, ((clip.endTime - clip.startTime) / safeDuration) * 100)
                );
                return (
                  <div
                    key={clip.id}
                    className="absolute top-0 bottom-0 bg-[#FF3B00]/25 border-l-2 border-r-2 border-[#FF3B00] hover:bg-[#FF3B00]/40 transition-colors flex items-end pb-0.5 px-1 z-10"
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${clip.name} (${formatLongTime(clip.startTime)} → ${formatLongTime(clip.endTime)})`}
                  >
                    <span className="font-mono-tech text-[9px] font-bold bg-black text-white px-1 truncate">
                      P{idx + 1}
                    </span>
                  </div>
                );
              })}

              {/* Auto-Detected Drops / Hits (Amber Diamonds) */}
              {suggestedHits.map((hit) => {
                const pos = Math.min(100, Math.max(0, (hit.time / safeDuration) * 100));
                return (
                  <div
                    key={hit.id}
                    className="absolute top-0 bottom-0 w-px bg-amber-400 z-15 pointer-events-none"
                    style={{ left: `${pos}%` }}
                  >
                    <div className="absolute top-0.5 -translate-x-1/2 w-2 h-2 bg-amber-400 rotate-45 border border-black" />
                  </div>
                );
              })}

              {/* Active Mark In / Mark Out Range */}
              {markOut > markIn && (
                <div
                  className="absolute top-0 bottom-0 bg-emerald-400/20 border-l-2 border-r-2 border-emerald-400 pointer-events-none z-15"
                  style={{
                    left: `${Math.min(100, (markIn / safeDuration) * 100)}%`,
                    width: `${Math.min(100, ((markOut - markIn) / safeDuration) * 100)}%`
                  }}
                />
              )}

              {/* Playhead Cursor */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white z-20 pointer-events-none"
                style={{
                  left: `${Math.min(100, (playbackTime / safeDuration) * 100)}%`
                }}
              >
                <div className="absolute top-0 -translate-x-1/2 w-2.5 h-2.5 bg-[#FF3B00] border border-white" />
              </div>
            </div>
          </div>

          {/* LAYER 2: Zoomed Precision Scrubber */}
          <div className="mt-4 pt-4 border-t-[1.5px] border-black">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider bg-black text-white px-1.5 py-0.5 font-bold">
                  PRECISION_TIMELINE
                </span>
                <span className="font-mono-tech text-[11px] text-[#62615C] tabular-nums">
                  Window: {formatLongTime(windowStart, false)} → {formatLongTime(windowEnd, false)}
                </span>
              </div>

              {/* Zoom Buttons */}
              <div className="flex items-center gap-1 font-mono-tech text-xs">
                <span className="text-[10px] text-[#62615C] font-bold mr-1">ZOOM:</span>
                {[1, 5, 15, 30].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => handleSetZoomLevel(z)}
                    className={`px-2.5 py-0.5 border-[1.5px] border-black text-[10px] font-bold cursor-pointer transition-colors ${
                      zoomLevel === z
                        ? 'bg-[#FF3B00] text-white'
                        : 'bg-[#E9E8E3] text-black hover:bg-black hover:text-white'
                    }`}
                  >
                    {z}x
                  </button>
                ))}
                {zoomLevel > 1 && (
                  <button
                    type="button"
                    onClick={handleCenterZoomOnPlayhead}
                    className="ml-1 px-2 py-0.5 border-[1.5px] border-black bg-[#F2F1ED] hover:bg-black hover:text-white text-[10px] font-bold cursor-pointer"
                    title="Center zoomed view on current playhead"
                  >
                    CENTER ⌖
                  </button>
                )}
              </div>
            </div>

            {/* Zoomed Scrubber Bar */}
            <div
              ref={zoomTimelineRef}
              onClick={handleZoomTimelineClick}
              className="relative h-16 bg-[#0D0E10] border-2 border-black cursor-pointer select-none overflow-hidden"
            >
              {/* Zoomed PCM Waveform Bars */}
              {zoomedWaveformBars.length > 0 ? (
                <div className="absolute inset-0 flex items-center gap-[1px] px-1 pointer-events-none">
                  {zoomedWaveformBars.map((peak, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-white/70"
                      style={{ height: `${Math.max(8, peak * 88)}%` }}
                    />
                  ))}
                </div>
              ) : (
                <div className="absolute inset-0 flex justify-between pointer-events-none opacity-25 px-1 items-end pb-1">
                  {Array.from({ length: 40 }).map((_, i) => (
                    <div
                      key={i}
                      className={`w-px bg-white ${i % 5 === 0 ? 'h-6 bg-white/70' : 'h-3'}`}
                    />
                  ))}
                </div>
              )}

              {/* Clips within zoom viewport */}
              {clips.map((clip, idx) => {
                if (clip.endTime < windowStart || clip.startTime > windowEnd) return null;
                const clampedStart = Math.max(windowStart, clip.startTime);
                const clampedEnd = Math.min(windowEnd, clip.endTime);
                const left = ((clampedStart - windowStart) / visibleWindowDuration) * 100;
                const width = Math.max(
                  0.8,
                  ((clampedEnd - clampedStart) / visibleWindowDuration) * 100
                );
                return (
                  <div
                    key={clip.id}
                    className="absolute top-2 bottom-2 bg-[#FF3B00]/25 border-[1.5px] border-[#FF3B00] flex items-center px-2 z-10 pointer-events-none"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    <span className="font-mono-tech text-[10px] bg-black text-white px-1 font-bold truncate">
                      P{idx + 1}: {clip.name}
                    </span>
                  </div>
                );
              })}

              {/* Suggested Hits inside zoom viewport */}
              {suggestedHits.map((hit) => {
                if (hit.time < windowStart || hit.time > windowEnd) return null;
                const pos = ((hit.time - windowStart) / visibleWindowDuration) * 100;
                return (
                  <div
                    key={hit.id}
                    className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-15 pointer-events-none"
                    style={{ left: `${pos}%` }}
                  >
                    <div className="bg-amber-400 text-black font-mono-tech text-[8px] font-bold px-1 border border-black absolute top-0 -translate-x-1/2">
                      DROP
                    </div>
                  </div>
                );
              })}

              {/* Mark In Flag */}
              {markIn >= windowStart && markIn <= windowEnd && (
                <div
                  className="absolute top-0 bottom-0 border-l-2 border-emerald-400 z-25 pointer-events-none"
                  style={{
                    left: `${((markIn - windowStart) / visibleWindowDuration) * 100}%`
                  }}
                >
                  <div className="bg-emerald-400 text-black font-mono-tech text-[9px] font-bold px-1 border border-black absolute bottom-0 left-0 whitespace-nowrap">
                    IN: {formatLongTime(markIn, true)}
                  </div>
                </div>
              )}

              {/* Mark Out Flag */}
              {markOut >= windowStart && markOut <= windowEnd && (
                <div
                  className="absolute top-0 bottom-0 border-r-2 border-emerald-400 z-25 pointer-events-none"
                  style={{
                    left: `${((markOut - windowStart) / visibleWindowDuration) * 100}%`
                  }}
                >
                  <div className="bg-emerald-400 text-black font-mono-tech text-[9px] font-bold px-1 border border-black absolute bottom-0 right-0 whitespace-nowrap">
                    OUT: {formatLongTime(markOut, true)}
                  </div>
                </div>
              )}

              {/* Zoom Playhead Line */}
              {playbackTime >= windowStart && playbackTime <= windowEnd && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white z-30 pointer-events-none"
                  style={{
                    left: `${((playbackTime - windowStart) / visibleWindowDuration) * 100}%`
                  }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -left-1.5 w-3.5 h-3.5 bg-[#FF3B00] border-2 border-white" />
                </div>
              )}
            </div>

            {/* Pan Scrubber Bar when zoomed > 1x */}
            {zoomLevel > 1 && (
              <div className="mt-2.5 flex items-center gap-3">
                <span className="font-mono-tech text-[10px] font-bold text-[#62615C] shrink-0">
                  PAN_WINDOW:
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.002}
                  value={timelineScrollRatio}
                  onChange={(e) => setTimelineScrollRatio(parseFloat(e.target.value))}
                  className="brutal-slider"
                />
              </div>
            )}

            {/* Marking Actions Row + Beat Detection Snapping */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSetMarkInCurrent}
                  className="font-mono-tech text-[11px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black px-3 py-1.5 transition-colors cursor-pointer tabular-nums"
                >
                  [ MARK IN: {formatLongTime(markIn, true)}
                </button>

                <button
                  type="button"
                  onClick={handleSetMarkOutCurrent}
                  className="font-mono-tech text-[11px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black px-3 py-1.5 transition-colors cursor-pointer tabular-nums"
                >
                  ] MARK OUT: {formatLongTime(markOut, true)}
                </button>

                <button
                  type="button"
                  onClick={handleAddMarkedClip}
                  className="font-mono-tech text-[11px] font-bold bg-black hover:bg-[#FF3B00] text-white border-[1.5px] border-black px-3.5 py-1.5 transition-colors cursor-pointer tabular-nums shadow-[2px_2px_0_#000]"
                >
                  + ADD MARKED CLIP ({Math.max(0, markOut - markIn).toFixed(1)}s)
                </button>
              </div>

              {/* Automatic PCM Drop Snapping Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleScanBeatsAndDrops}
                  className="font-mono-tech text-[10px] font-bold bg-[#E9E8E3] hover:bg-[#FF3B00] hover:text-white text-black border-[1.5px] border-black px-2.5 py-1.5 transition-colors flex items-center gap-1 uppercase cursor-pointer"
                  title="Scan decoded PCM waveform for bass drops and energy transitions"
                >
                  <span>⚡</span>
                  <span>
                    {decodedAudioBuffer ? 'SCAN PCM DROPS' : 'DETECT HITS'} ({suggestedHits.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSnapToNearestHit('in')}
                  className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-2 py-1.5 cursor-pointer"
                  title="Snap Mark In to nearest detected bass drop"
                >
                  SNAP IN ⇥
                </button>

                <button
                  type="button"
                  onClick={() => handleSnapToNearestHit('out')}
                  className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-2 py-1.5 cursor-pointer"
                  title="Snap Mark Out to nearest detected transition hit"
                >
                  SNAP OUT ⇤
                </button>
              </div>

              {/* Quick Preset Lengths */}
              <div className="flex items-center gap-1.5 font-mono-tech">
                <span className="text-[10px] text-[#62615C] font-bold uppercase mr-0.5">
                  QUICK:
                </span>
                <button
                  type="button"
                  onClick={() => handleAddQuickClip(15, 'Hook Cut')}
                  className="text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black border border-black px-2 py-1 cursor-pointer"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={() => handleAddQuickClip(30, 'Reel Cut')}
                  className="text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black border border-black px-2 py-1 cursor-pointer"
                >
                  +30s
                </button>
                <button
                  type="button"
                  onClick={() => handleAddQuickClip(60, 'Full Drop')}
                  className="text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black border border-black px-2 py-1 cursor-pointer"
                >
                  +60s
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section B & C: 2-Column Swiss Brutalist Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Target Formats & Marked Clips List */}
          <div className="lg:col-span-7 space-y-5">
            {/* Formats Selector Bar */}
            <section className="bg-[#F7F6F2] border-[1.5px] border-black p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b-[1.5px] border-black">
                <div>
                  <h3 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide">
                    TARGET EXPORT FORMAT
                  </h3>
                  <p className="font-mono-tech text-[10px] text-[#62615C]">
                    Aspect ratios, frame rates & bitrates for TikTok, Reels & YouTube
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex border-[1.5px] border-black bg-[#E9E8E3] font-mono-tech text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPresetCategory('defaults')}
                      className={`px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                        presetCategory === 'defaults'
                          ? 'bg-black text-white'
                          : 'text-black hover:bg-[#F7F6F2]'
                      }`}
                    >
                      DEFAULTS
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetCategory('saved')}
                      className={`px-2.5 py-1 font-bold transition-colors border-l-[1.5px] border-black cursor-pointer ${
                        presetCategory === 'saved'
                          ? 'bg-black text-white'
                          : 'text-black hover:bg-[#F7F6F2]'
                      }`}
                    >
                      SAVED ({savedPresets.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsNewPresetOpen(true)}
                    className="font-mono-tech text-[10px] font-bold bg-[#E9E8E3] hover:bg-[#FF3B00] hover:text-white text-black border-[1.5px] border-black px-2.5 py-1 cursor-pointer"
                  >
                    + NEW
                  </button>

                  <button
                    type="button"
                    onClick={handleApplyFormatToAllClips}
                    className="font-mono-tech text-[10px] font-bold bg-black hover:bg-[#FF3B00] text-white border-[1.5px] border-black px-2.5 py-1 cursor-pointer"
                    title="Apply active preset to all clips"
                  >
                    APPLY ALL
                  </button>
                </div>
              </div>

              {/* Formats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(presetCategory === 'defaults' ? DEFAULT_FORMAT_PRESETS : savedPresets).map(
                  (preset) => {
                    const isSelected = selectedFormatId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setSelectedFormatId(preset.id)}
                        className={`p-2.5 border-[1.5px] cursor-pointer transition-colors relative ${
                          isSelected
                            ? 'bg-[#FF3B00] text-white border-black shadow-[2px_2px_0_#000]'
                            : 'bg-[#F2F1ED] text-black border-black hover:bg-[#E9E8E3]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-mono-tech text-[9px] font-bold px-1 py-0.5 ${
                              isSelected ? 'bg-black text-white' : 'bg-white border border-black text-black'
                            }`}
                          >
                            {preset.aspectRatio}
                          </span>
                          <div className="flex items-center gap-1">
                            <span
                              className={`font-mono-tech text-[9px] font-bold tabular-nums ${
                                isSelected ? 'text-white' : 'text-[#FF3B00]'
                              }`}
                            >
                              {preset.fps} FPS
                            </span>
                            {preset.isSavedCustom && (
                              <button
                                type="button"
                                onClick={(e) => handleDeleteCustomPreset(preset.id, e)}
                                className={`text-[10px] font-bold px-1 cursor-pointer ${
                                  isSelected ? 'text-white hover:text-black' : 'text-[#62615C] hover:text-[#FF3B00]'
                                }`}
                                title="Delete custom preset"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                        <h4 className="font-mono-tech font-bold text-xs mt-1.5 truncate">
                          {preset.name}
                        </h4>
                      </div>
                    );
                  }
                )}
              </div>
            </section>

            {/* Marked Clips List */}
            <section className="bg-[#F7F6F2] border-[1.5px] border-black p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b-[1.5px] border-black">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[10px] uppercase tracking-wider bg-black text-white px-1.5 py-0.5 font-bold">
                      STEP_03
                    </span>
                    <h2 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide">
                      MARKED CLIPS ({clips.length})
                    </h2>
                  </div>
                  <p className="font-mono-tech text-[10px] text-[#62615C] mt-0.5">
                    Click a clip to inspect it in Mini-Preview, send to Studio, or render offline MP4
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSkipPreviewWindow((v) => !v)}
                    className={`font-mono-tech text-[10px] font-bold px-2.5 py-1.5 border-[1.5px] border-black transition-colors cursor-pointer ${
                      skipPreviewWindow
                        ? 'bg-black text-white'
                        : 'bg-[#E9E8E3] text-black hover:bg-black hover:text-white'
                    }`}
                    title="Export directly to download + Vault without opening heavy video preview modal"
                  >
                    {skipPreviewWindow ? 'DIRECT_EXPORT: ON' : 'POPUP_PREVIEW: ON'}
                  </button>

                  <button
                    type="button"
                    onClick={handleAddAllToBatchQueue}
                    disabled={clips.length === 0}
                    className="font-mono-tech text-[10px] font-bold bg-[#FF3B00] hover:bg-[#e03400] disabled:opacity-40 text-white border-[1.5px] border-black px-3 py-1.5 transition-colors cursor-pointer uppercase shadow-[2px_2px_0_#000]"
                    title="Send all marked clips to the sequential batch queue"
                  >
                    + QUEUE ALL ({clips.length})
                  </button>
                </div>
              </div>

              {/* Clips Cards */}
              <div className="space-y-3">
                {clips.map((clip, idx) => {
                  const clipDuration = Math.max(0, clip.endTime - clip.startTime);
                  const estSize = estimateClipFileSize(clipDuration, clip.bitrateBps);
                  const isSelectedForMini = selectedPreviewClipId === clip.id;
                  const isPreviewingSound = previewingClipId === clip.id && isPlaying;

                  return (
                    <div
                      key={clip.id}
                      onClick={() => setSelectedPreviewClipId(clip.id)}
                      className={`p-3.5 border-[1.5px] cursor-pointer transition-all ${
                        isSelectedForMini
                          ? 'bg-[#E9E8E3] border-[#FF3B00] shadow-[3px_3px_0_#FF3B00]'
                          : 'bg-[#F2F1ED] border-black hover:bg-[#E9E8E3]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                            <span className="font-mono-tech text-[9px] bg-black text-white font-bold px-1.5 py-0.5">
                              PART {idx + 1}
                            </span>
                            <span className="font-mono-tech text-[9px] bg-white border border-black text-black font-bold px-1.5 py-0.5">
                              {clip.aspectRatio}
                            </span>
                            <span className="font-mono-tech text-[9px] text-[#62615C] uppercase">
                              {clip.fps} FPS · {clip.template}
                            </span>
                            <span className="font-mono-tech text-[9px] text-[#FF3B00] font-bold tabular-nums">
                              ~{estSize} MB
                            </span>

                            {clip.status === 'rendering' && (
                              <span className="font-mono-tech text-[8px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 animate-pulse">
                                ENCODING...
                              </span>
                            )}
                            {clip.status === 'completed' && (
                              <span className="font-mono-tech text-[8px] bg-black text-white font-bold px-1.5 py-0.5">
                                READY ({clip.fileSizeMb} MB)
                              </span>
                            )}
                            {isSelectedForMini && (
                              <span className="font-mono-tech text-[8px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 uppercase">
                                MINI_VIZ
                              </span>
                            )}
                          </div>

                          <input
                            type="text"
                            value={clip.name}
                            onChange={(e) => handleUpdateClip(clip.id, { name: e.target.value })}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full bg-transparent border-b border-black/20 focus:border-[#FF3B00] font-mono-tech text-xs font-bold text-black focus:outline-none py-0.5"
                          />

                          <div className="font-mono-tech text-[10px] text-[#62615C] mt-1 flex items-center gap-3 tabular-nums">
                            <span>
                              Range:{' '}
                              <strong className="text-black">{formatLongTime(clip.startTime, true)}</strong>{' '}
                              → <strong className="text-black">{formatLongTime(clip.endTime, true)}</strong>
                            </span>
                            <span className="text-[#FF3B00] font-bold">
                              ({clipDuration.toFixed(1)}s)
                            </span>
                          </div>
                        </div>

                        {/* Clip Action Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePreviewClip(clip);
                            }}
                            className={`font-mono-tech text-[10px] font-bold px-2.5 py-1 border border-black transition-colors cursor-pointer ${
                              isPreviewingSound
                                ? 'bg-[#FF3B00] text-white'
                                : 'bg-[#F7F6F2] hover:bg-black hover:text-white text-black'
                            }`}
                            title="Loop play audio for this clip"
                          >
                            {isPreviewingSound ? '❚❚ PAUSE' : '▶ LISTEN'}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendClipToStudio(clip);
                            }}
                            className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black px-2 py-1 cursor-pointer"
                            title="Open this clip's template and start position in Live Studio"
                          >
                            STUDIO ↗
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddToBatchQueue(clip);
                            }}
                            className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black px-2.5 py-1 cursor-pointer"
                            title="Add task to sequential batch queue"
                          >
                            + QUEUE
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRenderSingleClip(clip);
                            }}
                            disabled={isBatchExporting || clip.status === 'rendering'}
                            className="font-mono-tech text-[10px] font-bold bg-[#FF3B00] hover:bg-[#e03400] disabled:opacity-40 text-white border border-black px-3 py-1 cursor-pointer"
                          >
                            {clip.status === 'rendering' ? 'WAIT...' : 'EXPORT'}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateClip(clip);
                            }}
                            className="text-[#62615C] hover:text-black px-1 font-mono-tech text-xs font-bold cursor-pointer"
                            title="Duplicate"
                          >
                            ⎘
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteClip(clip.id);
                            }}
                            className="text-[#62615C] hover:text-[#FF3B00] px-1 font-mono-tech text-xs font-bold cursor-pointer"
                            title="Delete"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Tabbed Utility Suite */}
          <div className="lg:col-span-5 flex flex-col space-y-3">
            {/* Brutalist Tab Switcher */}
            <div className="grid grid-cols-4 border-[1.5px] border-black bg-[#E9E8E3] font-mono-tech text-[10px]">
              <button
                type="button"
                onClick={() => setActiveSidebarTab('preview')}
                className={`py-2 font-bold transition-colors border-r-[1.5px] border-black cursor-pointer ${
                  activeSidebarTab === 'preview'
                    ? 'bg-[#FF3B00] text-white'
                    : 'text-black hover:bg-[#F7F6F2]'
                }`}
              >
                PREVIEW
              </button>

              <button
                type="button"
                onClick={() => setActiveSidebarTab('queue')}
                className={`py-2 font-bold transition-colors border-r-[1.5px] border-black flex items-center justify-center gap-1 cursor-pointer ${
                  activeSidebarTab === 'queue'
                    ? 'bg-[#FF3B00] text-white'
                    : 'text-black hover:bg-[#F7F6F2]'
                }`}
              >
                <span>QUEUE</span>
                <span className="text-[9px] bg-black text-white px-1">{batchQueue.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSidebarTab('history')}
                className={`py-2 font-bold transition-colors border-r-[1.5px] border-black flex items-center justify-center gap-1 cursor-pointer ${
                  activeSidebarTab === 'history'
                    ? 'bg-[#FF3B00] text-white'
                    : 'text-black hover:bg-[#F7F6F2]'
                }`}
              >
                <span>VAULT</span>
                <span className="text-[9px] bg-black text-white px-1">{exportHistory.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSidebarTab('hits')}
                className={`py-2 font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                  activeSidebarTab === 'hits'
                    ? 'bg-[#FF3B00] text-white'
                    : 'text-black hover:bg-[#F7F6F2]'
                }`}
              >
                <span>DROPS</span>
                <span className="text-[9px] bg-black text-white px-1">{suggestedHits.length}</span>
              </button>
            </div>

            {/* Tab 1: Mini-Visualizer Preview Panel */}
            {activeSidebarTab === 'preview' && (
              <div className="flex-1 min-h-[460px]">
                <MiniVisualizerPreview
                  clip={activePreviewClip}
                  baseConfig={config}
                  audioEngine={audioEngine}
                  playbackTime={playbackTime}
                  isPlaying={isPlaying}
                  onTogglePlay={onTogglePlay}
                  bgMedia={bgMedia}
                  logoImage={logoImage}
                  pauseRendering={isBatchExporting || clips.some((c) => c.status === 'rendering')}
                />
              </div>
            )}

            {/* Tab 2: Batch Processing Queue */}
            {activeSidebarTab === 'queue' && (
              <div className="flex-1 min-h-[460px]">
                <BatchQueue
                  queue={batchQueue}
                  onRemoveItem={handleRemoveFromBatchQueue}
                  onClearQueue={handleClearBatchQueue}
                  onStartBatchExport={handleStartBatchExport}
                  onCancelBatchExport={handleCancelBatchExport}
                  isBatchExporting={isBatchExporting}
                  currentExportingId={currentExportingTaskId}
                  overallProgress={batchOverallProgress}
                  onDownloadCompletedItem={(item) => {
                    if (item.blobUrl && item.filename) {
                      const a = document.createElement('a');
                      a.href = item.blobUrl;
                      a.download = item.filename;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    }
                  }}
                  onPreviewItem={(item) => {
                    if (item.blobUrl) {
                      setPreviewModalVideo({
                        isOpen: true,
                        name: item.name,
                        blobUrl: item.blobUrl,
                        sizeMb: item.blobSizeMb || 0,
                        filename: item.filename || 'export.mp4'
                      });
                    }
                  }}
                />
              </div>
            )}

            {/* Tab 3: Session Export History Vault */}
            {activeSidebarTab === 'history' && (
              <div className="flex-1 min-h-[460px]">
                <ExportHistoryPanel
                  history={exportHistory}
                  onDownloadItem={handleDownloadHistoryItem}
                  onPreviewItem={handlePreviewHistoryItem}
                  onRemoveItem={handleRemoveHistoryItem}
                  onClearHistory={handleClearHistory}
                />
              </div>
            )}

            {/* Tab 4: PCM / Transient Drops & Hit Detection */}
            {activeSidebarTab === 'hits' && (
              <div className="bg-[#F7F6F2] border-[1.5px] border-black p-4 flex flex-col h-full">
                <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-[10px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 uppercase">
                        {isPcmAnalyzedHits ? 'PCM_SCAN' : 'BPM_GRID'}
                      </span>
                      <h3 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide">
                        DETECTED DROPS & HITS
                      </h3>
                    </div>
                    <p className="font-mono-tech text-[10px] text-[#62615C] mt-1">
                      {isPcmAnalyzedHits
                        ? 'Low-pass sub-bass peaks & breakdown surges scanned from real PCM waveform'
                        : 'Estimated beat-grid transitions (import/decode audio for true PCM drop detection)'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleScanBeatsAndDrops}
                    className="font-mono-tech text-[10px] bg-[#E9E8E3] hover:bg-black hover:text-white text-black border-[1.5px] border-black font-bold px-2.5 py-1 transition-colors uppercase cursor-pointer shrink-0"
                  >
                    RE-SCAN
                  </button>
                </div>

                <div className="mt-3 flex-1 overflow-y-auto space-y-2 max-h-[380px] pr-1">
                  {suggestedHits.map((hit) => (
                    <div
                      key={hit.id}
                      className="p-2.5 bg-[#F2F1ED] border-[1.5px] border-black hover:bg-[#E9E8E3] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tech text-[9px] font-bold px-1.5 py-0.5 uppercase ${
                              hit.type === 'drop'
                                ? 'bg-[#FF3B00] text-white'
                                : 'bg-black text-white'
                            }`}
                          >
                            {hit.type}
                          </span>
                          <span className="font-mono-tech text-xs font-bold text-black tabular-nums">
                            {formatLongTime(hit.time, true)}
                          </span>
                        </div>
                        <p className="font-mono-tech text-[10px] text-[#62615C] mt-0.5 truncate">
                          {hit.label}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSeek(hit.time)}
                          className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black px-2 py-1 border border-black cursor-pointer"
                        >
                          JUMP
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateClipFromHit(hit)}
                          className="font-mono-tech text-[10px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border border-black px-2.5 py-1 cursor-pointer"
                        >
                          + CLIP 30s
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Save Custom Export Format */}
      {isNewPresetOpen && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4">
          <div className="bg-[#F2F1ED] border-2 border-black shadow-[6px_6px_0_#FF3B00] w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black">
              <h3 className="font-display-condensed text-lg font-bold text-black uppercase tracking-wide">
                SAVE CUSTOM EXPORT FORMAT
              </h3>
              <button
                type="button"
                onClick={() => setIsNewPresetOpen(false)}
                className="font-mono-tech text-xs font-bold px-2 py-0.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 font-mono-tech text-xs">
              <div>
                <label className="text-[#62615C] font-bold block mb-1 uppercase">
                  PRESET_NAME
                </label>
                <input
                  type="text"
                  value={customPresetName}
                  onChange={(e) => setCustomPresetName(e.target.value)}
                  placeholder="e.g. DJ Set Vertical 60fps"
                  className="w-full bg-[#F7F6F2] border-[1.5px] border-black text-black p-2 focus:border-[#FF3B00] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#62615C] font-bold block mb-1 uppercase">
                    ASPECT_RATIO
                  </label>
                  <select
                    value={customPresetRatio}
                    onChange={(e) => setCustomPresetRatio(e.target.value as AspectRatio)}
                    className="w-full bg-[#F7F6F2] border-[1.5px] border-black text-black p-2 focus:border-[#FF3B00] focus:outline-none"
                  >
                    <option value="9:16">9:16 (Vertical)</option>
                    <option value="16:9">16:9 (Widescreen)</option>
                    <option value="1:1">1:1 (Square)</option>
                    <option value="4:5">4:5 (Portrait)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[#62615C] font-bold block mb-1 uppercase">
                    FRAME_RATE
                  </label>
                  <select
                    value={customPresetFps}
                    onChange={(e) => setCustomPresetFps(Number(e.target.value) as 24 | 30 | 60)}
                    className="w-full bg-[#F7F6F2] border-[1.5px] border-black text-black p-2 focus:border-[#FF3B00] focus:outline-none"
                  >
                    <option value={60}>60 FPS (Smooth)</option>
                    <option value={30}>30 FPS (Standard)</option>
                    <option value={24}>24 FPS (Cinema)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#62615C] font-bold block mb-1 uppercase">
                    BITRATE
                  </label>
                  <select
                    value={customPresetBitrate}
                    onChange={(e) => setCustomPresetBitrate(Number(e.target.value))}
                    className="w-full bg-[#F7F6F2] border-[1.5px] border-black text-black p-2 focus:border-[#FF3B00] focus:outline-none"
                  >
                    <option value={16000000}>16 Mbps (Master)</option>
                    <option value={12000000}>12 Mbps (High)</option>
                    <option value={8000000}>8 Mbps (Balanced)</option>
                    <option value={5000000}>5 Mbps (Compact)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[#62615C] font-bold block mb-1 uppercase">
                    TEMPLATE
                  </label>
                  <select
                    value={customPresetTemplate}
                    onChange={(e) => setCustomPresetTemplate(e.target.value as TemplateId)}
                    className="w-full bg-[#F7F6F2] border-[1.5px] border-black text-black p-2 focus:border-[#FF3B00] focus:outline-none"
                  >
                    <option value="phonk_crown">Phonk Crown</option>
                    <option value="avee_classic">Avee Classic</option>
                    <option value="trap_nation">Trap Nation</option>
                    <option value="cyber_horizon">Cyber Horizon</option>
                    <option value="neon_box_frame">Neon Frame</option>
                    <option value="twin_woofers">Twin Woofers</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t-[1.5px] border-black font-mono-tech text-xs">
              <button
                type="button"
                onClick={() => setIsNewPresetOpen(false)}
                className="px-4 py-2 border-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white text-black font-bold cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleSaveCustomPreset}
                disabled={!customPresetName.trim()}
                className="px-4 py-2 bg-[#FF3B00] disabled:opacity-40 text-white border-[1.5px] border-black font-bold hover:bg-[#e03400] cursor-pointer"
              >
                SAVE FORMAT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Video Player Ready / Download Dialog */}
      {previewModalVideo && previewModalVideo.isOpen && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-[#F2F1ED] border-2 border-black shadow-[6px_6px_0_#FF3B00] w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black">
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-[10px] bg-[#FF3B00] text-white font-bold px-2 py-0.5 uppercase">
                  SUCCESS
                </span>
                <h3 className="font-display-condensed text-lg font-bold text-black uppercase">
                  EXPORT READY
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalVideo(null)}
                className="font-mono-tech text-xs font-bold px-2 py-0.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <p className="font-mono-tech text-xs text-[#62615C]">
                Clip <strong className="text-black">"{previewModalVideo.name}"</strong> encoded and
                saved to your session vault.
              </p>

              <div className="bg-black border-2 border-black aspect-video overflow-hidden flex items-center justify-center">
                <video
                  src={previewModalVideo.blobUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="font-mono-tech text-xs text-[#62615C] flex justify-between">
                <span className="truncate pr-2">FILE: {previewModalVideo.filename}</span>
                <span className="text-[#FF3B00] font-bold tabular-nums shrink-0">
                  {previewModalVideo.sizeMb} MB
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t-[1.5px] border-black font-mono-tech text-xs">
              <button
                type="button"
                onClick={() => setPreviewModalVideo(null)}
                className="px-4 py-2 border-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white text-black font-bold cursor-pointer"
              >
                CLOSE
              </button>
              <a
                href={previewModalVideo.blobUrl}
                download={previewModalVideo.filename}
                className="px-5 py-2 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black font-bold flex items-center gap-1.5"
              >
                DOWNLOAD ⤓
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
