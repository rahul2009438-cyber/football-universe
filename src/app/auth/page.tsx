'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    const supabase = createClient();

    try {
      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: username || email.split('@')[0],
              display_name: displayName || username || email.split('@')[0],
            },
          },
        });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          router.push('/club');
          router.refresh();
          return;
        }
        setMessage('Account created! Check your email if confirmation is enabled, or sign in directly.');
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signInErr) throw signInErr;
        router.push('/auction');
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (/rate limit/i.test(msg)) {
        setError('Supabase confirmation email limit reached on free SMTP. Sign in with an existing account or click "Instant Manager Account" below.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleInstantManagerDemo() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create manager session');
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: data.password,
      });
      if (signInErr) throw signInErr;
      router.push('/auction');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create guest manager account');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-amber-500/35 bg-white/95 p-6 shadow-2xl dark:border-amber-400/25 dark:bg-[#0e131d]/95">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-400/20 dark:border-amber-400/40 dark:bg-amber-400/15">
            <ShieldCheck className="h-6 w-6 text-amber-700 dark:text-amber-300" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Manager Credentials</h1>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              Authenticate to host rooms, bid live, and save squads
            </p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-black/40">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'signin'
                ? 'bg-amber-400/30 text-amber-900 dark:bg-amber-400/20 dark:text-amber-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'signup'
                ? 'bg-amber-400/30 text-amber-900 dark:bg-amber-400/20 dark:text-amber-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Manager Handle
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="tactical_gaffer"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white dark:focus:border-amber-400/60"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Rahul Dutta"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white dark:focus:border-amber-400/60"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@footballuniverse.app"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white dark:focus:border-amber-400/60"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white dark:focus:border-amber-400/60"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}
          {message && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-2.5 text-sm font-extrabold text-black transition hover:brightness-110 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {loading ? 'Processing...' : mode === 'signin' ? 'Sign In to Club' : 'Register Club Manager'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
          <button
            type="button"
            disabled={loading}
            onClick={handleInstantManagerDemo}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 py-2.5 text-xs font-bold text-sky-800 transition hover:bg-sky-500/20 disabled:opacity-50 dark:border-sky-400/40 dark:text-sky-200"
          >
            <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-300" />
            Instant Manager Account (1-Click Verified Supabase Session)
          </button>
        </div>
      </div>
    </div>
  );
}
