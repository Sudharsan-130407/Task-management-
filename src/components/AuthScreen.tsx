import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Users } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { PublicUser } from '../types.ts';

interface AuthScreenProps {
  onAuthenticated: (token: string, user: PublicUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .authStatus()
      .then((res) => {
        if (!active) return;
        setHasUsers(res.hasUsers);
        if (!res.hasUsers) {
          setMode('register');
        }
      })
      .catch(() => {
        if (active) setHasUsers(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : await api.login({ email: email.trim(), password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      <div className="lg:w-1/2 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 px-6 py-10 sm:px-12 lg:px-16 lg:py-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-bold tracking-tight text-slate-900">
              Cadence
            </span>
          </div>

          <div className="mt-12 lg:mt-20 max-w-lg">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
              Structured task execution for engineering and product teams.
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              Create, prioritize, and track work across projects with server-enforced authorization and live WebSocket updates across every connected screen.
            </p>

            <div className="mt-10 border-t border-slate-200 pt-8 space-y-5">
              <div className="flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Role-based access control</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Workspace admins manage projects and roles, creators control task details, and assignees advance progress.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Users className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Live WebSocket synchronization</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Task edits, status transitions, and team presence broadcast immediately across open browser sessions.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">List and board workflows</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Switch cleanly between high-density tabular tracking and four-stage Kanban columns on desktop or mobile.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-10 text-xs text-slate-500">
          Passwords are salted and hashed on the server with scrypt; API requests are verified with signed session tokens.
        </p>
      </div>

      <div className="lg:w-1/2 flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 min-h-[40px] px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 min-h-[40px] px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {hasUsers === false && mode === 'register' && (
            <div className="mb-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <p className="font-semibold">Initial workspace setup</p>
              <p className="mt-0.5 text-xs text-blue-800">
                The first account created becomes the Workspace Admin and initializes starter projects.
              </p>
            </div>
          )}

          <h2 className="font-display text-xl font-bold text-slate-900">
            {mode === 'login' ? 'Sign in to your workspace' : 'Create your workspace account'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {mode === 'login'
              ? 'Enter your credentials to access live tasks and team projects.'
              : 'Use at least 8 characters for your password.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jordan Lee"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@company.com"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 transition-colors"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? 'Sign In'
                    : hasUsers === false
                      ? 'Claim Admin & Start'
                      : 'Create Account'}
              </span>
              {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
