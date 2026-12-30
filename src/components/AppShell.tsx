'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BrainCircuit,
  Camera,
  Compass,
  Gavel,
  Globe,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Palette,
  Search,
  Settings,
  Shield,
  Sun,
  Trophy,
  User,
  Users,
  Vault,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { CURRENCY_META, type CurrencyCode } from '@/lib/currency';
import { createClient } from '@/lib/supabase/client';
import type { Club } from '@/types/football';

const NAV_ITEMS = [
  { href: '/', label: 'Home', key: 'nav.home', icon: Home },
  { href: '/network', label: 'Network', key: 'nav.network', icon: Globe },
  { href: '/discover', label: 'Discover', key: 'nav.discover', icon: Compass },
  { href: '/players', label: 'Players', key: 'nav.players', icon: Users },
  { href: '/auction', label: 'Auction', key: 'nav.auction', icon: Gavel },
  { href: '/club', label: 'My Club', key: 'nav.club', icon: Shield },
  { href: '/vault', label: 'Club Vault', key: 'nav.vault', icon: Vault },
  { href: '/squad', label: 'Squad', key: 'nav.squad', icon: LayoutGrid },
  { href: '/ai-manager', label: 'AI Scout', key: 'nav.ai', icon: BrainCircuit },
  { href: '/community', label: 'Community', key: 'nav.community', icon: Trophy },
  { href: '/profile', label: 'Profile', key: 'nav.profile', icon: User },
  { href: '/settings', label: 'Settings', key: 'nav.settings', icon: Settings },
];

interface SearchResultsPayload {
  players: { id: string; common_name: string; position: string; club_name: string; nationality: string; base_auction_value: number }[];
  clubs: (Club & { id: string })[];
  managers: { id: string; username: string; display_name: string }[];
  rooms: { id: string; room_code: string; name: string; status: string; mode: string }[];
  squads: { id: string; name: string; formation: string; user_id: string | null }[];
  events?: { id: string; title: string; region?: string; status: string }[];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, artStyle, toggleArtStyle, soundEnabled, setSoundEnabled, currency, setCurrency, formatPrice, t } =
    useThemeArt();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchRes, setSearchRes] = useState<SearchResultsPayload | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; title: string; body: string; link_url: string | null; is_read: boolean; created_at: string }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = React.useCallback(async () => {
    try {
      const r = await fetch('/api/notifications');
      if (r.ok) {
        const d = await r.json();
        setNotifications(d.notifications ?? []);
        setUnreadCount(Number(d.unreadCount ?? 0));
      }
    } catch {}
  }, []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
      if (data.user) void loadNotifications();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      if (session?.user) void loadNotifications();
      else {
        setNotifications([]);
        setUnreadCount(0);
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [loadNotifications]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen || searchQ.trim().length < 2) {
      setSearchRes(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(searchQ.trim())}`);
        if (res.ok) setSearchRes(await res.json());
      } finally {
        setSearchLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQ]);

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
                    5.0
                  </span>
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:block dark:text-zinc-400">
                  Club Vault · Live Auctions · Custom Kits
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop 10-item navigation */}
          <nav className="hidden items-center gap-0.5 xl:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? 'border border-amber-500/40 bg-amber-500/15 text-amber-700 shadow-sm dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-300'
                      : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-white/5 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t(item.key)}</span>
                </Link>
              );
            })}
          </nav>

          {/* Controls: Global Search, Notifications, Currency, Art Mode, Sound, Theme, Auth */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Global Search (Ctrl+K)"
              aria-label="Global Search"
              className="rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 transition hover:bg-slate-900/10 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <Search className="h-4 w-4 text-sky-600 dark:text-sky-300" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  if (userEmail) void loadNotifications();
                }}
                aria-label="Notification Center"
                title="Notification Center"
                className="relative rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 transition hover:bg-slate-900/10 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
              >
                <Bell className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-white/15 dark:bg-[#0c111b]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900 dark:text-white">Notification Center</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/notifications', {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ mark_all: true }),
                          });
                          void loadNotifications();
                        }}
                        className="text-[10px] font-bold text-amber-600 hover:underline dark:text-amber-300"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-500 dark:text-zinc-400">
                      {userEmail ? 'No new notifications.' : 'Sign in to receive live auction & friend alerts.'}
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={n.link_url || '/network'}
                          onClick={() => setNotifOpen(false)}
                          className={`block rounded-xl border p-2 text-[11px] ${
                            n.is_read
                              ? 'border-slate-100 bg-slate-50/50 dark:border-white/5 dark:bg-black/30'
                              : 'border-amber-400/40 bg-amber-400/10'
                          }`}
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="text-slate-600 dark:text-zinc-300">{n.body}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              aria-label="Display Currency"
              title="Select Display Currency (USD / INR / EUR)"
              className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-1.5 text-[11px] font-extrabold text-emerald-800 outline-none dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              {(['EUR', 'USD', 'INR'] as CurrencyCode[]).map((c) => (
                <option key={c} value={c} className="bg-white text-slate-900 dark:bg-zinc-900 dark:text-white">
                  {CURRENCY_META[c].symbol} {c}
                </option>
              ))}
            </select>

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
              <span className="hidden 2xl:inline">{artStyle === 'anime' ? 'Anime' : 'Realistic'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              title={soundEnabled ? 'Auction Sounds ON' : 'Auction Sounds OFF'}
              className="hidden rounded-lg border border-slate-900/10 bg-slate-900/5 p-1.5 text-slate-700 transition hover:bg-slate-900/10 sm:inline-flex dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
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
                  className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-xs font-semibold text-emerald-700 sm:flex dark:text-emerald-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="max-w-[90px] truncate">{userEmail.split('@')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 bg-slate-900/5 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-900/10 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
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

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-16 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-500/35 bg-white shadow-2xl dark:bg-[#0c111b]">
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-white/10">
              <Search className="h-4 w-4 text-amber-500" />
              <input
                autoFocus
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search players, clubs, managers, auction rooms, or squads..."
                className="flex-1 bg-transparent text-sm text-slate-900 outline-none dark:text-white"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500 dark:border-white/10 dark:text-zinc-400"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[65vh] space-y-4 overflow-y-auto p-4 text-xs">
              {searchLoading && <p className="text-center text-slate-500 dark:text-zinc-400">Searching Football Universe...</p>}
              {!searchLoading && searchQ.trim().length < 2 && (
                <p className="text-center text-slate-500 dark:text-zinc-400">Type at least 2 characters (e.g. Messi, Real Madrid, Mohun Bagan, RKHAQA)...</p>
              )}
              {searchRes && (
                <>
                  {searchRes.players.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">Players</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {searchRes.players.map((p) => (
                          <Link
                            key={p.id}
                            href={`/players/${p.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2 hover:border-amber-400 dark:border-white/10 dark:bg-black/40"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900 dark:text-white">{p.common_name}</p>
                              <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                                {p.position} · {p.club_name} · {p.nationality}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono font-bold text-amber-600 dark:text-amber-300">
                              {formatPrice(p.base_auction_value)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchRes.clubs.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-300">Clubs</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {searchRes.clubs.map((c) => (
                          <Link
                            key={c.id}
                            href={`/club?club=${c.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 hover:border-sky-400 dark:border-white/10 dark:bg-black/40"
                          >
                            <ClubCrest club={c} size="xs" />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900 dark:text-white">{c.name}</p>
                              <p className="truncate text-[10px] text-slate-500 dark:text-zinc-400">{c.country}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchRes.rooms.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">Auction Rooms</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {searchRes.rooms.map((r) => (
                          <Link
                            key={r.id}
                            href={`/auction/${r.room_code}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-2 hover:border-emerald-400 dark:border-white/10 dark:bg-black/40"
                          >
                            <span className="truncate font-bold text-slate-900 dark:text-white">{r.name}</span>
                            <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-300">{r.room_code}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchRes.managers.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-300">Managers</p>
                      <div className="flex flex-wrap gap-1.5">
                        {searchRes.managers.map((m) => (
                          <Link
                            key={m.id}
                            href={`/club/share/${m.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="rounded-lg border border-purple-400/30 bg-purple-500/10 px-2.5 py-1.5 font-bold text-purple-800 dark:text-purple-200"
                          >
                            {m.display_name} (@{m.username})
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchRes.squads.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-300">Saved Squads</p>
                      <div className="flex flex-wrap gap-1.5">
                        {searchRes.squads.map((s) => (
                          <Link
                            key={s.id}
                            href={s.user_id ? `/club/share/${s.user_id}` : '/squad'}
                            onClick={() => setSearchOpen(false)}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-bold text-slate-800 dark:border-white/10 dark:bg-black/40 dark:text-zinc-200"
                          >
                            {s.name} ({s.formation})
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {searchRes.events && searchRes.events.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">Global Events</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {searchRes.events.map((ev) => (
                          <Link
                            key={ev.id}
                            href="/network"
                            onClick={() => setSearchOpen(false)}
                            className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-2 font-bold text-slate-900 dark:text-white"
                          >
                            <p className="truncate">{ev.title}</p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400">{ev.region ?? 'Global'} · {ev.status}</p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
