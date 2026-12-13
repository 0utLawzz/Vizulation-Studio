import React, { useRef } from 'react';
import { VisualizerConfig, PresetTrack } from '../types/visualizer';
import { PRESET_TRACKS } from '../constants/presets';
import { Upload, Play, Check } from 'lucide-react';

interface TrackSelectorProps {
  config: VisualizerConfig;
  onSelectPreset: (track: PresetTrack) => void;
  onUploadAudio: (file: File) => void;
  currentTrackId: string;
}

export const TrackSelector: React.FC<TrackSelectorProps> = ({
  config,
  onSelectPreset,
  onUploadAudio,
  currentTrackId
}) => {
  void config;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onUploadAudio(e.target.files[0]);
    }
  };

  return (
    <div className="space-y-5 font-mono-tech text-black">
      <div>
        <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase mb-3">
          AUDIO & MEDIA
        </div>

        {/* Upload Dropzone */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full border-[1.5px] border-dashed border-black bg-[#F7F6F2] hover:bg-white p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="w-10 h-10 bg-black text-white flex items-center justify-center mb-2">
            <Upload className="w-4 h-4" />
          </div>

          <span className="text-xs font-bold uppercase">LOAD AUDIO / MP4</span>
          <span className="text-[10px] text-[#62615C] mt-1">
            MP3 · WAV · FLAC · M4A · MP4
          </span>
        </button>
      </div>

      {/* Preset Tracks */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase tracking-[0.12em] text-[#62615C] block">
          LIBRARY_TRACKS
        </span>

        <div className="space-y-1.5">
          {PRESET_TRACKS.map((track) => {
            const isSelected = currentTrackId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectPreset(track)}
                className={`w-full text-left p-2.5 border-[1.5px] border-black flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#FF3B00] text-white'
                    : 'bg-[#F7F6F2] text-black hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-black text-white' : 'bg-black/10 text-black'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{track.name}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isSelected ? 'text-white/85' : 'text-[#62615C]'
                      }`}
                    >
                      {track.artist}
                    </div>
                  </div>
                </div>

                <span className="text-[10px] font-bold tabular-nums shrink-0">
                  {track.bpm}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
