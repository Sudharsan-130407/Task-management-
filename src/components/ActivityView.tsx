import React from 'react';
import { formatTimestamp, getInitials } from '../lib/format.ts';
import type { ActivityEntry } from '../types.ts';

interface ActivityViewProps {
  entries: ActivityEntry[];
}

export function ActivityView({ entries }: ActivityViewProps) {
  if (entries.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
        <h3 className="font-display text-base font-semibold text-slate-900">No activity recorded yet</h3>
        <p className="mt-1 text-sm text-slate-600">
          Task creations, status updates, and project changes will appear here in real time.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
      {entries.map((entry) => (
        <div key={entry.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 font-display text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
              {getInitials(entry.actorName)}
            </div>
            <div className="min-w-0">
              <p className="text-sm text-slate-900">
                <span className="font-medium">{entry.actorName}</span>{' '}
                <span className="text-slate-600">{entry.summary}</span>
              </p>
            </div>
          </div>
          <time className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {formatTimestamp(entry.createdAt)}
          </time>
        </div>
      ))}
    </div>
  );
}
