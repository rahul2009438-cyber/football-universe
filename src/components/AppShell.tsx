'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BrainCircuit,
  Camera,
  Compass,
  Gavel,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Palette,
  Settings,
  Shield,
  Sun,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useThemeArt } from '@/components/ThemeArtProvider';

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
  const { theme, toggleTheme, artStyle, toggleArtStyle, soundEnabled, setSoundEnabled } = useThemeArt();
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
    <div className="min-h-screen overflow-x-clip fu-stadium-bg transition-colors duration-200">
      {/* Global SVG Filters for Anime Illustration Card Engine */}
      <svg width="0" height="0" className="pointer-events-none fixed opacity-0" aria-hidden="true">
        <defs>
          <filter id="fu-anime-cel" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="0.45" result="soft" />
            <feColorMatrix in="soft" type="saturate" values="1.48" result="sat" />
            <feComponentTransfer in="sat" result="cel">
              <feFuncR type="discrete" tableValues="0.08 0.22 0.36 0.52 0.68 0.84 0.97" />
              <feFuncG type="discrete" tableValues="0.08 0.22 0.36 0.52 0.68 0.84 0.97" />
              <feFuncB type="discrete" tableValues="0.10 0.25 0.40 0.56 0.72 0.86 0.98" />
            </feComponentTransfer>
            <feBlend in="cel" in2="sat" mode="soft-light" />
          </filter>
        </defs>
      </svg>

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-900/10 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#07090d]/90">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="shrink-0 rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 lg:hidden sm:p-2 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/50 bg-gradient-to-br from-amber-400/25 via-amber-500/10 to-sky-500/20 shadow-[0_0_20px_-4px_rgba(212,175,55,0.55)] sm:h-9 sm:w-9">
                <Compass className="h-4 w-4 text-amber-600 sm:h-5 sm:w-5 dark:text-amber-300" />
              </div>
              <div className="min-w-0">
                <span className="block truncate text-xs font-black tracking-wide text-slate-900 sm:text-base sm:tracking-wider dark:text-white">
                  FOOTBALL <span className="text-amber-600 dark:text-amber-400">UNIVERSE</span>
                  <span className="ml-1 hidden rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black text-amber-700 sm:inline-block dark:text-amber-300">
                    2.0
                  </span>
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 sm:block dark:text-zinc-400">
                  Club Auction · Anime Cards · AI Tactics
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop 9-item navigation */}
          <nav className="hidden items-center gap-0.5 xl:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border border-amber-500/40 bg-amber-500/15 text-amber-700 shadow-sm dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-300'
                      : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-white/5 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Controls: Art Mode, Sound, Theme, Auth */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={toggleArtStyle}
              title={artStyle === 'anime' ? 'Art Style: Anime Illustration (click for Realistic)' : 'Art Style: Realistic Portrait (click for Anime)'}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 bg-slate-900/5 px-1.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-900/10 sm:px-2 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              {artStyle === 'anime' ? (
                <Palette className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
              )}
              <span className="hidden md:inline">{artStyle === 'anime' ? 'Anime' : 'Realistic'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Auction Sounds ON' : 'Auction Sounds OFF'}
              className="rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 transition hover:bg-slate-900/10 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
              aria-label="Toggle Sound"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 transition hover:bg-slate-900/10 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </button>

            {userEmail ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 sm:flex dark:text-emerald-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="max-w-[105px] truncate">{userEmail.split('@')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 bg-slate-900/5 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-900/10 sm:px-2.5 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-500/50 bg-gradient-to-r from-amber-500/20 to-amber-400/10 px-2 py-1.5 text-[11px] font-bold text-amber-800 transition hover:from-amber-500/30 sm:gap-1.5 sm:px-3 sm:text-xs dark:text-amber-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Tablet secondary nav */}
        <div className="hidden border-t border-slate-900/10 bg-slate-100/70 px-4 py-1.5 lg:flex xl:hidden dark:border-white/5 dark:bg-black/30">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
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
          <div className="border-t border-slate-900/10 bg-white px-4 py-3 lg:hidden dark:border-white/10 dark:bg-[#0b0f17]">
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
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-900/10 bg-slate-50 text-slate-700 dark:border-white/5 dark:bg-white/[0.03] dark:text-zinc-300'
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
