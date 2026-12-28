'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Palette, Search, Shield, Sparkles } from 'lucide-react';
import type { Club, ClubIdentity, League } from '@/types/football';

function KitPreview({
  label,
  primary,
  secondary,
  accent,
  pattern,
}: {
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  pattern: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-black/40 p-4">
      <svg viewBox="0 0 120 120" className="h-24 w-24 drop-shadow-lg">
        <defs>
          <linearGradient id={`grad-${label}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={primary} />
            <stop offset="100%" stopColor={secondary} />
          </linearGradient>
        </defs>
        <path
          d="M35 16 L48 12 Q60 22 72 12 L85 16 L108 38 L94 54 L84 44 L84 106 L36 106 L36 44 L26 54 L12 38 Z"
          fill={pattern === 'gradient' ? `url(#grad-${label})` : primary}
          stroke={accent}
          strokeWidth="2.5"
        />
        {pattern === 'stripes' && (
          <>
            <rect x="46" y="20" width="8" height="84" fill={secondary} opacity="0.9" />
            <rect x="66" y="20" width="8" height="84" fill={secondary} opacity="0.9" />
          </>
        )}
        {pattern === 'sash' && <polygon points="36,24 52,24 84,92 84,104 68,104 36,36" fill={secondary} opacity="0.9" />}
        {pattern === 'halves' && <rect x="60" y="16" width="24" height="89" fill={secondary} opacity="0.9" />}
        <circle cx="72" cy="44" r="5" fill={accent} />
      </svg>
      <span className="mt-2 text-xs font-bold text-zinc-200">{label}</span>
    </div>
  );
}

export default function ClubPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [q, setQ] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);

  const [customName, setCustomName] = useState('Universe FC');
  const [primaryColor, setPrimaryColor] = useState('#111827');
  const [secondaryColor, setSecondaryColor] = useState('#D4AF37');
  const [accentColor, setAccentColor] = useState('#38BDF8');
  const [homePattern, setHomePattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('stripes');
  const [awayPattern, setAwayPattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('sash');
  const [thirdPattern, setThirdPattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('gradient');
  const [stadiumName, setStadiumName] = useState('Universe Arena');
  const [stadiumTheme, setStadiumTheme] = useState('floodlight-arena');
  const [motto, setMotto] = useState('Built for Glory');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => {
        setClubs(d.clubs ?? []);
        setLeagues(d.leagues ?? []);
      });

    fetch('/api/club-identity')
      .then((r) => r.json())
      .then((d) => {
        const id: ClubIdentity | null = d.identity;
        if (id) {
          setCustomName(id.custom_name);
          setPrimaryColor(id.primary_color);
          setSecondaryColor(id.secondary_color);
          setAccentColor(id.accent_color);
          setHomePattern(id.home_kit_pattern);
          setAwayPattern(id.away_kit_pattern);
          setThirdPattern(id.third_kit_pattern);
          setStadiumName(id.stadium_name);
          setStadiumTheme(id.stadium_theme);
          setMotto(id.motto);
        }
      })
      .catch(() => {});
  }, []);

  function applyClub(c: Club) {
    setSelectedClub(c);
    setCustomName(c.name);
    setPrimaryColor(c.primary_color);
    setSecondaryColor(c.secondary_color);
    setAccentColor(c.accent_color);
    setStadiumName(c.stadium ?? `${c.short_name} Stadium`);
  }

  async function saveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/club-identity', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_club_id: selectedClub?.id ?? null,
          custom_name: customName,
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          accent_color: accentColor,
          home_kit_pattern: homePattern,
          away_kit_pattern: awayPattern,
          third_kit_pattern: thirdPattern,
          stadium_name: stadiumName,
          stadium_theme: stadiumTheme,
          motto,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save club identity');
      setStatusMsg('Club identity, kits & stadium branding saved to your manager profile!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign in first to save your club identity.');
    } finally {
      setSaving(false);
    }
  }

  const filteredClubs = clubs.filter((c) => {
    const matchQ =
      !q ||
      c.name.toLowerCase().includes(q.toLowerCase()) ||
      c.country.toLowerCase().includes(q.toLowerCase()) ||
      (c.stadium ?? '').toLowerCase().includes(q.toLowerCase());
    const matchLeague = leagueFilter === 'ALL' || c.league_id === leagueFilter;
    return matchQ && matchLeague;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
            <Shield className="h-3.5 w-3.5" />
            Club Selection &amp; Identity Studio
          </div>
          <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">My Football Club</h1>
          <p className="text-xs text-zinc-400">
            Choose a real-world club from global leagues and customize its kits, colors, stadium theme &amp; branding
          </p>
        </div>
        <Link
          href="/auction"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-xs font-extrabold text-black"
        >
          <Sparkles className="h-4 w-4" />
          Take Club Into Live Auction
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Club Identity Studio */}
        <form
          onSubmit={saveIdentity}
          className="space-y-4 rounded-2xl border border-amber-400/25 bg-[#0d111a]/95 p-5 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-extrabold text-white">Club Identity &amp; Kits Studio</h2>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <KitPreview label="Home Kit" primary={primaryColor} secondary={secondaryColor} accent={accentColor} pattern={homePattern} />
            <KitPreview label="Away Kit" primary={secondaryColor} secondary={primaryColor} accent={accentColor} pattern={awayPattern} />
            <KitPreview label="Third Kit" primary={accentColor} secondary={primaryColor} accent={secondaryColor} pattern={thirdPattern} />
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Club Name</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-amber-400/50"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Primary</label>
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-black/40 p-1" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Secondary</label>
                <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-black/40 p-1" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Accent</label>
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-black/40 p-1" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Home Pattern</label>
                <select value={homePattern} onChange={(e) => setHomePattern(e.target.value as typeof homePattern)} className="w-full rounded-lg border border-white/10 bg-black/60 p-2 text-xs text-white">
                  <option value="stripes">Stripes</option>
                  <option value="sash">Sash</option>
                  <option value="halves">Halves</option>
                  <option value="solid">Solid</option>
                  <option value="gradient">Gradient</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Away Pattern</label>
                <select value={awayPattern} onChange={(e) => setAwayPattern(e.target.value as typeof awayPattern)} className="w-full rounded-lg border border-white/10 bg-black/60 p-2 text-xs text-white">
                  <option value="sash">Sash</option>
                  <option value="stripes">Stripes</option>
                  <option value="halves">Halves</option>
                  <option value="solid">Solid</option>
                  <option value="gradient">Gradient</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Third Pattern</label>
                <select value={thirdPattern} onChange={(e) => setThirdPattern(e.target.value as typeof thirdPattern)} className="w-full rounded-lg border border-white/10 bg-black/60 p-2 text-xs text-white">
                  <option value="gradient">Gradient</option>
                  <option value="stripes">Stripes</option>
                  <option value="sash">Sash</option>
                  <option value="halves">Halves</option>
                  <option value="solid">Solid</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Stadium Name</label>
                <input
                  type="text"
                  value={stadiumName}
                  onChange={(e) => setStadiumName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Stadium Theme</label>
                <select
                  value={stadiumTheme}
                  onChange={(e) => setStadiumTheme(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-white"
                >
                  <option value="floodlight-arena">Floodlight Night Arena</option>
                  <option value="gold-cathedral">Golden Cathedral</option>
                  <option value="neon-bowl">Cyber Neon Bowl</option>
                  <option value="heritage-terrace">Classic Heritage Bowl</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Club Motto</label>
              <input
                type="text"
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          {statusMsg && <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-2.5 text-xs text-amber-200">{statusMsg}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-2.5 text-xs font-extrabold text-black transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? 'Saving Identity...' : 'Save Club Identity & Kits'}
          </button>
        </form>

        {/* Searchable Club Database */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap gap-3 rounded-2xl border border-white/10 bg-[#0d111a]/90 p-3.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search club, country, or stadium..."
                className="w-full rounded-xl border border-white/10 bg-black/50 py-2 pl-9 pr-3 text-xs text-white outline-none"
              />
            </div>
            <select
              value={leagueFilter}
              onChange={(e) => setLeagueFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-zinc-200 outline-none"
            >
              <option value="ALL">All Competitions</option>
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredClubs.map((club) => {
              const isSelected = selectedClub?.id === club.id;
              return (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => applyClub(club)}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-white/10 bg-[#0d111a]/80 hover:border-white/25'
                  }`}
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 text-xs font-black"
                    style={{
                      background: `linear-gradient(135deg, ${club.primary_color}, ${club.secondary_color})`,
                      color: club.primary_color.toUpperCase() === '#FFFFFF' ? '#111827' : '#FFFFFF',
                    }}
                  >
                    {club.short_name}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-extrabold text-white">{club.name}</p>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {club.country} · {club.stadium ?? 'Home Arena'}
                    </p>
                    {club.tactical_identity && (
                      <p className="mt-1 truncate text-[11px] font-medium text-sky-300">{club.tactical_identity}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}