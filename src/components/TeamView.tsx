import React, { useState } from 'react';
import { formatShortDate, getInitials } from '../lib/format.ts';
import type { PublicUser, UserRole } from '../types.ts';

interface TeamViewProps {
  users: PublicUser[];
  onlineUserIds: string[];
  currentUser: PublicUser;
  onChangeRole: (userId: string, role: UserRole) => Promise<void>;
}

export function TeamView({ users, onlineUserIds, currentUser, onChangeRole }: TeamViewProps) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onlineSet = new Set(onlineUserIds);

  async function handleRoleChange(userId: string, role: UserRole) {
    setError(null);
    setUpdatingId(userId);
    try {
      await onChangeRole(userId, role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-4 pr-3">Member</th>
                <th className="py-2.5 px-3">Presence</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {users.map((member) => {
                const isOnline = onlineSet.has(member.id);
                const isSelf = member.id === currentUser.id;
                return (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-4 pr-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-display text-xs font-semibold flex items-center justify-center shrink-0">
                          {getInitials(member.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">
                            {member.name}
                            {isSelf && <span className="ml-1.5 text-xs text-slate-500">(You)</span>}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{isOnline ? 'Online' : 'Offline'}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {currentUser.role === 'admin' ? (
                        <select
                          aria-label={`Role for ${member.name}`}
                          disabled={updatingId === member.id}
                          value={member.role}
                          onChange={(e) => void handleRoleChange(member.id, e.target.value as UserRole)}
                          className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                        >
                          <option value="admin">Workspace Admin</option>
                          <option value="member">Team Member</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-700">
                          {member.role === 'admin' ? 'Workspace Admin' : 'Team Member'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDate(member.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
