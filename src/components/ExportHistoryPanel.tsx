import React from 'react';
import { ExportHistoryItem } from '../types/visualizer';
import { formatLongTime } from '../constants/exportFormats';

interface ExportHistoryPanelProps {
  history: ExportHistoryItem[];
  onDownloadItem: (item: ExportHistoryItem) => void;
  onPreviewItem: (item: ExportHistoryItem) => void;
  onRemoveItem: (id: string) => void;
  onClearHistory: () => void;
}

export const ExportHistoryPanel: React.FC<ExportHistoryPanelProps> = ({
  history,
  onDownloadItem,
  onPreviewItem,
  onRemoveItem,
  onClearHistory
}) => {
  return (
    <div className="bg-[#F7F6F2] border-[1.5px] border-black p-4 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10px] bg-black text-white font-bold px-1.5 py-0.5 uppercase tracking-wider">
              SESSION_VAULT
            </span>
            <h3 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide">
              EXPORT HISTORY ({history.length})
            </h3>
          </div>
          <p className="font-mono-tech text-[11px] text-[#62615C] mt-1">
            Rendered MP4 / WebM clips cached in session memory for instant re-download.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="font-mono-tech text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black px-2.5 py-1 border-[1.5px] border-black transition-colors uppercase cursor-pointer shrink-0"
            title="Clear export history"
          >
            CLEAR VAULT
          </button>
        )}
      </div>

      {/* History Items List */}
      <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px]">
        {history.map((item) => {
          const isMp4 = item.filename?.toLowerCase().endsWith('.mp4');
          return (
            <div
              key={item.id}
              className="p-3 bg-[#F2F1ED] border-[1.5px] border-black hover:bg-[#E9E8E3] transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <span className="font-mono-tech text-[9px] bg-black text-white font-bold px-1.5 py-0.5">
                      {isMp4 ? 'MP4' : 'WEBM'}
                    </span>
                    <span className="font-mono-tech text-[9px] bg-white border border-black text-black font-bold px-1.5 py-0.5">
                      {item.aspectRatio}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#FF3B00] font-bold tabular-nums">
                      {item.blobSizeMb} MB
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#62615C] uppercase">
                      {item.fps} FPS · {item.template}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#62615C] tabular-nums">
                      {new Date(item.exportedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>

                  <h4 className="font-mono-tech font-bold text-xs text-black truncate">
                    {item.clipName}
                  </h4>

                  <div className="font-mono-tech text-[10px] text-[#62615C] mt-0.5 tabular-nums">
                    Range: <span className="text-black font-bold">{formatLongTime(item.startTime)}</span> →{' '}
                    <span className="text-black font-bold">{formatLongTime(item.endTime)}</span> ({item.duration.toFixed(1)}s)
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewItem(item)}
                    className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black px-2 py-1 transition-colors cursor-pointer"
                    title="Preview exported video"
                  >
                    PREVIEW
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownloadItem(item)}
                    className="font-mono-tech text-[10px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border border-black px-2.5 py-1 transition-colors flex items-center gap-1 cursor-pointer"
                    title="Re-download video file"
                  >
                    <span>SAVE</span>
                    <span>⤓</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="text-[#62615C] hover:text-[#FF3B00] px-1.5 py-0.5 font-mono-tech text-xs font-bold cursor-pointer"
                    title="Remove from history"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {history.length === 0 && (
          <div className="py-10 px-4 text-center border-[1.5px] border-dashed border-black bg-[#F2F1ED]">
            <p className="font-mono-tech text-xs font-bold text-black uppercase">
              NO EXPORTED CLIPS IN SESSION VAULT
            </p>
            <p className="font-mono-tech text-[10px] text-[#62615C] mt-1">
              Render any clip or run the batch queue and finished exports will appear here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
