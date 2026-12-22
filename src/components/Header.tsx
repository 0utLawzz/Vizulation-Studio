import React, { useState } from 'react';
import { Keyboard, X } from 'lucide-react';

interface HeaderProps {
  onOpenExport: () => void;
  onCaptureSnapshot: () => void;
  onOpenRepoMeta: () => void;
  onOpenProfiles?: () => void;
  onOpenGallery?: () => void;
  onCycleResolution?: () => void;
  activeProfileName?: string;
  aspectRatio?: string;
  resolution?: string;
  isPlaying?: boolean;
  currentView?: 'studio' | 'clipper';
  onSwitchView?: (view: 'studio' | 'clipper') => void;
  onToggleMobileDrawer?: () => void;
  isMobileDrawerOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenExport,
  onCaptureSnapshot,
  onOpenRepoMeta,
  onOpenProfiles,
  onOpenGallery,
  onCycleResolution,
  activeProfileName,
  aspectRatio = '16:9',
  resolution = '480P',
  isPlaying = false,
  currentView = 'studio',
  onSwitchView,
  onToggleMobileDrawer,
  isMobileDrawerOpen = false
}) => {
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  void onCaptureSnapshot;
  void onOpenProfiles;
  void activeProfileName;
  void aspectRatio;
  void isPlaying;

  return (
    <header className="h-14 sm:h-[58px] border-b-[1.5px] border-black bg-[#F2F1ED] flex items-stretch justify-between z-30 shrink-0 select-none">
      {/* Left Brand Block + Mobile Drawer Toggle */}
      <div className="flex items-stretch shrink-0">
        <button
          type="button"
          onClick={() => onSwitchView?.('studio')}
          className="px-4 sm:px-7 sm:w-[172px] border-r-[1.5px] border-black flex items-center justify-center bg-[#F2F1ED] hover:bg-white transition-colors cursor-pointer"
          title="PulseCraft Studio — Live Stage"
        >
          <span className="font-display-condensed text-[24px] sm:text-[27px] font-bold tracking-[-0.02em] text-black uppercase leading-none">
            PULSECRAFT
          </span>
        </button>

        {/* Mobile Drawer Toggle (< lg in studio mode) */}
        {onToggleMobileDrawer && currentView === 'studio' && (
          <button
            type="button"
            onClick={onToggleMobileDrawer}
            className="lg:hidden px-3 border-r-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors"
            title="Toggle Studio Controls"
          >
            {isMobileDrawerOpen ? '✕ CLOSE' : '☰ FX'}
          </button>
        )}

        {/* Quick Studio return badge when inside 60M+ Clipper */}
        {currentView === 'clipper' && onSwitchView && (
          <button
            type="button"
            onClick={() => onSwitchView('studio')}
            className="px-3 sm:px-4 border-r-[1.5px] border-black bg-[#F7F6F2] hover:bg-black hover:text-white font-mono-tech text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5"
          >
            <span>← STUDIO</span>
          </button>
        )}
      </div>

      {/* Right Technical Telemetry & Primary EXPORT_VIDEO CTA */}
      <div className="flex items-center gap-3 sm:gap-5 px-3 sm:px-5 shrink-0">
        <div className="hidden sm:flex items-center gap-5 font-mono-tech text-[11px] tracking-wider text-black">
          <button
            type="button"
            onClick={onCycleResolution}
            title="Click to switch preview resolution (480P / 720P / 1080P)"
            className="hover:text-[#FF3B00] transition-colors cursor-pointer uppercase tabular-nums"
          >
            RES: <span className="font-semibold">{resolution.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRepoMeta}
            title="Architecture & Documentation"
            className="hover:text-[#FF3B00] transition-colors cursor-pointer"
          >
            BUILD: v2.4.0
          </button>
        </div>

        {onOpenGallery && (
          <button
            type="button"
            onClick={onOpenGallery}
            title="Browse Community Preset Gallery"
            className="bg-[#F7F6F2] hover:bg-black hover:text-white text-black border-[1.5px] border-black px-3 sm:px-4 py-2 font-mono-tech text-[11px] sm:text-xs font-bold tracking-wider uppercase cursor-pointer transition-colors"
          >
            GALLERY
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black px-3.5 sm:px-5 py-2 font-mono-tech text-[11px] sm:text-xs font-bold tracking-wider uppercase cursor-pointer transition-colors active:translate-y-[1px]"
        >
          EXPORT_VIDEO
        </button>
      </div>

      {/* Keyboard Shortcuts Modal */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#F2F1ED] border-2 border-black shadow-[6px_6px_0_#FF3B00] max-w-sm w-full p-5 relative font-mono-tech text-black">
            <div className="flex items-center justify-between pb-3 border-b-[1.5px] border-black mb-4">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#FF3B00]" />
                <h3 className="font-display-condensed text-base font-bold uppercase tracking-wide">
                  KEYBOARD SHORTCUTS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsShortcutsOpen(false)}
                className="p-1 hover:bg-black hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-black/15">
                <span className="text-[#62615C]">Play / Pause</span>
                <kbd className="px-2 py-0.5 bg-black text-white font-bold">SPACE</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-black/15">
                <span className="text-[#62615C]">Seek Back 5s</span>
                <kbd className="px-2 py-0.5 bg-white border border-black font-bold">◄ LEFT</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-black/15">
                <span className="text-[#62615C]">Seek Forward 5s</span>
                <kbd className="px-2 py-0.5 bg-white border border-black font-bold">► RIGHT</kbd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#62615C]">Fast Seek 10s</span>
                <kbd className="px-2 py-0.5 bg-white border border-black font-bold">SHIFT + ◄ / ►</kbd>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsShortcutsOpen(false)}
              className="w-full mt-5 py-2.5 bg-black hover:bg-[#FF3B00] text-white font-bold text-xs uppercase transition-colors"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
