import React, { useState, useRef } from 'react';
import { ProfileSnapshot, VisualizerConfig } from '../types/visualizer';
import { profileStorageService } from '../services/profileManager';
import { Bookmark, Plus, Download, Upload, Trash2, Check, RefreshCw, Copy } from 'lucide-react';

interface ProfileManagerProps {
  currentConfig: VisualizerConfig;
  onApplyProfile: (profile: ProfileSnapshot) => void;
  activeProfileId?: string;
  onNotify?: (message: string) => void;
}

export const ProfileManager: React.FC<ProfileManagerProps> = ({
  currentConfig,
  onApplyProfile,
  activeProfileId,
  onNotify
}) => {
  const [profiles, setProfiles] = useState<ProfileSnapshot[]>(() =>
    profileStorageService.loadProfiles()
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;

    const created = profileStorageService.saveProfile(
      newProfileName,
      newProfileDesc,
      currentConfig
    );
    setProfiles(profileStorageService.loadProfiles());
    setIsCreateOpen(false);
    setNewProfileName('');
    setNewProfileDesc('');
    onApplyProfile(created);

    if (onNotify) {
      onNotify(`Saved snapshot "${created.name}"`);
    }
  };

  const handleDelete = (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = profileStorageService.deleteProfile(id);
    setProfiles(updated);
    if (onNotify) onNotify(`Deleted snapshot "${name}"`);
  };

  const handleDuplicate = (profile: ProfileSnapshot, e: React.MouseEvent) => {
    e.stopPropagation();
    const duplicated = profileStorageService.saveProfile(
      `${profile.name} (Copy)`,
      profile.description || 'Duplicated snapshot profile',
      profile.config
    );
    setProfiles(profileStorageService.loadProfiles());
    if (onNotify) onNotify(`Duplicated "${duplicated.name}"`);
  };

  const handleExport = (profile: ProfileSnapshot, e: React.MouseEvent) => {
    e.stopPropagation();
    profileStorageService.exportProfileAsJson(profile);
    if (onNotify) onNotify(`Exported "${profile.name}" JSON`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const imported = profileStorageService.importProfileFromJson(text);
        setProfiles(profileStorageService.loadProfiles());
        onApplyProfile(imported);
        if (onNotify) onNotify(`Imported "${imported.name}"`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to parse JSON file.';
        if (onNotify) onNotify(msg);
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleResetDefaults = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    const defaults = profileStorageService.resetToDefaultProfiles();
    setProfiles(defaults);
    setConfirmReset(false);
    if (onNotify) onNotify('Restored default snapshots');
  };

  return (
    <div className="space-y-4 font-mono-tech text-black">
      <div className="bg-black text-white px-2.5 py-1 inline-block font-display-condensed text-[15px] font-bold tracking-[0.04em] uppercase">
        SNAPSHOTS ({profiles.length})
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsCreateOpen(!isCreateOpen)}
          className="flex-1 flex items-center justify-center gap-1 px-2.5 py-2 bg-[#FF3B00] hover:bg-[#e03400] text-white border-[1.5px] border-black text-[10px] font-bold uppercase cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>SAVE SETUP</span>
        </button>

        <input
          type="file"
          ref={fileInputRef}
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import profile from JSON"
          className="px-2.5 py-2 bg-[#F7F6F2] border-[1.5px] border-black hover:bg-black hover:text-white text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span>JSON</span>
        </button>

        <button
          type="button"
          onClick={handleResetDefaults}
          title={confirmReset ? 'Click again to confirm reset' : 'Restore defaults'}
          className={`px-2 py-2 border-[1.5px] border-black text-[10px] font-bold cursor-pointer ${
            confirmReset ? 'bg-[#FF3B00] text-white' : 'bg-[#F7F6F2] hover:bg-black hover:text-white'
          }`}
        >
          {confirmReset ? 'CONFIRM?' : <RefreshCw className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Create Snapshot Form */}
      {isCreateOpen && (
        <form
          onSubmit={handleSaveNew}
          className="bg-[#F7F6F2] border-[1.5px] border-black p-3 space-y-2.5 shadow-[3px_3px_0_#FF3B00]"
        >
          <div className="flex items-center justify-between border-b border-black/15 pb-1.5">
            <span className="text-[10px] font-bold uppercase text-[#FF3B00]">NEW SNAPSHOT</span>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="text-xs font-bold hover:text-[#FF3B00]"
            >
              ✕
            </button>
          </div>
          <input
            type="text"
            required
            placeholder="Profile Name *"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            className="w-full bg-white border border-black p-2 text-xs focus:outline-none focus:border-[#FF3B00]"
            autoFocus
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={newProfileDesc}
            onChange={(e) => setNewProfileDesc(e.target.value)}
            className="w-full bg-white border border-black p-2 text-xs focus:outline-none focus:border-[#FF3B00]"
          />
          <button
            type="submit"
            className="w-full py-2 bg-black hover:bg-[#FF3B00] text-white text-[11px] font-bold uppercase cursor-pointer"
          >
            SAVE TO LOCAL STORAGE
          </button>
        </form>
      )}

      {/* Profiles List */}
      <div className="space-y-2">
        {profiles.map((profile) => {
          const isActive = activeProfileId === profile.id;
          const pConfig = profile.config;

          return (
            <div
              key={profile.id}
              onClick={() => onApplyProfile(profile)}
              className={`p-3 border-[1.5px] border-black cursor-pointer transition-colors ${
                isActive ? 'bg-[#FF3B00] text-white' : 'bg-[#F7F6F2] hover:bg-white text-black'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-xs font-bold truncate">{profile.name}</span>
                </div>
                {isActive && (
                  <span className="text-[9px] bg-black text-white px-1.5 py-0.5 font-bold flex items-center gap-1 shrink-0">
                    <Check className="w-2.5 h-2.5" /> ACTIVE
                  </span>
                )}
              </div>

              <div
                className={`text-[10px] mb-2 ${isActive ? 'text-white/85' : 'text-[#62615C]'}`}
              >
                {pConfig.template.toUpperCase()} · {pConfig.aspectRatio} ·{' '}
                {pConfig.bars?.barCount || 96} BARS
              </div>

              <div
                className={`flex items-center justify-between pt-1.5 border-t text-[10px] ${
                  isActive ? 'border-white/25' : 'border-black/15'
                }`}
              >
                <span>{new Date(profile.updatedAt).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleExport(profile, e)}
                    title="Export JSON"
                    className="hover:opacity-75"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDuplicate(profile, e)}
                    title="Duplicate"
                    className="hover:opacity-75"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {!profile.isBuiltIn && (
                    <button
                      type="button"
                      onClick={(e) => handleDelete(profile.id, profile.name, e)}
                      title="Delete"
                      className="hover:opacity-75"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
