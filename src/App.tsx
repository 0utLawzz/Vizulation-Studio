/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Header } from './components/Header';
import { CanvasStage, LiveAnalysisData } from './components/CanvasStage';
import { TemplatePicker } from './components/TemplatePicker';
import { VisualizerControls } from './components/VisualizerControls';
import { BeatSyncPanel } from './components/BeatSyncPanel';
import { OverlayControls } from './components/OverlayControls';
import { TrackSelector } from './components/TrackSelector';
import { ExportModal } from './components/ExportModal';
import { RepoMetaModal } from './components/RepoMetaModal';
import { LongAudioClipperPage } from './components/LongAudioClipperPage';
import { ProfileManager } from './components/ProfileManager';
import { PresetGalleryModal } from './components/PresetGalleryModal';

import {
  VisualizerConfig,
  BeatDetectionState,
  PresetTrack,
  TemplateId,
  ProfileSnapshot,
  TransitionEffect,
  AudioClipSegment
} from './types/visualizer';
import { DEFAULT_CONFIG, TEMPLATE_CONFIGS } from './constants/presets';
import { AudioEngine } from './services/audioEngine';
import { VisualizerRenderer } from './services/visualizerRenderer';
import { VideoExporter } from './services/videoExporter';
import {
  TRANSITION_OPTIONS,
  getSuggestedTransitionForBpm,
  generateSyntheticTestFrame
} from './services/bpmTransitionMatcher';

export default function App() {
  // Top-level view mode: Live Canvas Studio vs 60M+ Long Audio Clipper
  const [currentView, setCurrentView] = useState<'studio' | 'clipper'>('studio');

  // Mobile drawer state (slide-over on screens < lg)
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // Studio navigation tab (defaults to 'visuals' -> "Visualizer FX [ACTIVE]")
  const [activeTab, setActiveTab] = useState<
    'visuals' | 'templates' | 'audio' | 'sync' | 'overlays' | 'profiles'
  >('visuals');

  // Active snapshot profile
  const [activeProfile, setActiveProfile] = useState<ProfileSnapshot | null>(null);

  // Quick help / keyboard shortcuts modal triggered from '?' rail button
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotification = useCallback((msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 1800);
  }, []);

  // Main visualizer state (480p default low-load)
  const [config, setConfig] = useState<VisualizerConfig>(DEFAULT_CONFIG);

  // Metadata / Documentation modal state
  const [isRepoMetaOpen, setIsRepoMetaOpen] = useState(false);

  // Community Preset Gallery dialog state
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(237);
  const [currentTrackId, setCurrentTrackId] = useState<string>('dialekt_radio_351');

  // Beat & Audio analysis buffers
  const [beatState, setBeatState] = useState<BeatDetectionState>({
    isBeat: false,
    beatIntensity: 0,
    bassEnergy: 0,
    midEnergy: 0,
    highEnergy: 0,
    pulseDecay: 0,
    bpmEstimate: 130,
    isManualHit: false
  });

  const [freqData] = useState<Uint8Array>(() => new Uint8Array(512));
  const [timeData] = useState<Uint8Array>(() => new Uint8Array(512).fill(128));
  const liveAnalysisRef = useRef<LiveAnalysisData>({
    freqData: new Uint8Array(512),
    timeData: new Uint8Array(512).fill(128),
    beatState: {
      isBeat: false,
      beatIntensity: 0,
      bassEnergy: 0,
      midEnergy: 0,
      highEnergy: 0,
      pulseDecay: 0,
      bpmEstimate: 130,
      isManualHit: false
    },
    playbackTime: 0
  });
  const headlessExportTimerRef = useRef<number | null>(null);

  // Export state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportElapsed, setExportElapsed] = useState(0);
  const [exportTotalDuration, setExportTotalDuration] = useState(15);
  const [completedBlob, setCompletedBlob] = useState<Blob | null>(null);
  const [completedFormat, setCompletedFormat] = useState<'mp4' | 'webm'>('mp4');

  // PCM AudioBuffer & real waveform peaks for precision scrubbing + drop detection + offline MP4 export
  const [decodedAudioBuffer, setDecodedAudioBuffer] = useState<AudioBuffer | null>(null);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [isDecodingPcm, setIsDecodingPcm] = useState<boolean>(false);

  // Lifted clipper segments so full project JSON import/export preserves studio + clipper state
  const [clipperClips, setClipperClips] = useState<AudioClipSegment[]>([
    {
      id: 'clip_demo_1',
      name: 'Part 01: High Energy Drop (Hook)',
      startTime: 0,
      endTime: 30,
      aspectRatio: '9:16',
      template: 'phonk_crown',
      fps: 60,
      bitrateBps: 12000000,
      status: 'idle',
      createdAt: Date.now()
    }
  ]);

  // Media elements and references
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoMediaRef = useRef<HTMLVideoElement | null>(null);
  const audioMediaRef = useRef<HTMLAudioElement | null>(null);

  const [bgMedia, setBgMedia] = useState<HTMLImageElement | HTMLVideoElement | null>(null);
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);

  // Singletons
  const audioEngine = useMemo(() => new AudioEngine(), []);
  const renderer = useMemo(() => new VisualizerRenderer(), []);
  const videoExporter = useMemo(() => new VideoExporter(), []);

  const decodePcmForUrl = useCallback(
    async (url: string, trackKey: string) => {
      setIsDecodingPcm(true);
      try {
        const buffer = await audioEngine.decodeAudioFromUrl(url, trackKey);
        if (buffer) {
          setDecodedAudioBuffer(buffer);
          setWaveformPeaks(audioEngine.extractWaveformPeaks(buffer, 1600, trackKey));
        } else {
          setDecodedAudioBuffer(null);
          setWaveformPeaks([]);
        }
      } finally {
        setIsDecodingPcm(false);
      }
    },
    [audioEngine]
  );

  // Initialize reference video background and sample Dialekt Radio audio
  useEffect(() => {
    let isCancelled = false;

    const video = document.createElement('video');
    video.src = '/assets/aistudio/My_Feet_Are_on_the_Ground_exported_0_cadb4f90.mp4';
    video.preload = 'metadata';
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    videoMediaRef.current = video;
    setBgMedia(video);

    video.onloadedmetadata = () => {
      if (!isCancelled) {
        setBgMedia(video);
      }
    };

    const defaultSampleUrl = '/assets/aistudio/DIALEKT_RADIO__351__mp3cut.net__776115a6.mp3';
    const audio = new Audio(defaultSampleUrl);
    audio.loop = true;
    audio.preload = 'metadata';
    audioMediaRef.current = audio;

    const handleLoadedMetadata = () => {
      if (!isCancelled) {
        setDuration(audio.duration || 237);
        audioEngine.attachMediaElement(audio);
      }
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);

    // Decode initial sample PCM peaks in the background for waveform & fast offline MP4
    decodePcmForUrl(defaultSampleUrl, 'dialekt_radio_351');

    return () => {
      isCancelled = true;
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.pause();
      audio.pause();
    };
  }, [audioEngine, decodePcmForUrl]);

  // Audio analysis & playback timer tick
  const beatDetectionRef = useRef(config.beatDetection);
  beatDetectionRef.current = config.beatDetection;

  useEffect(() => {
    if (isExporting) return;

    let animId: number;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      let currentT = liveAnalysisRef.current.playbackTime;
      if (audioMediaRef.current && !audioMediaRef.current.paused) {
        currentT = audioMediaRef.current.currentTime;
      } else if (videoMediaRef.current && !videoMediaRef.current.paused) {
        currentT = videoMediaRef.current.currentTime;
      } else if (currentTrackId.startsWith('procedural_') && isPlaying) {
        currentT = audioEngine.getProceduralCurrentTime();
      }

      const bd = beatDetectionRef.current;
      const { freqData: newFreq, timeData: newTime, beatState: newBeat } = audioEngine.analyze(
        bd.sensitivity,
        bd.bassBoost,
        bd.smoothing,
        currentT,
        bd.manualBeats || [],
        bd.syncMode || 'hybrid',
        bd.nudgeMs || 0,
        bd.subBassThreshold || 0.15,
        bd.decaySpeed || 0.88
      );

      liveAnalysisRef.current.freqData = newFreq;
      liveAnalysisRef.current.timeData = newTime;
      liveAnalysisRef.current.beatState = newBeat;
      liveAnalysisRef.current.playbackTime = currentT;

      if (now - lastUiUpdate >= 85) {
        lastUiUpdate = now;
        setBeatState(newBeat);
        setPlaybackTime(currentT);
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [audioEngine, currentTrackId, isPlaying, isExporting]);

  // Transport toggle play/pause
  const handleTogglePlay = useCallback(async () => {
    await audioEngine.init();

    if (currentTrackId.startsWith('procedural_')) {
      if (isPlaying) {
        audioEngine.pauseProcedural();
        setIsPlaying(false);
      } else {
        await audioEngine.playProcedural(currentTrackId, true);
        setIsPlaying(true);
      }
      return;
    }

    if (isPlaying) {
      if (audioMediaRef.current) audioMediaRef.current.pause();
      if (videoMediaRef.current) videoMediaRef.current.pause();
      setIsPlaying(false);
    } else {
      if (
        (currentTrackId === 'user_uploaded_ref' ||
          (config.audio.sourceUrl && config.audio.sourceUrl.endsWith('.mp4'))) &&
        videoMediaRef.current
      ) {
        audioEngine.attachMediaElement(videoMediaRef.current);
        videoMediaRef.current.muted = false;
        try {
          await videoMediaRef.current.play();
          setIsPlaying(true);
        } catch {
          // Playback interrupted
        }
      } else if (audioMediaRef.current) {
        const audio = audioMediaRef.current;
        if (!audio.src || audio.src === '' || audio.src === window.location.href) {
          audio.src =
            config.audio.sourceUrl ||
            '/assets/aistudio/DIALEKT_RADIO__351__mp3cut.net__776115a6.mp3';
          audio.load();
        }
        audioEngine.attachMediaElement(audio);
        audio.muted = false;
        try {
          await audio.play();
          if (videoMediaRef.current) {
            videoMediaRef.current.muted = true;
            videoMediaRef.current.play().catch(() => {});
          }
          setIsPlaying(true);
        } catch {
          // Playback interrupted
        }
      } else if (videoMediaRef.current) {
        audioEngine.attachMediaElement(videoMediaRef.current);
        videoMediaRef.current.muted = false;
        try {
          await videoMediaRef.current.play();
          setIsPlaying(true);
        } catch {
          // Playback interrupted
        }
      }
    }
  }, [audioEngine, currentTrackId, isPlaying, config.audio.sourceUrl]);

  // Seek
  const handleSeek = (time: number) => {
    setPlaybackTime(time);
    liveAnalysisRef.current.playbackTime = time;
    if (audioMediaRef.current) {
      audioMediaRef.current.currentTime = time;
    }
    if (videoMediaRef.current) {
      const vDur = videoMediaRef.current.duration || 15;
      videoMediaRef.current.currentTime = time % vDur;
    }
  };

  // Synchronized refs for global keyboard shortcut listener
  const playbackTimeRef = useRef(playbackTime);
  playbackTimeRef.current = playbackTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const handleTogglePlayRef = useRef(handleTogglePlay);
  handleTogglePlayRef.current = handleTogglePlay;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlayRef.current();
        showNotification(isPlayingRef.current ? 'Paused' : 'Playing');
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 5;
        const newTime = Math.max(0, playbackTimeRef.current - step);
        handleSeek(newTime);
        const m = Math.floor(newTime / 60);
        const s = Math.floor(newTime % 60);
        showNotification(`- ${step}s (${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')})`);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 5;
        const newTime = Math.min(durationRef.current, playbackTimeRef.current + step);
        handleSeek(newTime);
        const m = Math.floor(newTime / 60);
        const s = Math.floor(newTime % 60);
        showNotification(`+ ${step}s (${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')})`);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showNotification]);

  // Transition Engine Trigger
  const handleTriggerTransition = useCallback(() => {
    if (canvasRef.current && (config.transitions?.enabled ?? true)) {
      renderer.triggerTransition(
        canvasRef.current,
        config.transitions?.effect || 'zoom_punch',
        config.transitions?.duration || 0.6
      );
    }
  }, [config.transitions, renderer]);

  // Apply Saved Profile Snapshot
  const handleApplyProfile = useCallback(
    (profile: ProfileSnapshot) => {
      handleTriggerTransition();
      setConfig(profile.config);
      setActiveProfile(profile);
      showNotification(`Active Profile: ${profile.name}`);
    },
    [handleTriggerTransition, showNotification]
  );

  // Load preset from Community Preset Gallery dialog
  const handleLoadGalleryPreset = useCallback(
    (presetConfig: VisualizerConfig, meta: { name: string; keepAudio: boolean }) => {
      handleTriggerTransition();
      setConfig((prev) => ({
        ...presetConfig,
        audio: meta.keepAudio ? prev.audio : presetConfig.audio,
        background:
          meta.keepAudio && prev.background.mediaUrl
            ? { ...presetConfig.background, type: prev.background.type, mediaUrl: prev.background.mediaUrl }
            : presetConfig.background
      }));
      setCurrentView('studio');
      showNotification(`Loaded preset: ${meta.name}`);
    },
    [handleTriggerTransition, showNotification]
  );

  // Select Template Preset
  const handleSelectTemplate = (templateId: TemplateId) => {
    handleTriggerTransition();
    const tplConfig = TEMPLATE_CONFIGS[templateId];
    if (tplConfig) {
      setConfig((prev) => ({
        ...prev,
        template: tplConfig.template || templateId,
        bars: { ...prev.bars, ...(tplConfig.bars as any) },
        centerBadge: { ...prev.centerBadge, ...(tplConfig.centerBadge as any) },
        background: { ...prev.background, ...(tplConfig.background as any) },
        overlays: { ...prev.overlays, ...(tplConfig.overlays as any) },
        beatDetection: { ...prev.beatDetection, ...(tplConfig.beatDetection as any) },
        audio: prev.audio,
        layout: prev.layout,
        customOverlays: prev.customOverlays
      }));
    }
  };

  // Select Track Preset
  const handleSelectPresetTrack = async (track: PresetTrack) => {
    handleTriggerTransition();
    setCurrentTrackId(track.id);
    setPlaybackTime(0);

    if (videoMediaRef.current) videoMediaRef.current.pause();
    if (audioMediaRef.current) audioMediaRef.current.pause();
    audioEngine.stopProcedural();

    setConfig((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        trackTitle: track.name,
        artistName: track.artist,
        bpm: track.bpm,
        duration: track.duration,
        sourceUrl: track.url
      }
    }));
    setDuration(track.duration);

    await audioEngine.init();

    if (track.url.startsWith('procedural_')) {
      await audioEngine.playProcedural(track.url, true);
      setIsPlaying(true);
      decodePcmForUrl(track.url, track.id);
    } else if (
      track.id === 'user_uploaded_ref' ||
      (track.videoUrl && track.url.endsWith('.mp4'))
    ) {
      if (!videoMediaRef.current) {
        const vid = document.createElement('video');
        vid.src = track.videoUrl || track.url;
        vid.loop = true;
        vid.playsInline = true;
        videoMediaRef.current = vid;
        setBgMedia(vid);
      }
      const vid = videoMediaRef.current;
      vid.muted = false;
      vid.currentTime = 0;
      audioEngine.attachMediaElement(vid);
      decodePcmForUrl(track.videoUrl || track.url, track.id);
      try {
        await vid.play();
        setIsPlaying(true);
      } catch (err) {
        console.warn('Video playback deferred until user interaction', err);
      }
    } else {
      if (!audioMediaRef.current) {
        audioMediaRef.current = new Audio();
        audioMediaRef.current.loop = true;
      }
      const audio = audioMediaRef.current;
      const currentSrc = audio.src || '';

      if (!currentSrc.endsWith(track.url) && currentSrc !== track.url) {
        audio.src = track.url;
        audio.load();
      }
      audio.currentTime = 0;
      audio.muted = false;
      audioEngine.attachMediaElement(audio);
      decodePcmForUrl(track.url, track.id);

      try {
        await audio.play();
        if (videoMediaRef.current) {
          videoMediaRef.current.muted = true;
          videoMediaRef.current.play().catch(() => {});
        }
        setIsPlaying(true);
      } catch (err) {
        console.warn('Playback deferred until user interaction', err);
      }
    }
  };

  // Handle Upload of custom song / audio file
  const handleUploadAudio = async (file: File) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.loop = true;
    const trackKey = `custom_${Date.now()}`;

    setIsDecodingPcm(true);
    audioEngine.decodeAudioFromFile(file, trackKey).then((buffer) => {
      if (buffer) {
        setDecodedAudioBuffer(buffer);
        setWaveformPeaks(audioEngine.extractWaveformPeaks(buffer, 1600, trackKey));
      } else {
        setDecodedAudioBuffer(null);
        setWaveformPeaks([]);
      }
      setIsDecodingPcm(false);
    });

    audio.onloadedmetadata = async () => {
      setDuration(audio.duration || 30);
      audioMediaRef.current = audio;
      setCurrentTrackId(trackKey);

      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const parts = cleanName.split(' - ');
      const artist = parts.length > 1 ? parts[0] : 'Artist';
      const title = parts.length > 1 ? parts.slice(1).join(' - ') : cleanName;

      setConfig((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          trackTitle: title,
          artistName: artist,
          duration: audio.duration || 30,
          sourceUrl: url
        }
      }));

      await audioEngine.init();
      audioEngine.attachMediaElement(audio);
      await audio.play();
      setIsPlaying(true);
    };
  };

  // Handle Drag-and-drop file onto stage
  const handleFileDrop = (file: File) => {
    if (file.type.startsWith('audio/')) {
      handleUploadAudio(file);
    } else if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.src = url;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.onloadedmetadata = async () => {
        setDuration(video.duration || 30);
        setBgMedia(video);
        videoMediaRef.current = video;
        setConfig((prev) => ({
          ...prev,
          background: { ...prev.background, type: 'video', mediaUrl: url }
        }));
        await audioEngine.init();
        audioEngine.attachMediaElement(video);
        await video.play();
        setIsPlaying(true);
      };
    } else if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      img.onload = () => {
        setBgMedia(img);
        setConfig((prev) => ({
          ...prev,
          background: { ...prev.background, type: 'image', mediaUrl: url }
        }));
      };
    }
  };

  const handleUploadLogo = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    img.onload = () => {
      setLogoImage(img);
      setConfig((prev) => ({
        ...prev,
        centerBadge: { ...prev.centerBadge, enabled: true, imageUrl: url }
      }));
    };
  };

  const handleClearLogo = () => {
    setLogoImage(null);
    setConfig((prev) => ({
      ...prev,
      centerBadge: { ...prev.centerBadge, imageUrl: '' }
    }));
  };

  const handleUploadBackground = (file: File) => {
    handleTriggerTransition();
    const url = URL.createObjectURL(file);
    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.onloadedmetadata = () => {
        setBgMedia(video);
        setConfig((prev) => ({
          ...prev,
          background: { ...prev.background, type: 'video', mediaUrl: url }
        }));
        if (isPlaying) video.play().catch(() => {});
      };
    } else {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        setBgMedia(img);
        setConfig((prev) => ({
          ...prev,
          background: { ...prev.background, type: 'image', mediaUrl: url }
        }));
      };
    }
  };

  const handleCaptureSnapshot = () => {
    if (!canvasRef.current) return;
    const cleanTitle = config.audio.trackTitle.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const filename = `pulsecraft_${cleanTitle}_cover.png`;
    videoExporter.captureSnapshot(canvasRef.current, filename);
  };

  const handleCycleResolution = () => {
    const order: ('480p' | '720p' | '1080p')[] = ['480p', '720p', '1080p'];
    const current = config.preview?.resolution || '480p';
    const next = order[(order.indexOf(current) + 1) % order.length];
    setConfig((p) => ({ ...p, preview: { ...p.preview, resolution: next } }));
    showNotification(`Preview Resolution: ${next.toUpperCase()}`);
  };

  // Video Export Execution (Faster-than-Realtime Offline MP4 + WebM Stream Fallback)
  const handleStartExport = async (
    startTime: number,
    endTime: number,
    fps: 24 | 30 | 60,
    bitrateBps: number,
    headless = true,
    format: 'mp4' | 'webm' = 'mp4'
  ) => {
    const renderDuration = Math.max(0.5, endTime - startTime);

    await audioEngine.init();
    setIsExporting(true);
    setExportProgress(0);
    setExportElapsed(0);
    setExportTotalDuration(renderDuration);
    setCompletedBlob(null);

    const scale = config.exportQuality === '1080p' ? 1.0 : 0.6667;
    let w = Math.round(1920 * scale);
    let h = Math.round(1080 * scale);
    if (config.aspectRatio === '9:16') {
      w = Math.round(1080 * scale);
      h = Math.round(1920 * scale);
    } else if (config.aspectRatio === '1:1') {
      w = Math.round(1080 * scale);
      h = Math.round(1080 * scale);
    } else if (config.aspectRatio === '4:5') {
      w = Math.round(1080 * scale);
      h = Math.round(1350 * scale);
    }
    w = Math.max(2, w & ~1);
    h = Math.max(2, h & ~1);

    const cleanTitle = config.audio.trackTitle.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const startStr = Math.round(startTime);
    const endStr = Math.round(endTime);

    // Ensure PCM AudioBuffer is ready if exporting MP4 offline
    let pcmBuffer = decodedAudioBuffer || audioEngine.getDecodedBuffer(currentTrackId);
    if (format === 'mp4' && !pcmBuffer && config.audio.sourceUrl) {
      pcmBuffer = await audioEngine.decodeAudioFromUrl(config.audio.sourceUrl, currentTrackId);
      if (pcmBuffer) {
        setDecodedAudioBuffer(pcmBuffer);
      }
    }

    const canRunOfflineMp4 =
      format === 'mp4' && Boolean(await VideoExporter.isWebCodecsMp4Supported(w, h, fps));

    if (canRunOfflineMp4) {
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const offscreenCtx = offscreen.getContext('2d', { alpha: false });
      if (!offscreenCtx) {
        setIsExporting(false);
        return;
      }

      const exportRenderer = new VisualizerRenderer();
      audioEngine.resetOfflineAnalysis();
      const fixedDt = 1 / fps;
      const isZeroLoad = Boolean(config.preview?.zeroLoadTestMode);
      const mp4Filename = `pulsecraft_${cleanTitle}_${config.aspectRatio.replace(':', 'x')}_${fps}fps_${startStr}s_to_${endStr}s.mp4`;

      try {
        const blob = await videoExporter.exportOfflineMp4(
          offscreen,
          (simTime) => {
            const analysis =
              isZeroLoad || !pcmBuffer
                ? generateSyntheticTestFrame(simTime, config.audio.bpm || 128)
                : audioEngine.analyzeOfflineAtTime(
                    pcmBuffer,
                    simTime,
                    fps,
                    config.beatDetection.sensitivity,
                    config.beatDetection.bassBoost,
                    config.beatDetection.smoothing,
                    config.beatDetection.manualBeats || [],
                    config.beatDetection.syncMode || 'hybrid',
                    config.beatDetection.nudgeMs || 0,
                    config.beatDetection.subBassThreshold || 0.15,
                    config.beatDetection.decaySpeed || 0.88,
                    config.audio.bpm || 128
                  );

            exportRenderer.render(
              offscreenCtx,
              w,
              h,
              config,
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
            startTime,
            durationSeconds: renderDuration,
            fps,
            bitrateBps,
            width: w,
            height: h,
            audioBuffer: isZeroLoad ? null : pcmBuffer
          },
          (percent, elapsed, total) => {
            setExportProgress(percent);
            setExportElapsed(elapsed);
            setExportTotalDuration(total);
          }
        );

        setCompletedFormat('mp4');
        setCompletedBlob(blob);
        setIsExporting(false);
        videoExporter.downloadBlob(blob, mp4Filename);
        showNotification('Fast offline MP4 export finished & downloaded!');
        return;
      } catch (err) {
        console.warn('Offline MP4 export aborted/unavailable, falling back to WebM:', err);
        if (err instanceof Error && err.message.includes('cancelled')) {
          setIsExporting(false);
          return;
        }
      }
    }

    // Fallback or explicit WebM Real-Time Capture
    if (!config.preview?.zeroLoadTestMode) {
      handleSeek(startTime);
      if (!isPlaying) {
        await handleTogglePlay();
      }
    }

    const audioStream = config.preview?.zeroLoadTestMode
      ? null
      : audioEngine.getStreamDestination()?.stream || null;
    const webmFilename = `pulsecraft_${cleanTitle}_${config.aspectRatio.replace(':', 'x')}_${fps}fps_${startStr}s_to_${endStr}s.webm`;

    let exportTargetCanvas: HTMLCanvasElement | null = canvasRef.current;
    let exportRenderer = renderer;

    if (headless) {
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const offscreenCtx = offscreen.getContext('2d', { alpha: false });
      if (!offscreenCtx) {
        setIsExporting(false);
        return;
      }

      exportTargetCanvas = offscreen;
      exportRenderer = new VisualizerRenderer();

      const startPerf = performance.now();
      const renderTick = () => {
        const elapsed = (performance.now() - startPerf) / 1000;
        const simTime = startTime + elapsed;
        const analysis = config.preview?.zeroLoadTestMode
          ? generateSyntheticTestFrame(simTime, config.audio.bpm || 128)
          : audioEngine.analyze(
              config.beatDetection.sensitivity,
              config.beatDetection.bassBoost,
              config.beatDetection.smoothing,
              simTime,
              config.beatDetection.manualBeats || [],
              config.beatDetection.syncMode || 'hybrid',
              config.beatDetection.nudgeMs || 0,
              config.beatDetection.subBassThreshold || 0.15,
              config.beatDetection.decaySpeed || 0.88
            );

        exportRenderer.render(
          offscreenCtx,
          w,
          h,
          config,
          analysis.freqData,
          analysis.timeData,
          analysis.beatState,
          config.preview?.zeroLoadTestMode ? null : bgMedia,
          logoImage,
          simTime
        );
      };

      renderTick();
      headlessExportTimerRef.current = window.setInterval(
        renderTick,
        Math.max(12, Math.round(1000 / fps))
      );
    }

    if (!exportTargetCanvas) {
      setIsExporting(false);
      return;
    }

    try {
      const blob = await videoExporter.startExport(
        exportTargetCanvas,
        audioStream,
        {
          durationSeconds: renderDuration,
          fps,
          bitrateBps,
          filename: webmFilename
        },
        (percent, elapsed, total) => {
          setExportProgress(percent);
          setExportElapsed(elapsed);
          setExportTotalDuration(total);
        }
      );

      if (headlessExportTimerRef.current) {
        clearInterval(headlessExportTimerRef.current);
        headlessExportTimerRef.current = null;
      }

      setCompletedFormat('webm');
      setCompletedBlob(blob);
      setIsExporting(false);
      videoExporter.downloadBlob(blob, webmFilename);
      showNotification(headless ? 'Headless WebM export finished & downloaded!' : 'Export downloaded!');
    } catch {
      if (headlessExportTimerRef.current) {
        clearInterval(headlessExportTimerRef.current);
        headlessExportTimerRef.current = null;
      }
      setIsExporting(false);
    }
  };

  const handleDownloadCompleted = () => {
    if (completedBlob) {
      const cleanTitle = config.audio.trackTitle.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const filename = `pulsecraft_${cleanTitle}_${config.aspectRatio.replace(':', 'x')}.${completedFormat}`;
      videoExporter.downloadBlob(completedBlob, filename);
    }
  };

  const handleRestoreProject = useCallback(
    (restoredConfig: VisualizerConfig, restoredClips: AudioClipSegment[]) => {
      setConfig(restoredConfig);
      if (restoredClips.length > 0) {
        setClipperClips(restoredClips);
      }
      showNotification('Restored project bundle from JSON');
    },
    [showNotification]
  );

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Bottom 4-column template bar matching screenshot
  const featuredTemplates: { id: TemplateId; tag: string; name: string }[] = [
    { id: 'avee_classic', tag: 'CLASSIC', name: 'Avee Classic Dual-Wing' },
    { id: 'cyber_horizon', tag: 'CYBER', name: 'Cyber Horizon HUD' },
    { id: 'phonk_crown', tag: 'PHONK', name: 'Phonk Reaper Crown' },
    { id: 'trap_nation', tag: 'TRAP', name: 'Trap Nation Monolith' }
  ];

  // Primary SYSTEM_NAV items (plus contextual active row if user switched via rail to Beat/VHS/Snapshots)
  const primaryNavItems: {
    id: 'visuals' | 'templates' | 'audio';
    label: string;
  }[] = [
    { id: 'visuals', label: 'Visualizer FX' },
    { id: 'templates', label: 'Templates' },
    { id: 'audio', label: 'Audio & Media' }
  ];

  // Track display formatting for bottom player bar
  const trackDisplay = useMemo(() => {
    const rawTitle = config.audio.trackTitle || 'Dialekt Radio 351 (All What You Need)';
    const rawArtist = config.audio.artistName || 'Sultan + Shepard / Dialekt';
    const match = rawTitle.match(/^(.+?)\s*\((.+)\)$/);
    if (match && currentTrackId === 'dialekt_radio_351') {
      return {
        station: match[1].trim(),
        artist: rawArtist.split('/')[0].trim(),
        song: match[2].trim()
      };
    }
    return {
      station: rawTitle,
      artist: rawArtist,
      song: config.audio.albumOrSubtitle || rawTitle
    };
  }, [config.audio.trackTitle, config.audio.artistName, config.audio.albumOrSubtitle, currentTrackId]);

  const effectiveBpm = Math.round(beatState.bpmEstimate || config.audio.bpm || 130);
  const progressPct = Math.min(100, Math.max(0, (playbackTime / Math.max(1, duration)) * 100));

  const handleMatchBpmClick = () => {
    const rec = getSuggestedTransitionForBpm(effectiveBpm);
    setConfig((p) => ({
      ...p,
      transitions: {
        ...(p.transitions || {
          enabled: true,
          effect: rec.effect,
          duration: rec.duration
        }),
        enabled: true,
        effect: rec.effect,
        duration: rec.duration
      }
    }));
    if (canvasRef.current) {
      renderer.triggerTransition(canvasRef.current, rec.effect, rec.duration);
    }
    showNotification(`Matched ${effectiveBpm} BPM → ${rec.label} (${rec.duration}s)`);
  };

  return (
    <div className="h-screen w-screen bg-[#F2F1ED] text-black overflow-hidden flex flex-col font-mono-tech">
      {/* Top Global Header Bar */}
      <Header
        onOpenExport={() => setIsExportModalOpen(true)}
        onCaptureSnapshot={handleCaptureSnapshot}
        onOpenRepoMeta={() => setIsRepoMetaOpen(true)}
        onOpenProfiles={() => {
          setCurrentView('studio');
          setActiveTab('profiles');
          setIsMobileDrawerOpen(true);
        }}
        onOpenGallery={() => setIsGalleryOpen(true)}
        onCycleResolution={handleCycleResolution}
        activeProfileName={activeProfile?.name}
        aspectRatio={config.aspectRatio}
        resolution={config.preview?.resolution || '480p'}
        isPlaying={isPlaying}
        currentView={currentView}
        onSwitchView={setCurrentView}
        onToggleMobileDrawer={() => setIsMobileDrawerOpen((prev) => !prev)}
        isMobileDrawerOpen={isMobileDrawerOpen}
      />

      {/* Main Content Area Below Header */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* 1. Far-Left Vertical Icon Rail (56px on desktop) */}
        <nav className="hidden lg:flex flex-col items-center justify-between py-4 w-[56px] border-r-[1.5px] border-black bg-[#F2F1ED] shrink-0 select-none z-20">
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCurrentView('studio');
                if (activeTab === 'sync' || activeTab === 'overlays') {
                  setActiveTab('visuals');
                }
              }}
              title="Live Studio Stage"
              className={`w-9 h-9 border-[1.5px] border-black font-mono-tech text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentView === 'studio' && activeTab !== 'sync' && activeTab !== 'overlays'
                  ? 'bg-black text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
              }`}
            >
              ST
            </button>

            <button
              type="button"
              onClick={() => setCurrentView('clipper')}
              title="60M+ Long-Form Audio Clipper"
              className={`w-9 h-9 border-[1.5px] border-black font-mono-tech text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentView === 'clipper'
                  ? 'bg-[#FF3B00] text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
              }`}
            >
              60
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView('studio');
                setActiveTab('visuals');
              }}
              title="Visualizer FX & Geometry"
              className={`w-9 h-9 border-[1.5px] border-black font-mono-tech text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentView === 'studio' && activeTab === 'visuals'
                  ? 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
              }`}
            >
              FX
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView('studio');
                setActiveTab('sync');
              }}
              title="Beat & Sync Engine"
              className={`w-9 h-9 border-[1.5px] border-black font-mono-tech text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentView === 'studio' && activeTab === 'sync'
                  ? 'bg-black text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
              }`}
            >
              BT
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentView('studio');
                setActiveTab('overlays');
              }}
              title="Overlays & VHS Studio"
              className={`w-9 h-9 border-[1.5px] border-black font-mono-tech text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentView === 'studio' && activeTab === 'overlays'
                  ? 'bg-black text-white'
                  : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
              }`}
            >
              VH
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsHelpModalOpen(true)}
            title="Keyboard Shortcuts, Snapshots & Architecture Docs"
            className="w-9 h-9 flex items-center justify-center font-mono-tech text-sm font-bold text-black hover:bg-black hover:text-white border border-transparent hover:border-black transition-colors cursor-pointer"
          >
            ?
          </button>
        </nav>

        {/* 2. Left Control Sidebar (Studio Mode) */}
        {currentView === 'studio' && (
          <aside
            className={`bg-[#F2F1ED] flex flex-col h-full overflow-hidden shrink-0 z-40 transition-all ${
              isMobileDrawerOpen
                ? 'fixed inset-0 top-14 lg:static lg:top-0 w-full lg:w-[292px] xl:w-[308px] border-r-[1.5px] border-black'
                : 'hidden lg:flex lg:w-[292px] xl:w-[308px] border-r-[1.5px] border-black'
            }`}
          >
            {/* Mobile Close Bar */}
            <div className="lg:hidden flex items-center justify-between p-3 bg-[#F7F6F2] border-b-[1.5px] border-black shrink-0">
              <span className="font-mono-tech text-xs font-bold uppercase tracking-wider">
                STUDIO CONTROLS
              </span>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="px-3 py-1 bg-black text-white font-mono-tech text-xs font-bold"
              >
                ✕ CLOSE
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* SYSTEM_NAV Card with orange hard offset shadow */}
              <div className="bg-[#F7F6F2] border-[1.5px] border-black p-4 shadow-[4px_4px_0_#FF3B00]">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#62615C] block mb-2.5">
                  SYSTEM_NAV
                </span>

                <nav className="flex flex-col gap-1.5 font-mono-tech text-[12px]">
                  {primaryNavItems.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`text-left transition-colors cursor-pointer flex items-center justify-between ${
                          isActive
                            ? 'font-bold text-black'
                            : 'font-normal text-[#4A4945] hover:text-black'
                        }`}
                      >
                        <span>
                          {item.label}
                          {isActive ? ' [ACTIVE]' : ''}
                        </span>
                      </button>
                    );
                  })}

                  {(activeTab === 'sync' || activeTab === 'overlays' || activeTab === 'profiles') && (
                    <div className="pt-1.5 mt-1 border-t border-black/15 font-bold text-[#FF3B00] text-[11px]">
                      {activeTab === 'sync'
                        ? 'Beat & Sync [ACTIVE]'
                        : activeTab === 'overlays'
                        ? 'Overlays & VHS [ACTIVE]'
                        : 'Snapshots [ACTIVE]'}
                    </div>
                  )}
                </nav>
              </div>

              {/* Active Inspector View */}
              {activeTab === 'visuals' && (
                <div className="space-y-6">
                  {/* MODULE CONTROL */}
                  <div>
                    <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase mb-4">
                      MODULE CONTROL
                    </div>

                    <div className="space-y-4">
                      <div>
                        <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#62615C] block mb-1.5">
                          ENGINE
                        </span>
                        <button
                          type="button"
                          onClick={handleMatchBpmClick}
                          className="w-full bg-[#111111] hover:bg-[#FF3B00] text-white py-3 px-3 font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer text-center active:translate-y-[1px]"
                        >
                          MATCH BPM ({effectiveBpm})
                        </button>
                      </div>

                      <div>
                        <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#62615C] block mb-1.5">
                          FX_TYPE
                        </span>
                        <select
                          value={config.transitions?.effect || 'zoom_punch'}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              transitions: {
                                ...(p.transitions || { enabled: true, duration: 0.48 }),
                                enabled: e.target.value !== 'none',
                                effect: e.target.value as TransitionEffect
                              }
                            }))
                          }
                          className="w-full bg-[#F7F6F2] border-[1.5px] border-black px-3 py-2.5 font-mono-tech text-xs font-medium text-black rounded-none focus:outline-none focus:border-[#FF3B00] cursor-pointer"
                        >
                          {TRANSITION_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label} ({t.tag})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* GEOMETRY */}
                  <div>
                    <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase mb-4">
                      GEOMETRY
                    </div>

                    <div className="space-y-5">
                      {/* Bar Count */}
                      <div>
                        <div className="flex items-center justify-between font-mono-tech text-[11px] text-black mb-2">
                          <span>Bar Count</span>
                          <span className="tabular-nums font-medium">{config.bars.barCount}</span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={200}
                          step={4}
                          value={config.bars.barCount}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              bars: { ...prev.bars, barCount: parseInt(e.target.value, 10) }
                            }))
                          }
                          className="brutal-slider"
                        />
                      </div>

                      {/* Base Radius */}
                      <div>
                        <div className="flex items-center justify-between font-mono-tech text-[11px] text-black mb-2">
                          <span>Base Radius</span>
                          <span className="tabular-nums font-medium">
                            {config.bars.circleRadius}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={70}
                          max={240}
                          step={5}
                          value={config.bars.circleRadius}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              bars: { ...prev.bars, circleRadius: parseInt(e.target.value, 10) }
                            }))
                          }
                          className="brutal-slider"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Extended Modules & Quick Sub-Panel Links (below fold) */}
                  <div className="pt-4 border-t-[1.5px] border-black/15 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#62615C]">
                        QUICK_MODULES
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono-tech text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setActiveTab('sync')}
                        className="py-1.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white transition-colors uppercase cursor-pointer"
                      >
                        BEAT_SYNC
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('overlays')}
                        className="py-1.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white transition-colors uppercase cursor-pointer"
                      >
                        VHS_TEXT
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('profiles')}
                        className="py-1.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white transition-colors uppercase cursor-pointer"
                      >
                        SNAPSHOTS
                      </button>
                    </div>

                    <VisualizerControls
                      config={config}
                      onUpdateConfig={setConfig}
                      onUploadLogo={handleUploadLogo}
                      onClearLogo={handleClearLogo}
                      onUploadBackground={handleUploadBackground}
                      hasCustomLogo={!!logoImage}
                      hasCustomBg={!!bgMedia}
                      detectedBpm={beatState.bpmEstimate || config.audio.bpm}
                      onTriggerTransition={handleTriggerTransition}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'templates' && (
                <TemplatePicker
                  config={config}
                  onSelectTemplate={handleSelectTemplate}
                  onUpdateConfig={setConfig}
                  onTestTransition={handleTriggerTransition}
                  onOpenGallery={() => setIsGalleryOpen(true)}
                />
              )}

              {activeTab === 'profiles' && (
                <ProfileManager
                  currentConfig={config}
                  onApplyProfile={handleApplyProfile}
                  onRestoreProject={handleRestoreProject}
                  clips={clipperClips}
                  activeProfileId={activeProfile?.id}
                  onNotify={showNotification}
                />
              )}

              {activeTab === 'sync' && (
                <BeatSyncPanel
                  config={config}
                  onUpdateConfig={setConfig}
                  beatState={beatState}
                  playbackTime={playbackTime}
                  duration={duration}
                  onSeek={handleSeek}
                />
              )}

              {activeTab === 'overlays' && (
                <OverlayControls
                  config={config}
                  onUpdateConfig={setConfig}
                  playbackTime={playbackTime}
                  duration={duration}
                />
              )}

              {activeTab === 'audio' && (
                <TrackSelector
                  config={config}
                  onSelectPreset={handleSelectPresetTrack}
                  onUploadAudio={handleUploadAudio}
                  currentTrackId={currentTrackId}
                />
              )}
            </div>
          </aside>
        )}

        {/* 3. Main Viewport: Studio Stage + Bottom Template & Transport Strip, OR 60M+ Clipper */}
        {currentView === 'studio' ? (
          <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {/* Hatched-Stripe Center Stage & Black Canvas Monitor */}
            <CanvasStage
              config={config}
              onUpdateConfig={setConfig}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              playbackTime={playbackTime}
              duration={duration}
              onSeek={handleSeek}
              beatState={beatState}
              renderer={renderer}
              freqData={freqData}
              timeData={timeData}
              liveAnalysisRef={liveAnalysisRef}
              isPausedForExport={isExporting}
              bgMedia={bgMedia}
              logoImage={logoImage}
              onFileDrop={handleFileDrop}
              canvasRef={canvasRef}
              onTriggerTransition={handleTriggerTransition}
              onCaptureSnapshot={handleCaptureSnapshot}
            />

            {/* 4-Column Horizontal Template Strip directly beneath stage */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-t-[1.5px] border-b-[1.5px] border-black bg-[#E9E8E3] shrink-0 select-none">
              {featuredTemplates.map((t, idx) => {
                const isActive = config.template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTemplate(t.id)}
                    className={`px-4 py-3 sm:py-3.5 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                      idx < 3 ? 'lg:border-r-[1.5px] lg:border-black' : ''
                    } ${idx % 2 === 0 ? 'border-r-[1.5px] border-black lg:border-r-[1.5px]' : ''} ${
                      idx < 2 ? 'border-b-[1.5px] border-black lg:border-b-0' : ''
                    } ${
                      isActive
                        ? 'bg-[#FF3B00] text-white'
                        : 'bg-[#E9E8E3] text-black hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <span
                      className={`font-mono-tech text-[9px] tracking-[0.14em] uppercase font-bold ${
                        isActive ? 'text-white/90' : 'text-[#62615C]'
                      }`}
                    >
                      {t.tag}
                    </span>
                    <span className="font-mono-tech text-[11px] sm:text-xs font-bold tracking-tight truncate max-w-full">
                      {t.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Audio Transport Bar */}
            <div className="bg-[#F2F1ED] h-[74px] sm:h-[82px] flex items-stretch shrink-0 select-none">
              {/* Left Play Button & Track Station Meta */}
              <div className="flex items-center gap-3.5 px-4 sm:px-5 border-r-[1.5px] border-black shrink-0 sm:w-[270px] md:w-[295px] min-w-0">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="w-11 h-11 bg-[#141414] hover:bg-[#FF3B00] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                >
                  {isPlaying ? (
                    <span className="text-xs font-black tracking-tighter">❚❚</span>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                      <polygon points="3,1 13,7 3,13" />
                    </svg>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="font-mono-tech text-xs sm:text-[13px] font-bold text-[#FF3B00] truncate">
                    {trackDisplay.station}
                  </div>
                  <div className="font-mono-tech text-[11px] text-[#4A4945] truncate mt-0.5">
                    {trackDisplay.artist}
                  </div>
                </div>
              </div>

              {/* Right Track Title, Timer & Orange/Black Scrubber */}
              <div className="flex-1 flex flex-col justify-center px-4 sm:px-6 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono-tech text-[11px] sm:text-xs font-medium text-black truncate">
                    {trackDisplay.song}
                  </span>
                  <span className="font-mono-tech text-[11px] sm:text-xs text-black tabular-nums shrink-0">
                    {formatTime(playbackTime)} / {formatTime(duration)}
                  </span>
                </div>

                {/* Custom Brutalist Progress Track */}
                <div className="relative h-3.5 border-[1.5px] border-black bg-[#F7F6F2] flex items-center cursor-pointer">
                  <div
                    className="h-full bg-[#FF3B00] pointer-events-none"
                    style={{ width: `${progressPct}%` }}
                  />
                  {/* Solid Black Square Thumb */}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-5 bg-black pointer-events-none"
                    style={{ left: `${progressPct}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.05}
                    value={playbackTime}
                    onChange={(e) => handleSeek(parseFloat(e.target.value))}
                    aria-label="Audio playback position"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  />
                </div>
              </div>
            </div>
          </main>
        ) : (
          /* 60M+ Long Audio Clipper Page (Swiss Brutalist Light Theme) */
          <main className="flex-1 flex flex-col h-full overflow-hidden relative bg-[#F2F1ED] text-black">
            <LongAudioClipperPage
              config={config}
              onUpdateConfig={setConfig}
              audioEngine={audioEngine}
              videoExporter={videoExporter}
              renderer={renderer}
              canvasRef={canvasRef}
              bgMedia={bgMedia}
              logoImage={logoImage}
              onSwitchToStudio={() => setCurrentView('studio')}
              playbackTime={playbackTime}
              duration={duration}
              isPlaying={isPlaying}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onUploadAudioFile={handleUploadAudio}
              audioMediaRef={audioMediaRef}
              videoMediaRef={videoMediaRef}
              decodedAudioBuffer={decodedAudioBuffer}
              waveformPeaks={waveformPeaks}
              isDecodingPcm={isDecodingPcm}
              onDecodeTrackUrl={decodePcmForUrl}
              clips={clipperClips}
              onUpdateClips={setClipperClips}
              onRestoreProject={handleRestoreProject}
              onNotify={showNotification}
            />
          </main>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <nav className="lg:hidden bg-[#F2F1ED] border-t-[1.5px] border-black flex items-center justify-around py-1.5 px-1 shrink-0 z-30 select-none font-mono-tech">
        <button
          type="button"
          onClick={() => {
            setCurrentView('studio');
            setIsMobileDrawerOpen(false);
          }}
          className={`px-2 py-1 text-[10px] font-bold ${
            currentView === 'studio' && !isMobileDrawerOpen
              ? 'bg-black text-white'
              : 'text-black'
          }`}
        >
          STAGE
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentView('studio');
            setActiveTab('visuals');
            setIsMobileDrawerOpen(true);
          }}
          className={`px-2 py-1 text-[10px] font-bold ${
            currentView === 'studio' && isMobileDrawerOpen && activeTab === 'visuals'
              ? 'bg-[#FF3B00] text-white'
              : 'text-black'
          }`}
        >
          FX
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentView('studio');
            setActiveTab('templates');
            setIsMobileDrawerOpen(true);
          }}
          className={`px-2 py-1 text-[10px] font-bold ${
            currentView === 'studio' && isMobileDrawerOpen && activeTab === 'templates'
              ? 'bg-[#FF3B00] text-white'
              : 'text-black'
          }`}
        >
          TPL
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentView('studio');
            setActiveTab('audio');
            setIsMobileDrawerOpen(true);
          }}
          className={`px-2 py-1 text-[10px] font-bold ${
            currentView === 'studio' && isMobileDrawerOpen && activeTab === 'audio'
              ? 'bg-[#FF3B00] text-white'
              : 'text-black'
          }`}
        >
          AUDIO
        </button>

        <button
          type="button"
          onClick={() => {
            setCurrentView('clipper');
            setIsMobileDrawerOpen(false);
          }}
          className={`px-2 py-1 text-[10px] font-bold ${
            currentView === 'clipper' ? 'bg-[#FF3B00] text-white' : 'text-black'
          }`}
        >
          60M+
        </button>
      </nav>

      {/* Floating System Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 lg:bottom-24 left-1/2 -translate-x-1/2 bg-black border-[1.5px] border-[#FF3B00] text-white px-4 py-2 font-mono-tech text-xs font-bold shadow-[4px_4px_0_#FF3B00] flex items-center gap-2.5 z-50 pointer-events-none">
          <span className="w-2 h-2 bg-[#FF3B00]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Help & Shortcuts Modal (? rail button) */}
      {isHelpModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#F2F1ED] border-2 border-black shadow-[6px_6px_0_#FF3B00] max-w-md w-full p-5 font-mono-tech text-black space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black">
              <h3 className="font-display-condensed text-lg font-bold uppercase tracking-wide">
                PULSECRAFT STUDIO // GUIDE
              </h3>
              <button
                type="button"
                onClick={() => setIsHelpModalOpen(false)}
                className="px-2 py-0.5 border border-black hover:bg-black hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-black/15">
                <span className="text-[#62615C]">Play / Pause</span>
                <kbd className="px-2 py-0.5 bg-black text-white font-bold">SPACE</kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-black/15">
                <span className="text-[#62615C]">Seek ±5s / ±10s</span>
                <kbd className="px-2 py-0.5 bg-white border border-black font-bold">◄ / ► (+SHIFT)</kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-black/15">
                <span className="text-[#62615C]">Rail Shortcuts</span>
                <span className="font-bold">ST · 60M+ · FX · BEAT · VHS</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsHelpModalOpen(false);
                  setIsRepoMetaOpen(true);
                }}
                className="flex-1 py-2 border-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white text-xs font-bold uppercase transition-colors"
              >
                ARCHITECTURE / DOCS
              </button>
              <button
                type="button"
                onClick={() => setIsHelpModalOpen(false)}
                className="flex-1 py-2 bg-[#FF3B00] border-[1.5px] border-black text-white text-xs font-bold uppercase hover:bg-[#e03400] transition-colors"
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Quality Video Export Dialog */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => {
          if (!isExporting) {
            setIsExportModalOpen(false);
            setCompletedBlob(null);
          }
        }}
        config={config}
        onUpdateConfig={setConfig}
        onStartExport={handleStartExport}
        onCancelExport={() => {
          if (headlessExportTimerRef.current) {
            clearInterval(headlessExportTimerRef.current);
            headlessExportTimerRef.current = null;
          }
          videoExporter.cancelExport();
          setIsExporting(false);
        }}
        isExporting={isExporting}
        exportProgress={exportProgress}
        exportElapsed={exportElapsed}
        exportTotalDuration={exportTotalDuration}
        completedBlob={completedBlob}
        completedFormat={completedFormat}
        onDownloadCompleted={handleDownloadCompleted}
        onCaptureSnapshot={handleCaptureSnapshot}
        trackDuration={duration || config.audio.duration || 15}
        currentPlaybackTime={playbackTime}
      />

      {/* GitHub Repo Metadata & Tech Stack Architecture Modal */}
      <RepoMetaModal isOpen={isRepoMetaOpen} onClose={() => setIsRepoMetaOpen(false)} />

      {/* Searchable Community Preset Gallery Dialog */}
      <PresetGalleryModal
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        currentConfig={config}
        onLoadPreset={handleLoadGalleryPreset}
        onNotify={showNotification}
      />
    </div>
  );
}
