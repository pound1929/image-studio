import React, { useState } from 'react';
import {
  X,
  Bookmark,
  Plus,
  Upload,
  Download,
  Copy,
  Trash2,
  Check,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { validateAndMigrateProfileJSON } from '../modules/profile-manager';
import { triggerDownloadBlob } from '../modules/export-engine';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const {
    profiles,
    activeProfileId,
    createNamedProfile,
    loadProfile,
    updateProfile,
    duplicateProfile,
    deleteProfile,
    importProfileObject,
  } = useStudioStore();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameVal, setEditNameVal] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createNamedProfile(newName, newDesc);
    setNewName('');
    setNewDesc('');
  };

  const handleExportJSON = (profile: (typeof profiles)[0]) => {
    const json = JSON.stringify(profile, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    triggerDownloadBlob(
      blob,
      `${profile.name.toLowerCase().replace(/\s+/g, '_')}_profile_v${profile.schemaVersion}.json`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateAndMigrateProfileJSON(parsed);
      await importProfileObject(validated);
      setImportSuccess(`Successfully imported profile "${validated.name}" (Schema v${validated.schemaVersion})`);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Invalid or malformed JSON profile file.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-[fade-in_180ms_ease-out]">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-[modal-pop_200ms_ease-out]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-purple-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Profile & Persistent Session Manager
              </h2>
              <p className="text-[11px] text-slate-400">
                Profiles are persisted locally in IndexedDB (Schema v1). Local browser profiles do not auto-sync across devices.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 -m-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Save Current Settings as New Profile */}
          <form
            onSubmit={handleCreate}
            className="p-3.5 rounded-lg bg-slate-800/60 border border-slate-700/80 space-y-3"
          >
            <div className="font-semibold text-slate-200 flex items-center justify-between">
              <span>Save Current Workspace Settings as Profile</span>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-blue-300 text-[11px]">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Profile JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
            </div>

            {importError && (
              <div className="p-2 rounded bg-red-500/20 border border-red-500/40 text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {importSuccess && (
              <div className="p-2 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{importSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Profile Name (e.g., Product Photo Workflow)"
                className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Optional description..."
                className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save New Profile</span>
            </button>
          </form>

          {/* Saved Profiles List */}
          <div className="space-y-2.5">
            <div className="font-semibold uppercase tracking-wider text-slate-400">
              Saved Profiles ({profiles.length})
            </div>

            <div className="space-y-2">
              {profiles.map((prof) => {
                const isActive = prof.id === activeProfileId;
                const isEditing = editingId === prof.id;

                return (
                  <div
                    key={prof.id}
                    className={`p-3 rounded-lg border transition flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      isActive
                        ? 'bg-purple-600/15 border-purple-500/60'
                        : 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editNameVal}
                              onChange={(e) => setEditNameVal(e.target.value)}
                              className="px-2 py-0.5 rounded bg-slate-900 border border-slate-600 text-white"
                            />
                            <button
                              onClick={() => {
                                if (editNameVal.trim()) {
                                  updateProfile(prof.id, { name: editNameVal.trim() });
                                }
                                setEditingId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <span className="font-semibold text-sm text-white truncate">
                            {prof.name}
                          </span>
                        )}

                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-blue-300 border border-slate-700 uppercase">
                          {prof.associatedMode}
                        </span>
                        {isActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/30 text-purple-200">
                            Active
                          </span>
                        )}
                      </div>

                      {prof.description && (
                        <p className="text-slate-400 text-[11px]">{prof.description}</p>
                      )}

                      <div className="text-[10px] text-slate-500 flex flex-wrap gap-3">
                        <span>Preset: {prof.activePresetId}</span>
                        <span>Crop Ratio: {prof.batchCropConfig.ratio}</span>
                        <span>
                          Merge Pad: L{prof.mergeCropConfig.padding.left}/R
                          {prof.mergeCropConfig.padding.right}
                        </span>
                        <span>Export: {prof.exportConfig.format.toUpperCase()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          loadProfile(prof);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium"
                      >
                        Load
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(prof.id);
                          setEditNameVal(prof.name);
                        }}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="Rename Profile"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => duplicateProfile(prof.id)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="Duplicate Profile"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleExportJSON(prof)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-400"
                        title="Export Versioned JSON"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteProfile(prof.id)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-red-500/20 text-red-400"
                        title="Delete Profile"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
