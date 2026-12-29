import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Film,
  FolderOpen,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ProjectStarterKind, StudioProject } from '../engine/project';
import { AspectPreset } from '../engine/renderer';
import { STYLE_PRESETS } from '../engine/stylePresets';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: StudioProject[];
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (opts: { title: string; starter: ProjectStarterKind }) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRenameProject: (projectId: string, title: string) => void;
  onExportProjectJson: (project: StudioProject) => void;
  onImportProjectJson: (file: File) => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  open,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onRenameProject,
  onExportProjectJson,
  onImportProjectJson,
}) => {
  const [query, setQuery] = useState('');
  const [aspectFilter, setAspectFilter] = useState<'all' | AspectPreset>('all');
  const [newTitle, setNewTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const sortedProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...projects]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .filter((p) => {
        if (aspectFilter !== 'all' && p.aspect !== aspectFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.globalStyle.presetName.toLowerCase().includes(q) ||
          p.scenes.some((s) => s.title.toLowerCase().includes(q))
        );
      });
  }, [projects, query, aspectFilter]);

  if (!open) return null;

  const handleQuickCreate = (starter: ProjectStarterKind, fallbackTitle: string) => {
    onCreateProject({
      title: newTitle.trim() || fallbackTitle,
      starter,
    });
    setNewTitle('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#101521] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="projects-modal-title" className="font-display text-lg font-bold text-white">
              Video Projects
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {projects.length} saved {projects.length === 1 ? 'project' : 'projects'} · Create,
              switch, duplicate, or retrieve any project anytime
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportProjectJson(file);
                  onClose();
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[#58C4DD]" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close projects library"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Create New Project Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-800/90 bg-[#0A0F1A] px-6 py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New project name (optional)..."
              className="h-9 flex-1 rounded-lg border border-slate-800 bg-[#070A12] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#58C4DD] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center">
              <button
                type="button"
                onClick={() => handleQuickCreate('blank', 'Untitled Video')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#58C4DD] px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Blank Video</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickCreate('explainer', 'Explainer Video')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-[#58C4DD]/60 hover:text-white whitespace-nowrap"
              >
                <Film className="h-3.5 w-3.5 text-[#58C4DD]" />
                <span>Explainer</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickCreate('shorts', 'Vertical Short 9:16')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/60 hover:text-white whitespace-nowrap"
              >
                <Smartphone className="h-3.5 w-3.5 text-amber-300" />
                <span>Shorts 9:16</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickCreate('dialogue', 'Two-Speaker Story')}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-purple-400/60 hover:text-white whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5 text-purple-300" />
                <span>Dialogue</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-6 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects by title, scene, or style..."
              className="h-8 w-full rounded-lg border border-slate-800 bg-[#070A12] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070A12] p-0.5">
            {(['all', '16:9', '9:16', '1:1'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAspectFilter(f)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  aspectFilter === f ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f === 'all' ? 'All' : f}
              </button>
            ))}
          </div>
        </div>

        {/* Projects List */}
        <div className="flex-1 overflow-y-auto p-6">
          {sortedProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-[#080C15] py-12 text-center">
              <FolderOpen className="h-7 w-7 text-slate-600" />
              <div className="text-sm font-medium text-slate-300">No matching projects</div>
              <p className="text-xs text-slate-500">
                Try clearing your search filter or create a new project above.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {sortedProjects.map((proj) => {
                const isActive = proj.id === activeProjectId;
                const preset = STYLE_PRESETS.find((s) => s.id === proj.globalStyle.presetId);
                const swatches = preset?.swatches ?? [
                  proj.globalStyle.bgPrimary,
                  proj.globalStyle.accentPrimary,
                  proj.globalStyle.accentSecondary,
                ];
                const isConfirmingDelete = confirmDeleteId === proj.id;

                return (
                  <div
                    key={proj.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
                      isActive
                        ? 'border-[#58C4DD]/70 bg-[#141D30]'
                        : 'border-slate-800/90 bg-[#0A0F1A] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {/* Style Color Swatch Strip */}
                      <div className="flex flex-col gap-0.5 shrink-0">
                        {swatches.slice(0, 3).map((hex, i) => (
                          <span
                            key={i}
                            className="h-2.5 w-3 rounded-xs border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={proj.title}
                            onChange={(e) => onRenameProject(proj.id, e.target.value)}
                            aria-label={`Rename ${proj.title}`}
                            className="min-w-0 flex-1 truncate rounded bg-transparent text-sm font-semibold text-white focus:bg-[#070A12] focus:px-1.5 focus:outline-none"
                          />
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#58C4DD] shrink-0">
                              <Sparkles className="h-3 w-3" />
                              Current
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono tabular-nums">{proj.aspect}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {proj.scenes.length} {proj.scenes.length === 1 ? 'scene' : 'scenes'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{proj.globalStyle.presetName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-slate-500">
                            {formatRelativeTime(proj.updatedAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(proj.id);
                            onClose();
                          }}
                          className="inline-flex h-8 items-center rounded-lg bg-[#58C4DD] px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap"
                        >
                          Open
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        title="Duplicate project"
                        aria-label={`Duplicate ${proj.title}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportProjectJson(proj)}
                        title="Download project JSON"
                        aria-label={`Download ${proj.title} JSON`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      {projects.length > 1 &&
                        (isConfirmingDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(proj.id);
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex h-8 items-center rounded-lg border border-rose-500/60 bg-rose-950/60 px-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-900"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            title="Delete project"
                            aria-label={`Delete ${proj.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
