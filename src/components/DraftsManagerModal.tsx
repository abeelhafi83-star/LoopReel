import React, { useEffect, useState } from 'react';
import {
  deleteDraft,
  DraftStatus,
  duplicateDraft,
  getSavedDrafts,
  ProjectDraft,
  saveDraft,
  updateDraftStatus,
} from '../data/draftsStorage';
import { RenderJob } from '../types/renderManifest';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileCheck,
  FolderOpen,
  Layers,
  Plus,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';

interface DraftsManagerModalProps {
  currentJob: RenderJob;
  isOpen: boolean;
  onClose: () => void;
  onLoadDraft: (job: RenderJob) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const STATUS_BADGES: Record<DraftStatus, { label: string; bg: string; text: string; border: string }> = {
  draft: { label: 'Draft', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
  ready: { label: 'Ready for Render', bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  published: { label: 'Published / Webhook', bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
};

export const DraftsManagerModal: React.FC<DraftsManagerModalProps> = ({
  currentJob,
  isOpen,
  onClose,
  onLoadDraft,
  onShowToast,
}) => {
  const [drafts, setDrafts] = useState<ProjectDraft[]>([]);
  const [newDraftName, setNewDraftName] = useState(currentJob.title || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | DraftStatus>('all');

  useEffect(() => {
    if (isOpen) {
      setDrafts(getSavedDrafts());
      setNewDraftName(currentJob.title || '');
    }
  }, [isOpen, currentJob]);

  if (!isOpen) return null;

  const handleSaveCurrentAsDraft = () => {
    const customId = `draft-${Date.now().toString(36)}`;
    const title = newDraftName.trim() || currentJob.title;
    const jobToSave: RenderJob = {
      ...currentJob,
      jobId: customId,
      title,
    };
    saveDraft(jobToSave, title, undefined, 'ready');
    setDrafts(getSavedDrafts());
    onShowToast?.(`Saved project draft "${title}" with status Ready!`, 'success');
  };

  const handleLoad = (draft: ProjectDraft) => {
    onLoadDraft(draft.job);
    onShowToast?.(`Loaded "${draft.name}" into editor!`, 'success');
    onClose();
  };

  const handleDuplicate = (id: string, name: string) => {
    const cloned = duplicateDraft(id);
    if (cloned) {
      setDrafts(getSavedDrafts());
      onShowToast?.(`Duplicated "${name}" into "${cloned.name}"!`, 'success');
    }
  };

  const handleDelete = (id: string, name: string) => {
    deleteDraft(id);
    setDrafts(getSavedDrafts());
    onShowToast?.(`Deleted draft "${name}"`, 'info');
  };

  const handleToggleStatus = (id: string, currentStatus: DraftStatus) => {
    const nextStatus: DraftStatus =
      currentStatus === 'draft' ? 'ready' : currentStatus === 'ready' ? 'published' : 'draft';
    updateDraftStatus(id, nextStatus);
    setDrafts(getSavedDrafts());
    onShowToast?.(`Updated draft status to "${STATUS_BADGES[nextStatus].label}"`, 'info');
  };

  const filteredDrafts = drafts.filter((d) => {
    const matchesSearch =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.job.scenes.some((s) => s.promptNotes?.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus = filterStatus === 'all' || d.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                My Saved Drafts & Projects
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {drafts.length} Projects
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                View, reload, duplicate, or delete all localStorage-saved projects with status badges.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Save Current Bar */}
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-col sm:flex-row gap-2 items-center">
          <input
            type="text"
            value={newDraftName}
            onChange={(e) => setNewDraftName(e.target.value)}
            placeholder="Name your new draft project..."
            className="flex-1 bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl px-3.5 py-2 text-xs text-slate-100 font-semibold outline-none w-full"
          />
          <button
            type="button"
            onClick={handleSaveCurrentAsDraft}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer w-full sm:w-auto justify-center"
          >
            <Save className="w-3.5 h-3.5" />
            Save Current as Draft
          </button>
        </div>

        {/* Search & Status Filters */}
        <div className="px-6 py-2.5 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search drafts by title..."
              className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 outline-none"
            />
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
          </div>

          {/* Status Filter Buttons */}
          <div className="flex items-center gap-1 font-mono text-[10px]">
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-2 py-1 rounded transition-colors ${
                filterStatus === 'all'
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              All ({drafts.length})
            </button>
            <button
              onClick={() => setFilterStatus('draft')}
              className={`px-2 py-1 rounded transition-colors ${
                filterStatus === 'draft'
                  ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              Draft
            </button>
            <button
              onClick={() => setFilterStatus('ready')}
              className={`px-2 py-1 rounded transition-colors ${
                filterStatus === 'ready'
                  ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              Ready
            </button>
            <button
              onClick={() => setFilterStatus('published')}
              className={`px-2 py-1 rounded transition-colors ${
                filterStatus === 'published'
                  ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              Published
            </button>
          </div>
        </div>

        {/* Drafts List */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3">
          {filteredDrafts.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
              <FolderOpen className="w-8 h-8 text-slate-700" />
              <span>No matching project drafts found.</span>
            </div>
          ) : (
            filteredDrafts.map((d) => {
              const isCurrent = d.id === currentJob.jobId;
              const duration = d.job.scenes.reduce((sum, s) => sum + s.durationSec, 0);
              const statusCfg = STATUS_BADGES[d.status || 'draft'];

              return (
                <div
                  key={d.id}
                  className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 transition-all ${
                    isCurrent
                      ? 'border-amber-500/50 bg-amber-950/15 ring-1 ring-amber-500/30'
                      : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                  }`}
                >
                  {/* Left: Thumbnail Strip & Title */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Scene Thumbnails Strip (Up to 3 scenes) */}
                    <div className="flex -space-x-2 shrink-0">
                      {d.job.scenes.slice(0, 3).map((sc, i) => (
                        <img
                          key={sc.id || i}
                          src={sc.mediaUrl}
                          alt=""
                          className="w-11 h-16 rounded-lg object-cover border border-slate-800 shadow"
                        />
                      ))}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <h4 className="text-sm font-bold text-slate-100 truncate">
                          {d.name}
                        </h4>

                        {/* Interactive Status Badge (Click to toggle Draft -> Ready -> Published) */}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(d.id, d.status || 'draft')}
                          title="Click to cycle status: Draft -> Ready -> Published"
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${statusCfg.bg} ${statusCfg.text} ${statusCfg.border}`}
                        >
                          ● {statusCfg.label}
                        </button>

                        {isCurrent && (
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 bg-amber-500/20 text-amber-300 rounded border border-amber-500/30">
                            ACTIVE
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
                        <span>{d.job.scenes.length} Scenes</span>
                        <span>•</span>
                        <span className="text-amber-400">{duration.toFixed(1)}s Total</span>
                        <span>•</span>
                        <span>
                          {new Date(d.updatedAt).toLocaleDateString()} {new Date(d.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions: Reload / Open, Duplicate, Delete */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleLoad(d)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1 cursor-pointer border border-slate-700/80"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                      Reload
                    </button>

                    <button
                      type="button"
                      title="Duplicate Draft"
                      onClick={() => handleDuplicate(d.id, d.name)}
                      className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      title="Delete Draft"
                      onClick={() => handleDelete(d.id, d.name)}
                      className="p-2 text-slate-500 hover:text-rose-400 rounded-xl bg-slate-900 border border-slate-800 hover:bg-rose-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
