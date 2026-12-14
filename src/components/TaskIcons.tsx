import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  CircleDot,
  Clock,
} from 'lucide-react';
import type { TaskPriority, TaskStatus } from '../types.ts';

export function StatusIcon({ status, className = 'w-4 h-4' }: { status: TaskStatus; className?: string }) {
  switch (status) {
    case 'todo':
      return <Circle className={`${className} text-slate-400`} aria-hidden="true" />;
    case 'in_progress':
      return <CircleDot className={`${className} text-blue-600`} aria-hidden="true" />;
    case 'in_review':
      return <Clock className={`${className} text-amber-600`} aria-hidden="true" />;
    case 'done':
      return <CheckCircle2 className={`${className} text-emerald-600`} aria-hidden="true" />;
  }
}

export function PriorityIcon({ priority, className = 'w-3.5 h-3.5' }: { priority: TaskPriority; className?: string }) {
  switch (priority) {
    case 'urgent':
      return <AlertTriangle className={`${className} text-red-600`} aria-hidden="true" />;
    case 'high':
      return <ArrowUp className={`${className} text-amber-600`} aria-hidden="true" />;
    case 'medium':
      return <ArrowRight className={`${className} text-slate-500`} aria-hidden="true" />;
    case 'low':
      return <ArrowDown className={`${className} text-slate-400`} aria-hidden="true" />;
  }
}
