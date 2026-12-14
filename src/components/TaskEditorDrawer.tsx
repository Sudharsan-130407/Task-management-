import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { formatTimestamp, PRIORITY_OPTIONS, STATUS_OPTIONS } from '../lib/format.ts';
import type { Project, PublicUser, Task, TaskPriority, TaskStatus } from '../types.ts';

interface TaskEditorDrawerProps {
  open: boolean;
  mode: 'create' | 'edit';
  task: Task | null;
  defaultProjectId: string;
  projects: Project[];
  users: PublicUser[];
  currentUser: PublicUser;
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    projectId: string;
    assigneeId: string | null;
    dueDate: string | null;
  }) => Promise<void>;
  onUpdate: (
    taskId: string,
    payload: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      projectId: string;
      assigneeId: string | null;
      dueDate: string | null;
    }>,
  ) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

export function TaskEditorDrawer({
  open,
  mode,
  task,
  defaultProjectId,
  projects,
  users,
  currentUser,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: TaskEditorDrawerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [projectId, setProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (mode === 'edit' && task) {
      setTitle(task.title);
      setDescription(task.description);
      setStatus(task.status);
      setPriority(task.priority);
      setProjectId(task.projectId);
      setAssigneeId(task.assigneeId ?? '');
      setDueDate(task.dueDate ?? '');
    } else {
      setTitle('');
      setDescription('');
      setStatus('todo');
      setPriority('medium');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setAssigneeId(currentUser.id);
      setDueDate('');
    }
  }, [open, mode, task, defaultProjectId, projects, currentUser.id]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAdminOrCreator =
    mode === 'create' ||
    (task !== null && (currentUser.role === 'admin' || task.createdBy === currentUser.id));
  const isAssigneeOnly =
    mode === 'edit' &&
    task !== null &&
    !isAdminOrCreator &&
    task.assigneeId === currentUser.id;
  const isReadOnly = mode === 'edit' && !isAdminOrCreator && !isAssigneeOnly;
  const canDelete =
    mode === 'edit' &&
    task !== null &&
    (currentUser.role === 'admin' || task.createdBy === currentUser.id);

  const creatorName =
    task ? users.find((u) => u.id === task.createdBy)?.name ?? 'Workspace Member' : currentUser.name;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isReadOnly) return;
    setError(null);
    setSaving(true);

    try {
      if (mode === 'create') {
        await onCreate({
          title: title.trim(),
          description: description.trim(),
          status,
          priority,
          projectId,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
        });
      } else if (task) {
        if (isAdminOrCreator) {
          await onUpdate(task.id, {
            title: title.trim(),
            description: description.trim(),
            status,
            priority,
            projectId,
            assigneeId: assigneeId || null,
            dueDate: dueDate || null,
          });
        } else if (isAssigneeOnly) {
          await onUpdate(task.id, {
            status,
            description: description.trim(),
          });
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task || !canDelete) return;
    setError(null);
    setSaving(true);
    try {
      await onDelete(task.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete task');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/35" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'create' ? 'Create task' : `Edit ${task?.code ?? 'task'}`}
        className="relative z-10 w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              {mode === 'create' ? 'New Task' : `${task?.code ?? 'Task'} Details`}
            </h2>
            {mode === 'edit' && task && (
              <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                Created by {creatorName} · Updated {formatTimestamp(task.updatedAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {isAssigneeOnly && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              You are assigned to this task. You can update its status and progress notes; ask the task creator or a workspace admin to modify other fields.
            </div>
          )}
          {isReadOnly && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              Read-only view. Only the creator, assignee (status/notes), or a workspace admin can edit this task.
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-sm font-medium text-slate-700 mb-1.5">
              Title
            </label>
            <input
              id="task-title"
              type="text"
              required
              maxLength={140}
              disabled={!isAdminOrCreator}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summarize the deliverable or action"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-project" className="block text-sm font-medium text-slate-700 mb-1.5">
                Project
              </label>
              <select
                id="task-project"
                required
                disabled={!isAdminOrCreator}
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-status" className="block text-sm font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <select
                id="task-status"
                disabled={isReadOnly}
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-priority" className="block text-sm font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="task-priority"
                disabled={!isAdminOrCreator}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due" className="block text-sm font-medium text-slate-700 mb-1.5">
                Due Date
              </label>
              <input
                id="task-due"
                type="date"
                disabled={!isAdminOrCreator}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="task-assignee" className="block text-sm font-medium text-slate-700 mb-1.5">
              Assignee
            </label>
            <select
              id="task-assignee"
              disabled={!isAdminOrCreator}
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role === 'admin' ? 'Admin' : 'Member'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
              Description & Notes
            </label>
            <textarea
              id="task-desc"
              rows={5}
              maxLength={2000}
              disabled={isReadOnly}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, links, or progress notes..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            {canDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete()}
                    className="min-h-[40px] rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Delete Task</span>
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {isReadOnly ? 'Close' : 'Cancel'}
              </button>
              {!isReadOnly && (
                <button
                  type="submit"
                  disabled={saving || projects.length === 0}
                  className="min-h-[40px] rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : mode === 'create' ? 'Create Task' : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
