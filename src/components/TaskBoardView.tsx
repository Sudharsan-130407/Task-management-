import React, { useState } from 'react';
import {
  formatShortDate,
  getPriorityLabel,
  isTaskOverdue,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from '../lib/format.ts';
import type { Project, PublicUser, Task, TaskStatus } from '../types.ts';
import { PriorityIcon, StatusIcon } from './TaskIcons.tsx';

interface TaskBoardViewProps {
  tasks: Task[];
  projectsById: Map<string, Project>;
  usersById: Map<string, PublicUser>;
  currentUser: PublicUser;
  onSelectTask: (task: Task) => void;
  onQuickStatusChange: (taskId: string, status: TaskStatus) => Promise<void>;
}

export function TaskBoardView({
  tasks,
  projectsById,
  usersById,
  currentUser,
  onSelectTask,
  onQuickStatusChange,
}: TaskBoardViewProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTargetStatus, setDropTargetStatus] = useState<TaskStatus | null>(null);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {STATUS_OPTIONS.map((column) => {
        const columnTasks = tasks.filter((t) => t.status === column.value);
        const isDropActive = dropTargetStatus === column.value;

        return (
          <section
            key={column.value}
            aria-label={`${column.label} tasks`}
            onDragOver={(e) => {
              e.preventDefault();
              setDropTargetStatus(column.value);
            }}
            onDragLeave={() => {
              setDropTargetStatus((prev) => (prev === column.value ? null : prev));
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDropTargetStatus(null);
              const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
              setDraggedTaskId(null);
              if (taskId) {
                const targetTask = tasks.find((t) => t.id === taskId);
                if (targetTask && targetTask.status !== column.value) {
                  void onQuickStatusChange(taskId, column.value);
                }
              }
            }}
            className={`rounded-xl border transition-colors p-3 ${
              isDropActive
                ? 'border-blue-400 bg-blue-50/50'
                : 'border-slate-200 bg-slate-100/70'
            }`}
          >
            <header className="flex items-center justify-between px-1 pb-3">
              <div className="flex items-center gap-2">
                <StatusIcon status={column.value} className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  {column.label}
                </h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {columnTasks.length}
              </span>
            </header>

            <div className="space-y-2.5">
              {columnTasks.map((task) => {
                const project = projectsById.get(task.projectId);
                const assignee = task.assigneeId ? usersById.get(task.assigneeId) : undefined;
                const canMove =
                  currentUser.role === 'admin' ||
                  task.createdBy === currentUser.id ||
                  task.assigneeId === currentUser.id;
                const overdue = isTaskOverdue(task);
                const priorityColor =
                  PRIORITY_OPTIONS.find((p) => p.value === task.priority)?.colorClass ?? 'text-slate-600';

                return (
                  <article
                    key={task.id}
                    draggable={canMove}
                    onDragStart={(e) => {
                      if (!canMove) return;
                      setDraggedTaskId(task.id);
                      e.dataTransfer.setData('text/plain', task.id);
                    }}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setDropTargetStatus(null);
                    }}
                    className={`bg-white border border-slate-200 rounded-lg p-3.5 transition-colors hover:border-slate-300 ${
                      canMove ? 'cursor-grab active:cursor-grabbing' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{task.code}</span>
                        <span className={`inline-flex items-center gap-1 font-medium ${priorityColor}`}>
                          <PriorityIcon priority={task.priority} />
                          <span>{getPriorityLabel(task.priority)}</span>
                        </span>
                      </div>

                      <h4 className="mt-1.5 text-sm font-medium text-slate-900 leading-snug">
                        {task.title}
                      </h4>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        {project && <span>{project.name}</span>}
                        {project && <span aria-hidden="true">·</span>}
                        <span>{assignee ? assignee.name : 'Unassigned'}</span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`font-mono tabular-nums ${overdue ? 'text-red-600 font-semibold' : ''}`}>
                              {formatShortDate(task.dueDate)}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    {canMove && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">Move to</span>
                        <select
                          aria-label={`Move ${task.code} to status`}
                          value={task.status}
                          onChange={(e) => void onQuickStatusChange(task.id, e.target.value as TaskStatus)}
                          className="min-h-[32px] rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </article>
                );
              })}

              {columnTasks.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500">
                  No tasks in {column.label}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
