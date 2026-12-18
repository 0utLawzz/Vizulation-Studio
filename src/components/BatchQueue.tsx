import React from 'react';
import { BatchQueueItem } from '../types/visualizer';
import { formatLongTime, estimateClipFileSize } from '../constants/exportFormats';

interface BatchQueueProps {
  queue: BatchQueueItem[];
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  onStartBatchExport: () => void;
  onCancelBatchExport: () => void;
  isBatchExporting: boolean;
  currentExportingId: string | null;
  overallProgress: number;
  onDownloadCompletedItem: (item: BatchQueueItem) => void;
  onPreviewItem: (item: BatchQueueItem) => void;
}

export const BatchQueue: React.FC<BatchQueueProps> = ({
  queue,
  onRemoveItem,
  onClearQueue,
  onStartBatchExport,
  onCancelBatchExport,
  isBatchExporting,
  currentExportingId,
  overallProgress,
  onDownloadCompletedItem,
  onPreviewItem
}) => {
  const totalDuration = queue.reduce(
    (acc, item) => acc + Math.max(0, item.endTime - item.startTime),
    0
  );

  const totalEstimatedMb = queue.reduce((acc, item) => {
    const dur = Math.max(0, item.endTime - item.startTime);
    return acc + estimateClipFileSize(dur, item.bitrateBps);
  }, 0);

  const pendingCount = queue.filter((q) => q.status === 'pending').length;
  const completedCount = queue.filter((q) => q.status === 'completed').length;

  return (
    <div className="bg-[#F7F6F2] border-[1.5px] border-black p-4 flex flex-col h-full">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-[1.5px] border-black">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10px] bg-black text-white font-bold px-1.5 py-0.5 uppercase tracking-wider">
              QUEUE_ENGINE
            </span>
            <h3 className="font-display-condensed text-base font-bold text-black uppercase tracking-wide">
              BATCH RENDER PIPELINE
            </h3>
          </div>
          <p className="font-mono-tech text-[11px] text-[#62615C] mt-1 tabular-nums">
            {queue.length} Tasks ({completedCount} Done · {pendingCount} Pending) · ~{totalDuration.toFixed(1)}s · ~{totalEstimatedMb.toFixed(1)} MB
          </p>
        </div>

        {/* Master Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {queue.length > 0 && !isBatchExporting && (
            <button
              type="button"
              onClick={onClearQueue}
              className="font-mono-tech text-[10px] font-bold bg-[#E9E8E3] hover:bg-black hover:text-white text-black px-2.5 py-1.5 border-[1.5px] border-black transition-colors uppercase cursor-pointer"
              title="Clear all tasks from queue"
            >
              CLEAR ALL
            </button>
          )}

          {isBatchExporting ? (
            <button
              type="button"
              onClick={onCancelBatchExport}
              className="font-mono-tech text-[11px] font-bold bg-black hover:bg-[#FF3B00] text-white border-[1.5px] border-black px-3.5 py-1.5 transition-colors flex items-center gap-2 uppercase cursor-pointer"
            >
              <span className="w-2 h-2 bg-[#FF3B00] animate-ping" />
              <span>CANCEL BATCH</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartBatchExport}
              disabled={queue.length === 0 || pendingCount === 0}
              className="font-mono-tech text-[11px] font-bold bg-[#FF3B00] hover:bg-[#e03400] disabled:opacity-40 disabled:pointer-events-none text-white border-[1.5px] border-black px-3.5 py-1.5 transition-colors flex items-center gap-2 uppercase cursor-pointer shadow-[2px_2px_0_#000]"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>EXPORT BATCH ({pendingCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar when Active */}
      {isBatchExporting && (
        <div className="mt-3 p-3 bg-[#E9E8E3] border-[1.5px] border-black space-y-1.5">
          <div className="flex justify-between font-mono-tech text-[11px]">
            <span className="text-[#FF3B00] font-bold flex items-center gap-1.5 uppercase">
              <span className="w-2 h-2 bg-[#FF3B00] animate-pulse" />
              Sequential Batch Encoding...
            </span>
            <span className="text-black font-bold tabular-nums">{overallProgress.toFixed(0)}%</span>
          </div>
          <div className="h-2.5 bg-white border border-black overflow-hidden">
            <div
              className="h-full bg-[#FF3B00] transition-all duration-150"
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Queue Task Items List */}
      <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px]">
        {queue.map((item, index) => {
          const isCurrent = currentExportingId === item.id;
          const duration = Math.max(0, item.endTime - item.startTime);
          const estSize = estimateClipFileSize(duration, item.bitrateBps);
          const isMp4 = item.filename?.toLowerCase().endsWith('.mp4');

          return (
            <div
              key={item.id}
              className={`p-3 border-[1.5px] transition-all ${
                isCurrent
                  ? 'bg-[#F2F1ED] border-[#FF3B00] shadow-[3px_3px_0_#FF3B00]'
                  : item.status === 'completed'
                  ? 'bg-[#E9E8E3] border-black'
                  : 'bg-[#F2F1ED] border-black hover:bg-[#E9E8E3]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                    <span className="font-mono-tech text-[9px] bg-black text-white font-bold px-1.5 py-0.5 tabular-nums">
                      #{index + 1}
                    </span>
                    <span className="font-mono-tech text-[9px] bg-white border border-black text-black font-bold px-1.5 py-0.5">
                      {item.aspectRatio}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#62615C] uppercase">
                      {item.fps} FPS · {item.template}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[#FF3B00] font-bold tabular-nums">
                      ~{estSize} MB
                    </span>

                    {/* Status Badges */}
                    {item.status === 'pending' && (
                      <span className="font-mono-tech text-[8px] bg-[#E9E8E3] border border-black text-black font-bold px-1 py-0.5">
                        QUEUED
                      </span>
                    )}
                    {item.status === 'rendering' && (
                      <span className="font-mono-tech text-[8px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5 animate-pulse tabular-nums">
                        ENCODING {item.progressPercent.toFixed(0)}%
                      </span>
                    )}
                    {item.status === 'completed' && (
                      <span className="font-mono-tech text-[8px] bg-black text-white font-bold px-1.5 py-0.5 tabular-nums">
                        DONE {isMp4 ? 'MP4' : 'VIDEO'} ({item.blobSizeMb || estSize} MB)
                      </span>
                    )}
                    {item.status === 'failed' && (
                      <span className="font-mono-tech text-[8px] bg-[#FF3B00] text-white font-bold px-1.5 py-0.5">
                        FAILED
                      </span>
                    )}
                  </div>

                  <h4 className="font-mono-tech font-bold text-xs text-black truncate">
                    {item.name}
                  </h4>

                  <div className="font-mono-tech text-[10px] text-[#62615C] mt-0.5 tabular-nums">
                    Range: <span className="text-black font-bold">{formatLongTime(item.startTime)}</span> →{' '}
                    <span className="text-black font-bold">{formatLongTime(item.endTime)}</span> ({duration.toFixed(1)}s)
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.status === 'completed' && item.blobUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPreviewItem(item)}
                        className="font-mono-tech text-[10px] font-bold bg-[#F7F6F2] hover:bg-black hover:text-white text-black border border-black px-2 py-1 cursor-pointer"
                        title="Preview exported video"
                      >
                        PREVIEW
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadCompletedItem(item)}
                        className="font-mono-tech text-[10px] font-bold bg-[#FF3B00] hover:bg-[#e03400] text-white border border-black px-2.5 py-1 cursor-pointer"
                        title="Download file"
                      >
                        SAVE ⤓
                      </button>
                    </>
                  )}

                  {!isBatchExporting && (
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="text-[#62615C] hover:text-[#FF3B00] px-1.5 py-0.5 font-mono-tech text-xs font-bold cursor-pointer"
                      title="Remove task from queue"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Individual task progress bar when rendering */}
              {item.status === 'rendering' && (
                <div className="mt-2 h-1.5 bg-white border border-black overflow-hidden">
                  <div
                    className="h-full bg-[#FF3B00] transition-all duration-150"
                    style={{ width: `${item.progressPercent}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}

        {queue.length === 0 && (
          <div className="py-10 px-4 text-center border-[1.5px] border-dashed border-black bg-[#F2F1ED]">
            <p className="font-mono-tech text-xs font-bold text-black uppercase">
              NO CLIPS IN BATCH QUEUE
            </p>
            <p className="font-mono-tech text-[10px] text-[#62615C] mt-1">
              Click + QUEUE on any marked clip to build a faster-than-realtime MP4 pipeline.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
