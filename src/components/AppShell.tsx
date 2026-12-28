'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BrainCircuit,
  Compass,
  Gavel,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Settings,
  Shield,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/club', label: 'My Club', icon: Shield },
  { href: '/players', label: 'Player Collection', icon: Users },
  { href: '/auction', label: 'Live Auction', icon: Gavel },
  { href: '/squad', label: 'Squad Builder', icon: LayoutGrid },
  { href: '/ai-manager', label: 'AI Manager', icon: BrainCircuit },
  { href: '/rankings', label: 'Rankings', icon: Trophy },
  { href: '/profile', label: 'Profile', icon: User },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
  }

  return (
    <div className="min-h-screen fu-stadium-bg text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07090d]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-300 lg:hidden"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/50 bg-gradient-to-br from-amber-400/25 via-amber-500/10 to-sky-500/20 shadow-[0_0_20px_-4px_rgba(212,175,55,0.6)]">
                <Compass className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <span className="block text-sm font-black tracking-wider text-white sm:text-base">
                  FOOTBALL <span className="text-amber-400">UNIVERSE</span>
                </span>
                <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-400 sm:block">
                  Global Club Auction & AI Tactics
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop 9-item navigation */}
          <nav className="hidden items-center gap-1 xl:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border border-amber-400/40 bg-amber-400/15 text-amber-300 shadow-[0_0_16px_-6px_rgba(212,175,55,0.6)]'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Compact tablet nav + Auth action */}
          <div className="flex items-center gap-2">
            {userEmail ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/profile"
                  className="hidden items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 sm:flex"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="max-w-[130px] truncate">{userEmail.split('@')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:from-amber-500/30"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Manager Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Secondary scrollable nav for lg/md screens */}
        <div className="hidden border-t border-white/5 bg-black/30 px-4 py-1.5 lg:flex xl:hidden">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    active ? 'bg-amber-400/15 text-amber-300' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-white/10 bg-[#0b0f17] px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                      active
                        ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                        : 'border-white/5 bg-white/[0.03] text-zinc-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}