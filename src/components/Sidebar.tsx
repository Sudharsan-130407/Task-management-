import React, { useState } from 'react';
import {
  Activity,
  FolderKanban,
  LayoutList,
  LogOut,
  Plus,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { getInitials } from '../lib/format.ts';
import type { Project, PublicUser, Task } from '../types.ts';

export type WorkspaceNav =
  | { type: 'all' }
  | { type: 'mine' }
  | { type: 'assigned' }
  | { type: 'project'; projectId: string }
  | { type: 'activity' }
  | { type: 'team' };

interface SidebarProps {
  currentUser: PublicUser;
  projects: Project[];
  tasks: Task[];
  activeNav: WorkspaceNav;
  onSelectNav: (nav: WorkspaceNav) => void;
  onCreateProject: (data: { name: string; key: string; description: string }) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  currentUser,
  projects,
  tasks,
  activeNav,
  onSelectNav,
  onCreateProject,
  onDeleteProject,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [projectError, setProjectError] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);

  const allCount = tasks.length;
  const mineCount = tasks.filter((t) => t.createdBy === currentUser.id).length;
  const assignedCount = tasks.filter((t) => t.assigneeId === currentUser.id).length;

  function selectAndClose(nav: WorkspaceNav) {
    onSelectNav(nav);
    onCloseMobile();
  }

  async function handleProjectSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProjectError(null);
    setSavingProject(true);
    try {
      await onCreateProject({
        name: projectName.trim(),
        key: projectKey.trim().toUpperCase(),
        description: projectDesc.trim(),
      });
      setProjectName('');
      setProjectKey('');
      setProjectDesc('');
      setCreatingProject(false);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Unable to create project');
    } finally {
      setSavingProject(false);
    }
  }

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 w-64 shrink-0">
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-200">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Cadence
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Primary workspace views" className="space-y-1">
          <button
            type="button"
            onClick={() => selectAndClose({ type: 'all' })}
            className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeNav.type === 'all'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <LayoutList className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">All Tasks</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">{allCount}</span>
          </button>

          <button
            type="button"
            onClick={() => selectAndClose({ type: 'mine' })}
            className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeNav.type === 'mine'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <FolderKanban className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Created by Me</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">{mineCount}</span>
          </button>

          <button
            type="button"
            onClick={() => selectAndClose({ type: 'assigned' })}
            className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeNav.type === 'assigned'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Assigned to Me</span>
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">{assignedCount}</span>
          </button>

          <button
            type="button"
            onClick={() => selectAndClose({ type: 'activity' })}
            className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeNav.type === 'activity'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Activity Feed</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectAndClose({ type: 'team' })}
            className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeNav.type === 'team'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Team & Roles</span>
            </span>
          </button>
        </nav>

        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between px-3 mb-2">
            <h2 className="text-xs font-semibold text-slate-500">Projects</h2>
            <button
              type="button"
              onClick={() => {
                setCreatingProject((prev) => !prev);
                setProjectError(null);
              }}
              aria-label="New project"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {creatingProject && (
            <form
              onSubmit={handleProjectSubmit}
              className="mx-1 mb-3 p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5"
            >
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Project name"
                className="w-full min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                required
                minLength={2}
                maxLength={6}
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="Key (e.g. API)"
                className="w-full min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <input
                type="text"
                maxLength={240}
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="w-full min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {projectError && <p className="text-xs text-red-600">{projectError}</p>}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingProject}
                  className="flex-1 min-h-[34px] rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingProject ? 'Saving...' : 'Create'}
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingProject(false)}
                  className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1">
            {projects.map((proj) => {
              const count = tasks.filter((t) => t.projectId === proj.id).length;
              const isSelected = activeNav.type === 'project' && activeNav.projectId === proj.id;
              const canDelete =
                count === 0 && (currentUser.role === 'admin' || proj.createdBy === currentUser.id);
              return (
                <div
                  key={proj.id}
                  className={`group flex items-center justify-between rounded-lg transition-colors ${
                    isSelected ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectAndClose({ type: 'project', projectId: proj.id })}
                    className="flex-1 min-w-0 min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-left text-sm font-medium"
                  >
                    <span className="font-mono text-xs font-semibold text-slate-500 shrink-0">
                      {proj.key}
                    </span>
                    <span className="truncate">{proj.name}</span>
                  </button>
                  <div className="flex items-center gap-1 pr-2.5 shrink-0">
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(proj.id)}
                        title="Delete empty project"
                        aria-label={`Delete ${proj.name}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="font-mono text-xs tabular-nums text-slate-500">{count}</span>
                  </div>
                </div>
              );
            })}
            {projects.length === 0 && (
              <p className="px-3 py-2 text-xs text-slate-500">No projects yet. Create one to organize tasks.</p>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-display text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(currentUser.name)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">{currentUser.name}</p>
              <p className="text-xs text-slate-500 truncate">
                {currentUser.role === 'admin' ? 'Workspace Admin' : 'Team Member'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0 shrink-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
