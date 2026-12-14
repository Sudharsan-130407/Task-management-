import type { Task, TaskPriority, TaskStatus } from '../types.ts';

export const STATUS_OPTIONS: { value: TaskStatus; label: string; colorClass: string }[] = [
  { value: 'todo', label: 'To Do', colorClass: 'text-slate-600' },
  { value: 'in_progress', label: 'In Progress', colorClass: 'text-blue-700' },
  { value: 'in_review', label: 'In Review', colorClass: 'text-amber-700' },
  { value: 'done', label: 'Done', colorClass: 'text-emerald-700' },
];

export const PRIORITY_OPTIONS: { value: TaskPriority; label: string; colorClass: string }[] = [
  { value: 'urgent', label: 'Urgent', colorClass: 'text-red-600' },
  { value: 'high', label: 'High', colorClass: 'text-amber-700' },
  { value: 'medium', label: 'Medium', colorClass: 'text-slate-700' },
  { value: 'low', label: 'Low', colorClass: 'text-slate-500' },
];

export function getStatusLabel(status: TaskStatus): string {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;
}

export function getPriorityLabel(priority: TaskPriority): string {
  return PRIORITY_OPTIONS.find((p) => p.value === priority)?.label ?? priority;
}

export function isTaskOverdue(task: Task): boolean {
  if (!task.dueDate || task.status === 'done') return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.dueDate < today;
}

export function formatShortDate(isoOrDate: string | null): string {
  if (!isoOrDate) return 'No due date';
  const datePart = isoOrDate.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return isoOrDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
