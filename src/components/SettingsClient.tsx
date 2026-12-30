'use client';

import React, { useState } from 'react';
import { Banknote, Globe, Languages, LayoutGrid, Moon, Palette, RefreshCw, Sparkles, Sun, Volume2, VolumeX } from 'lucide-react';
import { useThemeArt } from '@/components/ThemeArtProvider';
import { CURRENCY_META, type CurrencyCode } from '@/lib/currency';
import { GLOBAL_REGIONS, SUPPORTED_LANGUAGES } from '@/lib/i18n';
import type { GlobalRegion, SupportedLanguage } from '@/types/football';

const PANEL_OPTIONS = [
  { id: 'my_club', label: 'My Club Shortcut' },
  { id: 'featured_auctions', label: 'Featured Auctions' },
  { id: 'discover_players', label: 'Discover Players' },
  { id: 'global_events', label: 'Global Events' },
  { id: 'community', label: 'Community & Rankings' },
  { id: 'ai_scout', label: 'AI Scout' },
  { id: 'recent_activity', label: 'Recent Activity' },
];

export function SettingsClient() {
  const {
    theme,
    setTheme,
    artStyle,
    setArtStyle,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    currency,
    setCurrency,
    language,
    setLanguage,
    region,
    setRegion,
    timeZone,
    setTimeZone,
    dashboardPanels,
    setDashboardPanels,
    fxSnapshot,
    formatExact,
  } = useThemeArt();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  async function syncPreferences(next: {
    theme?: 'dark' | 'light';
    art_style?: 'anime' | 'realistic';
    sound_enabled?: boolean;
    sound_volume?: number;
    currency?: CurrencyCode;
    language?: SupportedLanguage;
    region?: GlobalRegion;
    timezone?: string;
    dashboard_panels?: string[];
  }) {
    setSavedNotice(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: next }),
      });
      if (res.ok) {
        setSavedNotice('Preferences synced to your manager profile.');
      } else {
        setSavedNotice('Saved locally on this browser (sign in to sync across devices).');
      }
    } catch {
      setSavedNotice('Saved locally on this browser.');
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Palette className="h-4 w-4 text-amber-600 dark:text-amber-300" />
          Display Currency, Theme, Artwork &amp; Audio Preferences
        </h2>
        {savedNotice && <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">{savedNotice}</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Currency Conversion Memory */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300">
              <Banknote className="h-3.5 w-3.5 text-emerald-500" />
              Display Currency
            </p>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
              €5M = {formatExact(5)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['EUR', 'USD', 'INR'] as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCurrency(code);
                  syncPreferences({ currency: code });
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  currency === code
                    ? 'bg-emerald-500 text-black'
                    : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
                }`}
              >
                {CURRENCY_META[code].label}
              </button>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
            <RefreshCw className="h-3 w-3 shrink-0" />
            <span>
              1 EUR = ${fxSnapshot.rates.USD.toFixed(3)} · ₹{fxSnapshot.rates.INR.toFixed(2)} (
              {fxSnapshot.isFallback ? 'Offline baseline' : `ECB ${fxSnapshot.updatedAt.slice(0, 10)}`})
            </span>
          </p>
        </div>

        {/* Theme Switch */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <p className="mb-2 text-xs font-bold text-slate-700 dark:text-zinc-300">Theme Mode</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTheme('dark');
                syncPreferences({ theme: 'dark' });
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                theme === 'dark'
                  ? 'bg-amber-400 text-black'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
            <button
              type="button"
              onClick={() => {
                setTheme('light');
                syncPreferences({ theme: 'light' });
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                theme === 'light'
                  ? 'bg-sky-500 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
          </div>
        </div>

        {/* Art Style Switch */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <p className="mb-2 text-xs font-bold text-slate-700 dark:text-zinc-300">Player Card Art Style</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setArtStyle('anime');
                syncPreferences({ art_style: 'anime' });
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-bold transition ${
                artStyle === 'anime'
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-black'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Anime
            </button>
            <button
              type="button"
              onClick={() => {
                setArtStyle('realistic');
                syncPreferences({ art_style: 'realistic' });
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-bold transition ${
                artStyle === 'realistic'
                  ? 'bg-sky-500 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
              }`}
            >
              Realistic
            </button>
          </div>
        </div>

        {/* Sound Settings */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold text-slate-700 dark:text-zinc-300">Auction Sound FX</p>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                syncPreferences({ sound_enabled: next });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                soundEnabled ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              {soundEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={soundVolume}
            onChange={(e) => {
              const vol = Number(e.target.value);
              setSoundVolume(vol);
              syncPreferences({ sound_volume: vol });
            }}
            className="w-full accent-amber-500"
            aria-label="Auction sound volume"
          />
          <p className="mt-1 text-[10px] text-slate-500 dark:text-zinc-400">Volume: {Math.round(soundVolume * 100)}%</p>
        </div>
      </div>

      {/* Global Language, Region, Timezone & Dashboard Personalization */}
      <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300">
            <Languages className="h-3.5 w-3.5 text-sky-500" />
            Platform Language (i18n)
          </p>
          <select
            value={language}
            onChange={(e) => {
              const lang = e.target.value as SupportedLanguage;
              setLanguage(lang);
              syncPreferences({ language: lang });
            }}
            aria-label="Platform Language"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel} — {l.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[10px] text-slate-500 dark:text-zinc-400">
            Supports English (default), Bengali, Hindi, Spanish, French, Portuguese.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300">
            <Globe className="h-3.5 w-3.5 text-emerald-500" />
            Region &amp; Time Zone
          </p>
          <div className="space-y-2">
            <select
              value={region}
              onChange={(e) => {
                const reg = e.target.value as GlobalRegion;
                setRegion(reg);
                syncPreferences({ region: reg });
              }}
              aria-label="Preferred Region"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
            >
              {GLOBAL_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={timeZone}
              onChange={(e) => {
                setTimeZone(e.target.value);
                syncPreferences({ timezone: e.target.value });
              }}
              aria-label="Preferred Time Zone"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-black/40">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300">
            <LayoutGrid className="h-3.5 w-3.5 text-amber-500" />
            Home Dashboard Panels
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PANEL_OPTIONS.map((p) => {
              const active = dashboardPanels.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? dashboardPanels.filter((x) => x !== p.id)
                      : [...dashboardPanels, p.id];
                    if (next.length === 0) return;
                    setDashboardPanels(next);
                    syncPreferences({ dashboard_panels: next });
                  }}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                    active
                      ? 'bg-amber-400 text-black'
                      : 'border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
