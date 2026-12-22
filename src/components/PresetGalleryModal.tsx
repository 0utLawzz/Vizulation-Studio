import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AspectRatio, TemplateId, VisualizerConfig } from '../types/visualizer';
import { COMMUNITY_PRESETS, CommunityPreset } from '../constants/communityPresets';
import { profileStorageService } from '../services/profileManager';
import { VisualizerRenderer } from '../services/visualizerRenderer';
import { generateSyntheticTestFrame } from '../services/bpmTransitionMatcher';
import {
  Search,
  X,
  Star,
  BookmarkPlus,
  Download,
  Play,
  Sliders,
  Sparkles,
  RotateCcw
} from 'lucide-react';

const FAVORITES_KEY = 'pulsecraft_gallery_favorites_v1';

interface PresetGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig: VisualizerConfig;
  onLoadPreset: (config: VisualizerConfig, meta: { name: string; keepAudio: boolean }) => void;
  onNotify?: (message: string) => void;
}

/**
 * Lightweight geometric SVG preview matching the preset's template silhouette and color palette.
 * Keeps the gallery grid snappy with zero extra WebGL/canvas overhead.
 */
const PresetThumbSvg: React.FC<{ config: VisualizerConfig }> = ({ config }) => {
  const pri = config.bars.primaryColor || '#FF3B00';
  const sec = config.bars.secondaryColor || '#FFFFFF';
  const acc = config.bars.accentColor || '#38BDF8';
  const tpl: TemplateId = config.template;

  return (
    <div className="w-full h-full bg-[#09090C] relative overflow-hidden flex items-center justify-center">
      <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
        {/* Subtle radial glow backdrop */}
        <defs>
          <radialGradient id={`g_${tpl}_${pri.replace('#', '')}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={pri} stopOpacity="0.28" />
            <stop offset="100%" stopColor="#09090C" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="160" height="90" fill={`url(#g_${tpl}_${pri.replace('#', '')})`} />

        {/* Template-specific silhouette */}
        {tpl === 'cyber_horizon' ? (
          <>
            {Array.from({ length: 18 }).map((_, i) => {
              const h = 8 + Math.abs(Math.sin(i * 0.65)) * 18;
              return (
                <React.Fragment key={i}>
                  <rect x={8 + i * 8} y={4} width={4} height={h} fill={i % 2 === 0 ? pri : sec} />
                  <rect
                    x={8 + i * 8}
                    y={86 - h}
                    width={4}
                    height={h}
                    fill={i % 2 === 0 ? sec : acc}
                  />
                </React.Fragment>
              );
            })}
            <path
              d="M8,45 Q32,32 56,45 T104,45 T152,45"
              fill="none"
              stroke={acc}
              strokeWidth="2"
            />
          </>
        ) : tpl === 'monstercat_bars' ? (
          <>
            {Array.from({ length: 18 }).map((_, i) => {
              const h = 10 + Math.abs(Math.sin(i * 0.45 + 0.4)) * 46;
              return (
                <rect
                  key={i}
                  x={10 + i * 7.8}
                  y={76 - h}
                  width={5}
                  height={h}
                  fill={i % 3 === 0 ? acc : i % 2 === 0 ? pri : sec}
                />
              );
            })}
            <line x1="8" y1="78" x2="152" y2="78" stroke={sec} strokeWidth="1.5" />
          </>
        ) : tpl === 'twin_woofers' ? (
          <>
            <circle cx="48" cy="44" r="21" fill="#18181B" stroke={pri} strokeWidth="2.5" />
            <circle cx="48" cy="44" r="8" fill={sec} />
            <circle cx="112" cy="44" r="21" fill="#18181B" stroke={pri} strokeWidth="2.5" />
            <circle cx="112" cy="44" r="8" fill={sec} />
            <path
              d="M8,76 Q40,66 72,76 T152,76"
              fill="none"
              stroke={acc}
              strokeWidth="2"
            />
          </>
        ) : tpl === 'neon_box_frame' ? (
          <>
            <rect
              x="44"
              y="14"
              width="72"
              height="62"
              fill="none"
              stroke={pri}
              strokeWidth="2.5"
            />
            <rect
              x="54"
              y="24"
              width="52"
              height="42"
              fill="none"
              stroke={acc}
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <circle cx="80" cy="45" r="9" fill={sec} />
          </>
        ) : tpl === 'tunnel_portal' || tpl === 'neon_grid' ? (
          <>
            <rect x="24" y="10" width="112" height="70" fill="none" stroke={pri} strokeWidth="1.5" />
            <rect x="44" y="22" width="72" height="46" fill="none" stroke={sec} strokeWidth="1.5" />
            <rect x="62" y="32" width="36" height="26" fill="none" stroke={acc} strokeWidth="1.5" />
            <line x1="0" y1="0" x2="62" y2="32" stroke={pri} strokeOpacity="0.4" />
            <line x1="160" y1="0" x2="98" y2="32" stroke={pri} strokeOpacity="0.4" />
            <line x1="0" y1="90" x2="62" y2="58" stroke={pri} strokeOpacity="0.4" />
            <line x1="160" y1="90" x2="98" y2="58" stroke={pri} strokeOpacity="0.4" />
          </>
        ) : (
          <>
            {/* Radial / Circular / Vinyl / Starburst / Crown / Classic */}
            {Array.from({ length: 28 }).map((_, i) => {
              const angle = (i / 28) * Math.PI * 2;
              const inner = 19;
              const outer =
                inner +
                6 +
                Math.abs(Math.sin(i * (tpl === 'phonk_crown' ? 1.5 : 0.7))) *
                  (tpl === 'starburst' ? 22 : 16);
              const x1 = 80 + Math.cos(angle) * inner;
              const y1 = 45 + Math.sin(angle) * inner;
              const x2 = 80 + Math.cos(angle) * outer;
              const y2 = 45 + Math.sin(angle) * outer;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i % 3 === 0 ? acc : i % 2 === 0 ? pri : sec}
                  strokeWidth={tpl === 'starburst' ? 1.5 : 2.2}
                />
              );
            })}
            <circle cx="80" cy="45" r="16" fill="#09090C" stroke={pri} strokeWidth="2.2" />
            <circle cx="80" cy="45" r="7" fill={sec} fillOpacity="0.9" />
          </>
        )}

        {/* Corner edge-light indicator */}
        {config.runningEdgeLight?.enabled && (
          <rect
            x="3"
            y="3"
            width="154"
            height="84"
            fill="none"
            stroke={config.runningEdgeLight.color || pri}
            strokeWidth="1.5"
            strokeDasharray="18 22"
          />
        )}
      </svg>

      {/* Ratio Corner Stamp */}
      <span className="absolute top-1.5 left-1.5 font-mono-tech text-[9px] font-bold bg-black/85 text-white border border-white/25 px-1 py-0.5 leading-none">
        {config.aspectRatio}
      </span>
    </div>
  );
};

export const PresetGalleryModal: React.FC<PresetGalleryModalProps> = ({
  isOpen,
  onClose,
  currentConfig,
  onLoadPreset,
  onNotify
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'community' | 'saved' | 'favorites'>(
    'all'
  );
  const [genreFilter, setGenreFilter] = useState<string>('ALL');
  const [ratioFilter, setRatioFilter] = useState<'ALL' | AspectRatio>('ALL');
  const [sortBy, setSortBy] = useState<'curated' | 'name' | 'bars'>('curated');
  const [keepAudio, setKeepAudio] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(COMMUNITY_PRESETS[0].id);

  const [savedRevision, setSavedRevision] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignored
    }
    return [];
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewRendererRef = useRef<VisualizerRenderer | null>(null);

  // Combine curated community presets + user's local saved snapshots
  const allPresets = useMemo<CommunityPreset[]>(() => {
    void savedRevision;
    const savedProfiles = profileStorageService
      .loadProfiles()
      .filter((p) => !p.isBuiltIn)
      .map<CommunityPreset>((p) => ({
        id: p.id,
        name: p.name,
        author: 'YOU (LOCAL)',
        genre: p.config.template.replace(/_/g, ' ').toUpperCase(),
        description: p.description || 'Saved snapshot stored in browser localStorage.',
        tags: [
          'saved',
          'local',
          p.config.template,
          p.config.aspectRatio,
          p.config.centerBadge.effect || 'rotate_beat'
        ],
        aspectRatio: p.config.aspectRatio,
        bpmHint: `${p.config.audio?.bpm || 128} BPM`,
        source: 'saved',
        isBuiltIn: false,
        config: p.config
      }));

    return [...COMMUNITY_PRESETS, ...savedProfiles];
  }, [savedRevision, isOpen]);

  // Unique genres derived from catalog
  const genres = useMemo(() => {
    const set = new Set<string>();
    COMMUNITY_PRESETS.forEach((p) => set.add(p.genre));
    return ['ALL', ...Array.from(set)];
  }, []);

  // Filtered + sorted preset list
  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = allPresets.filter((p) => {
      if (sourceFilter === 'community' && p.source !== 'community') return false;
      if (sourceFilter === 'saved' && p.source !== 'saved') return false;
      if (sourceFilter === 'favorites' && !favorites.includes(p.id)) return false;
      if (genreFilter !== 'ALL' && p.genre !== genreFilter) return false;
      if (ratioFilter !== 'ALL' && p.aspectRatio !== ratioFilter) return false;

      if (!q) return true;
      const haystack = [
        p.name,
        p.author,
        p.genre,
        p.description,
        p.aspectRatio,
        p.config.template,
        p.config.centerBadge.effect || '',
        p.config.overlays.particleBurstStyle || '',
        ...p.tags
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'bars') {
      return [...list].sort((a, b) => (b.config.bars.barCount || 0) - (a.config.bars.barCount || 0));
    }
    return list;
  }, [allPresets, searchQuery, sourceFilter, genreFilter, ratioFilter, sortBy, favorites]);

  const selectedPreset = useMemo(() => {
    return (
      filteredPresets.find((p) => p.id === selectedId) ||
      allPresets.find((p) => p.id === selectedId) ||
      filteredPresets[0] ||
      allPresets[0] ||
      null
    );
  }, [filteredPresets, allPresets, selectedId]);

  // Persist favorites
  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Ignored
      }
      return next;
    });
  };

  // Keyboard shortcuts inside dialog (Esc closes, / focuses search)
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Auto-focus search input when opening
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  // Live animated preview canvas for the selected preset (zero-load synthetic beat driver)
  const selectedConfigRef = useRef<VisualizerConfig | null>(null);
  selectedConfigRef.current = selectedPreset?.config || null;

  useEffect(() => {
    if (!isOpen) return;

    if (!previewRendererRef.current) {
      previewRendererRef.current = new VisualizerRenderer();
    }
    const r = previewRendererRef.current;

    let animId = 0;
    let lastDraw = 0;

    const loop = (now: number) => {
      const canvas = previewCanvasRef.current;
      const cfg = selectedConfigRef.current;
      if (canvas && cfg && now - lastDraw >= 30) {
        lastDraw = now;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          const simTime = now / 1000;
          const bpm = cfg.audio?.bpm || 128;
          const analysis = generateSyntheticTestFrame(simTime, bpm);
          const safeCfg: VisualizerConfig = {
            ...cfg,
            preview: {
              ...cfg.preview,
              resolution: '480p',
              disableBlur: true,
              glowMode: 'fast_halo',
              zeroLoadTestMode: true
            }
          };

          r.render(
            ctx,
            canvas.width,
            canvas.height,
            safeCfg,
            analysis.freqData,
            analysis.timeData,
            analysis.beatState,
            null,
            null,
            simTime
          );
        }
      }
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLoadSelected = (preset: CommunityPreset) => {
    onLoadPreset(preset.config, { name: preset.name, keepAudio });
    onClose();
  };

  const handleSaveCopy = (preset: CommunityPreset) => {
    const saved = profileStorageService.saveProfile(
      `${preset.name}`,
      preset.description,
      preset.config
    );
    setSavedRevision((v) => v + 1);
    onNotify?.(`Saved "${saved.name}" to local snapshots`);
  };

  const handleExportPresetJson = (preset: CommunityPreset) => {
    profileStorageService.exportProfileAsJson({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isBuiltIn: preset.isBuiltIn,
      config: preset.config
    });
    onNotify?.(`Exported "${preset.name}" JSON`);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSourceFilter('all');
    setGenreFilter('ALL');
    setRatioFilter('ALL');
    setSortBy('curated');
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    sourceFilter !== 'all' ||
    genreFilter !== 'ALL' ||
    ratioFilter !== 'ALL';

  const savedCount = allPresets.filter((p) => p.source === 'saved').length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Community Preset Gallery"
    >
      <div
        className="bg-[#F2F1ED] border-2 border-black shadow-[8px_8px_0_#FF3B00] w-full max-w-6xl h-[92vh] sm:h-[86vh] flex flex-col overflow-hidden font-mono-tech text-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-[#F7F6F2] border-b-[1.5px] border-black shrink-0 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="bg-[#FF3B00] text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wider shrink-0">
              PRESET_GALLERY
            </span>
            <h2 className="font-display-condensed text-xl sm:text-2xl font-bold uppercase tracking-tight truncate">
              COMMUNITY VISUALIZER TEMPLATES
            </h2>
            <span className="hidden md:inline-block text-[10px] bg-black text-white px-1.5 py-0.5 font-bold tabular-nums">
              {filteredPresets.length} / {allPresets.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 border-[1.5px] border-black bg-[#E9E8E3] hover:bg-black hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            title="Close Gallery (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">CLOSE</span>
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-3 sm:px-5 bg-[#E9E8E3] border-b-[1.5px] border-black space-y-2.5 shrink-0">
          <div className="flex flex-col md:flex-row gap-2">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#62615C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates, genres, authors, effects (e.g. phonk, vinyl, 9:16, shockwave)..."
                className="w-full bg-[#F7F6F2] border-[1.5px] border-black pl-9 pr-8 py-2 text-xs text-black placeholder:text-[#62615C] focus:outline-none focus:border-[#FF3B00]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#62615C] hover:text-black cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Source Tabs + Sort */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex border-[1.5px] border-black bg-[#F7F6F2] text-[10px] font-bold">
                {(
                  [
                    { id: 'all', label: `ALL (${allPresets.length})` },
                    { id: 'community', label: `COMMUNITY (${COMMUNITY_PRESETS.length})` },
                    { id: 'saved', label: `SAVED (${savedCount})` },
                    { id: 'favorites', label: `★ (${favorites.length})` }
                  ] as const
                ).map((tab, idx) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSourceFilter(tab.id)}
                    className={`px-2.5 py-2 cursor-pointer transition-colors ${
                      idx > 0 ? 'border-l-[1.5px] border-black' : ''
                    } ${
                      sourceFilter === tab.id
                        ? 'bg-black text-white'
                        : 'text-black hover:bg-[#E9E8E3]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={ratioFilter}
                onChange={(e) => setRatioFilter(e.target.value as 'ALL' | AspectRatio)}
                className="bg-[#F7F6F2] border-[1.5px] border-black px-2 py-2 text-[10px] font-bold text-black cursor-pointer"
                aria-label="Filter by aspect ratio"
              >
                <option value="ALL">ALL RATIOS</option>
                <option value="16:9">16:9 WIDE</option>
                <option value="9:16">9:16 VERTICAL</option>
                <option value="1:1">1:1 SQUARE</option>
                <option value="4:5">4:5 PORTRAIT</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'curated' | 'name' | 'bars')}
                className="bg-[#F7F6F2] border-[1.5px] border-black px-2 py-2 text-[10px] font-bold text-black cursor-pointer"
                aria-label="Sort presets"
              >
                <option value="curated">SORT: CURATED</option>
                <option value="name">SORT: A–Z</option>
                <option value="bars">SORT: MOST BARS</option>
              </select>
            </div>
          </div>

          {/* Genre Filter Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenreFilter(g)}
                className={`px-2 py-1 border border-black text-[10px] font-bold uppercase whitespace-nowrap cursor-pointer transition-colors ${
                  genreFilter === g
                    ? 'bg-[#FF3B00] text-white'
                    : 'bg-[#F7F6F2] text-black hover:bg-black hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ml-auto px-2 py-1 border border-black bg-black text-white hover:bg-[#FF3B00] text-[10px] font-bold uppercase whitespace-nowrap flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                RESET
              </button>
            )}
          </div>
        </div>

        {/* Main Split Body: Scrollable Grid + Live Animated Inspector */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Preset Cards Grid */}
          <div className="lg:col-span-7 xl:col-span-8 overflow-y-auto p-3 sm:p-5 border-b-[1.5px] lg:border-b-0 lg:border-r-[1.5px] border-black">
            {filteredPresets.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center border-[1.5px] border-dashed border-black bg-[#F7F6F2] p-8 text-center">
                <Sparkles className="w-7 h-7 text-[#FF3B00] mb-2" />
                <p className="font-display-condensed text-xl font-bold uppercase">
                  NO MATCHING PRESETS
                </p>
                <p className="text-xs text-[#62615C] mt-1 max-w-sm">
                  Try clearing your search keyword or switching the genre, source, or aspect ratio
                  filter.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 px-4 py-2 bg-black hover:bg-[#FF3B00] text-white border-[1.5px] border-black text-xs font-bold uppercase cursor-pointer"
                >
                  RESET FILTERS
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredPresets.map((preset) => {
                  const isSelected = selectedPreset?.id === preset.id;
                  const isFav = favorites.includes(preset.id);
                  const isCurrentTpl =
                    currentConfig.template === preset.config.template &&
                    currentConfig.bars.primaryColor === preset.config.bars.primaryColor;

                  return (
                    <div
                      key={preset.id}
                      onClick={() => setSelectedId(preset.id)}
                      onDoubleClick={() => handleLoadSelected(preset)}
                      className={`flex flex-col border-[1.5px] cursor-pointer transition-all select-none ${
                        isSelected
                          ? 'bg-[#F7F6F2] border-[#FF3B00] shadow-[4px_4px_0_#FF3B00]'
                          : 'bg-[#F7F6F2] border-black hover:bg-white hover:shadow-[3px_3px_0_#000]'
                      }`}
                    >
                      {/* Thumbnail */}
                      <div className="aspect-video border-b-[1.5px] border-black relative">
                        <PresetThumbSvg config={preset.config} />

                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(preset.id, e)}
                          title={isFav ? 'Remove from favorites' : 'Bookmark preset'}
                          className={`absolute top-1.5 right-1.5 p-1 border cursor-pointer transition-colors ${
                            isFav
                              ? 'bg-[#FF3B00] border-black text-white'
                              : 'bg-black/80 border-white/25 text-white hover:bg-[#FF3B00]'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                        </button>

                        {preset.source === 'saved' && (
                          <span className="absolute bottom-1.5 left-1.5 bg-white text-black border border-black text-[8px] font-bold px-1 py-0.5 uppercase">
                            SAVED
                          </span>
                        )}
                        {isCurrentTpl && (
                          <span className="absolute bottom-1.5 right-1.5 bg-[#FF3B00] text-white border border-black text-[8px] font-bold px-1 py-0.5 uppercase">
                            LOADED
                          </span>
                        )}
                      </div>

                      {/* Card Body */}
                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-center justify-between gap-1 text-[9px] text-[#62615C] font-bold uppercase">
                            <span className="truncate">{preset.genre}</span>
                            <span className="tabular-nums shrink-0">
                              {preset.config.bars.barCount} BARS
                            </span>
                          </div>
                          <h3 className="font-bold text-xs text-black leading-snug mt-0.5 truncate">
                            {preset.name}
                          </h3>
                          <p className="text-[10px] text-[#62615C] truncate mt-0.5">
                            {preset.author}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-black/15">
                          <div className="flex items-center gap-1">
                            {[
                              preset.config.bars.primaryColor,
                              preset.config.bars.secondaryColor,
                              preset.config.bars.accentColor
                            ].map((hex, i) => (
                              <span
                                key={i}
                                className="w-3 h-3 border border-black"
                                style={{ backgroundColor: hex }}
                                title={hex}
                              />
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadSelected(preset);
                            }}
                            className="px-2 py-0.5 bg-black hover:bg-[#FF3B00] text-white text-[9px] font-bold uppercase cursor-pointer transition-colors"
                          >
                            LOAD
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Live Animated Preview & Spec Inspector */}
          <div className="lg:col-span-5 xl:col-span-4 bg-[#F7F6F2] flex flex-col min-h-0 overflow-y-auto">
            {selectedPreset ? (
              <div className="p-4 space-y-4 flex-1 flex flex-col">
                {/* Hatched Live Canvas Monitor */}
                <div className="bg-hatch-stripes border-[1.5px] border-black p-2.5">
                  <div className="flex items-center justify-between text-[9px] font-bold uppercase mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-[#FF3B00] animate-pulse" />
                      LIVE_PREVIEW (0-LOAD)
                    </span>
                    <span className="text-[#62615C]">{selectedPreset.bpmHint}</span>
                  </div>
                  <div className="bg-black border-2 border-black aspect-video w-full overflow-hidden">
                    <canvas
                      ref={previewCanvasRef}
                      width={480}
                      height={270}
                      className="w-full h-full object-contain block"
                    />
                  </div>
                </div>

                {/* Preset Details */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] bg-black text-white px-1.5 py-0.5 font-bold uppercase">
                      {selectedPreset.genre}
                    </span>
                    <span className="text-[10px] text-[#62615C] font-bold">
                      {selectedPreset.author}
                    </span>
                  </div>
                  <h3 className="font-display-condensed text-2xl font-bold uppercase leading-tight">
                    {selectedPreset.name}
                  </h3>
                  <p className="text-[11px] text-[#4A4945] leading-relaxed">
                    {selectedPreset.description}
                  </p>
                </div>

                {/* Technical Spec Matrix */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px] border-t-[1.5px] border-b-[1.5px] border-black py-3">
                  <div className="bg-[#F2F1ED] border border-black p-2">
                    <span className="text-[#62615C] block text-[9px] uppercase">ENGINE</span>
                    <strong className="uppercase">{selectedPreset.config.template}</strong>
                  </div>
                  <div className="bg-[#F2F1ED] border border-black p-2">
                    <span className="text-[#62615C] block text-[9px] uppercase">RATIO / BARS</span>
                    <strong className="tabular-nums">
                      {selectedPreset.aspectRatio} · {selectedPreset.config.bars.barCount}
                    </strong>
                  </div>
                  <div className="bg-[#F2F1ED] border border-black p-2">
                    <span className="text-[#62615C] block text-[9px] uppercase">BADGE FX</span>
                    <strong className="uppercase">
                      {(selectedPreset.config.centerBadge.effect || 'rotate_beat').replace(
                        /_/g,
                        ' '
                      )}
                    </strong>
                  </div>
                  <div className="bg-[#F2F1ED] border border-black p-2">
                    <span className="text-[#62615C] block text-[9px] uppercase">BURST FX</span>
                    <strong className="uppercase">
                      {selectedPreset.config.overlays.particleBurstOnKick
                        ? (
                            selectedPreset.config.overlays.particleBurstStyle || 'radial_sparks'
                          ).replace(/_/g, ' ')
                        : 'OFF'}
                    </strong>
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-1">
                  {selectedPreset.tags.slice(0, 8).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSearchQuery(tag)}
                      className="text-[9px] px-1.5 py-0.5 bg-[#E9E8E3] border border-black hover:bg-black hover:text-white cursor-pointer uppercase"
                      title={`Filter by #${tag}`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>

                {/* Keep Audio Toggle + Action Buttons */}
                <div className="mt-auto pt-2 space-y-2.5">
                  <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer bg-[#E9E8E3] border border-black p-2">
                    <input
                      type="checkbox"
                      checked={keepAudio}
                      onChange={(e) => setKeepAudio(e.target.checked)}
                      className="accent-[#FF3B00]"
                    />
                    <Sliders className="w-3.5 h-3.5 text-[#FF3B00]" />
                    <span>Keep my current audio track loaded</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleLoadSelected(selectedPreset)}
                    className="w-full py-3 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black font-mono-tech text-xs font-bold uppercase shadow-[3px_3px_0_#000] active:translate-y-[1px] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>LOAD PRESET INTO STUDIO</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveCopy(selectedPreset)}
                      className="py-2 bg-[#F2F1ED] hover:bg-black hover:text-white text-black border-[1.5px] border-black text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>SAVE COPY</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportPresetJson(selectedPreset)}
                      className="py-2 bg-[#F2F1ED] hover:bg-black hover:text-white text-black border-[1.5px] border-black text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>EXPORT .JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-[#62615C]">
                Select any preset to inspect live reactivity.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
