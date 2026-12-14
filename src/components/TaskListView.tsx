import React from 'react';
import { Plus } from 'lucide-react';
import {
  formatShortDate,
  getPriorityLabel,
  getStatusLabel,
  isTaskOverdue,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from '../lib/format.ts';
import type { Project, PublicUser, Task, TaskStatus } from '../types.ts';
import { PriorityIcon, StatusIcon } from './TaskIcons.tsx';

interface TaskListViewProps {
  tasks: Task[];
  projectsById: Map<string, Project>;
  usersById: Map<string, PublicUser>;
  currentUser: PublicUser;
  onSelectTask: (task: Task) => void;
  onQuickStatusChange: (taskId: string, status: TaskStatus) => Promise<void>;
  onCreateTaskClick: () => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function TaskListView({
  tasks,
  projectsById,
  usersById,
  currentUser,
  onSelectTask,
  onQuickStatusChange,
  onCreateTaskClick,
  hasActiveFilters,
  onClearFilters,
}: TaskListViewProps) {
  if (tasks.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
        <h3 className="font-display text-base font-semibold text-slate-900">
          {hasActiveFilters ? 'No tasks match your current filters' : 'No tasks in this view yet'}
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
          {hasActiveFilters
            ? 'Adjust your search query, status, or priority filter to see matching work items.'
            : 'Create a task to assign work, set a due date, and track progress in real time.'}
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onClearFilters}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateTaskClick}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create First Task</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <th className="py-2.5 pl-4 pr-3 w-28">ID</th>
              <th className="py-2.5 px-3">Task</th>
              <th className="py-2.5 px-3 w-36">Status</th>
              <th className="py-2.5 px-3 w-28">Priority</th>
              <th className="py-2.5 px-3 w-40">Assignee</th>
              <th className="py-2.5 pl-3 pr-4 w-28 text-right">Due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {tasks.map((task) => {
              const project = projectsById.get(task.projectId);
              const assignee = task.assigneeId ? usersById.get(task.assigneeId) : undefined;
              const canEditStatus =
                currentUser.role === 'admin' ||
                task.createdBy === currentUser.id ||
                task.assigneeId === currentUser.id;
              const overdue = isTaskOverdue(task);
              const priorityColor =
                PRIORITY_OPTIONS.find((p) => p.value === task.priority)?.colorClass ?? 'text-slate-600';

              return (
                <tr
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                >
                  <td className="py-3 pl-4 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {task.code}
                  </td>
                  <td className="py-3 px-3 min-w-0 max-w-md">
                    <div className="font-medium text-slate-900 truncate">{task.title}</div>
                    {project && (
                      <div className="mt-0.5 text-xs text-slate-500 truncate">{project.name}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {canEditStatus ? (
                      <div className="inline-flex items-center gap-1.5">
                        <StatusIcon status={task.status} className="w-3.5 h-3.5 shrink-0" />
                        <select
                          aria-label={`Change status for ${task.code}`}
                          value={task.status}
                          onChange={(e) => void onQuickStatusChange(task.id, e.target.value as TaskStatus)}
                          className="min-h-[32px] rounded-md border border-transparent hover:border-slate-300 bg-transparent px-1.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none cursor-pointer"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        <StatusIcon status={task.status} className="w-3.5 h-3.5 shrink-0" />
                        <span>{getStatusLabel(task.status)}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${priorityColor}`}>
                      <PriorityIcon priority={task.priority} />
                      <span>{getPriorityLabel(task.priority)}</span>
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 truncate max-w-[160px]">
                    {assignee ? assignee.name : <span className="text-slate-400">Unassigned</span>}
                  </td>
                  <td
                    className={`py-3 pl-3 pr-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                      overdue ? 'text-red-600 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {task.dueDate ? formatShortDate(task.dueDate) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="md:hidden divide-y divide-slate-200">
        {tasks.map((task) => {
          const project = projectsById.get(task.projectId);
          const assignee = task.assigneeId ? usersById.get(task.assigneeId) : undefined;
          const canEditStatus =
            currentUser.role === 'admin' ||
            task.createdBy === currentUser.id ||
            task.assigneeId === currentUser.id;
          const overdue = isTaskOverdue(task);
          const priorityColor =
            PRIORITY_OPTIONS.find((p) => p.value === task.priority)?.colorClass ?? 'text-slate-600';

          return (
            <div key={task.id} className="p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => onSelectTask(task)}
                className="w-full text-left block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">{task.code}</span>
                  <span className={`inline-flex items-center gap-1 font-medium ${priorityColor}`}>
                    <PriorityIcon priority={task.priority} />
                    <span>{getPriorityLabel(task.priority)}</span>
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900">{task.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  {project && <span>{project.name}</span>}
                  {project && <span aria-hidden="true">·</span>}
                  <span>{assignee ? assignee.name : 'Unassigned'}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-mono tabular-nums ${overdue ? 'text-red-600 font-semibold' : ''}`}>
                    {task.dueDate ? `Due ${formatShortDate(task.dueDate)}` : 'No due date'}
                  </span>
                </div>
              </button>

              <div className="flex items-center justify-between pt-1">
                {canEditStatus ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <StatusIcon status={task.status} className="w-4 h-4" />
                    <select
                      aria-label={`Status for ${task.code}`}
                      value={task.status}
                      onChange={(e) => void onQuickStatusChange(task.id, e.target.value as TaskStatus)}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <StatusIcon status={task.status} className="w-4 h-4" />
                    <span>{getStatusLabel(task.status)}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  Open
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
