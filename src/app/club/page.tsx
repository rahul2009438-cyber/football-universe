'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, MapPin, Palette, Shield, Sparkles, Trophy } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { countryToFlag, DivisionClubPicker } from '@/components/DivisionClubPicker';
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
    <div className="flex flex-col items-center rounded-2xl border border-slate-900/10 bg-slate-100/80 p-3 dark:border-white/10 dark:bg-black/40">
      <svg viewBox="0 0 120 120" className="h-16 w-16 sm:h-20 sm:w-20 drop-shadow-lg">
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
      <span className="mt-1.5 text-[11px] font-bold text-slate-800 dark:text-zinc-200">{label}</span>
    </div>
  );
}

export default function ClubPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);

  const [customName, setCustomName] = useState('Real Madrid');
  const [primaryColor, setPrimaryColor] = useState('#FFFFFF');
  const [secondaryColor, setSecondaryColor] = useState('#D4AF37');
  const [accentColor, setAccentColor] = useState('#1D4ED8');
  const [homePattern, setHomePattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('stripes');
  const [awayPattern, setAwayPattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('sash');
  const [thirdPattern, setThirdPattern] = useState<'stripes' | 'sash' | 'solid' | 'halves' | 'gradient'>('gradient');
  const [stadiumName, setStadiumName] = useState('Santiago Bernabéu');
  const [stadiumTheme, setStadiumTheme] = useState('floodlight-arena');
  const [motto, setMotto] = useState('Built for Glory');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/clubs').then((r) => r.json()),
      fetch('/api/club-identity')
        .then((r) => r.json())
        .catch(() => ({ identity: null })),
    ])
      .then(([clubData, idData]) => {
        const fetchedClubs: Club[] = clubData.clubs ?? [];
        setClubs(fetchedClubs);
        setLeagues(clubData.leagues ?? []);

        const id: ClubIdentity | null = idData?.identity ?? null;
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
          if (id.base_club_id) {
            const matched = fetchedClubs.find((c) => c.id === id.base_club_id) ?? null;
            if (matched) setSelectedClub(matched);
          }
        } else if (fetchedClubs.length > 0) {
          const def = fetchedClubs.find((c) => c.id === 'real-madrid') ?? fetchedClubs[0];
          setSelectedClub(def);
          setCustomName(def.name);
          setPrimaryColor(def.primary_color);
          setSecondaryColor(def.secondary_color);
          setAccentColor(def.accent_color);
          setStadiumName(def.stadium ?? `${def.short_name} Stadium`);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  function applyClub(c: Club) {
    setSelectedClub(c);
    setCustomName(c.name);
    setPrimaryColor(c.primary_color);
    setSecondaryColor(c.secondary_color);
    setAccentColor(c.accent_color);
    setStadiumName(c.stadium ?? `${c.short_name} Stadium`);
    setStatusMsg(null);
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
      setStatusMsg('Club identity, kits & stadium branding saved!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign in first to save your club identity.');
    } finally {
      setSaving(false);
    }
  }

  const officialCount = clubs.filter((c) => c.is_official_crest && c.logo_url).length;
  const activeLeague = selectedClub ? leagues.find((l) => l.id === selectedClub.league_id) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-300">
            <Shield className="h-3.5 w-3.5" />
            World Club Choice · {clubs.length} Clubs · {leagues.length} Divisions · {officialCount} Real Crests
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">
            Club Choice &amp; Identity Studio
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Browse every continent and league division just like eFootball &amp; EA Sports FC, pick your crest, and customize your kits.
          </p>
        </div>
        <Link
          href={selectedClub ? `/auction?club=${selectedClub.id}` : '/auction'}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-xs font-extrabold text-black shadow-md transition hover:brightness-110"
        >
          <Sparkles className="h-4 w-4" />
          Take {selectedClub?.short_name ?? 'Club'} Into Live Auction
        </Link>
      </div>

      {/* Selected Club Spotlight Banner (eFootball / EA FC Active Team Stage) */}
      {selectedClub && (
        <div
          className="relative overflow-hidden rounded-3xl border border-amber-500/30 p-5 shadow-lg sm:p-6"
          style={{
            background: `linear-gradient(125deg, ${selectedClub.primary_color}22 0%, rgba(11,16,27,0.92) 45%, ${selectedClub.secondary_color}22 100%)`,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <ClubCrest club={selectedClub} size="xl" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300">
                    {selectedClub.short_name}
                  </span>
                  {activeLeague && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/40 px-2.5 py-0.5 text-[10px] font-bold text-zinc-200">
                      <Trophy className="h-3 w-3 text-amber-400" />
                      {activeLeague.name} · Div {activeLeague.tier}
                    </span>
                  )}
                  {selectedClub.is_official_crest && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Official Crest
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-xl font-black text-white sm:text-2xl">{selectedClub.name}</h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                  <span>
                    {countryToFlag(selectedClub.country)} {selectedClub.country}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-sky-400" />
                    {selectedClub.stadium ?? `${selectedClub.short_name} Arena`}
                  </span>
                  {selectedClub.founded_year && (
                    <>
                      <span>·</span>
                      <span>Est. {selectedClub.founded_year}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <KitPreview label="Home" primary={primaryColor} secondary={secondaryColor} accent={accentColor} pattern={homePattern} />
              <KitPreview label="Away" primary={secondaryColor} secondary={primaryColor} accent={accentColor} pattern={awayPattern} />
              <KitPreview label="Third" primary={accentColor} secondary={primaryColor} accent={secondaryColor} pattern={thirdPattern} />
            </div>
          </div>
        </div>
      )}

      {/* eFootball / EA FC Hierarchical Club Choice Browser */}
      {loading ? (
        <div className="rounded-3xl border border-slate-900/10 bg-white/90 p-12 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#0d111a]/90 dark:text-zinc-400">
          Loading global football divisions &amp; club crests...
        </div>
      ) : (
        <DivisionClubPicker
          clubs={clubs}
          leagues={leagues}
          selectedClubId={selectedClub?.id ?? null}
          onSelectClub={applyClub}
        />
      )}

      {/* Club Identity & Kits Customizer Form */}
      <form
        onSubmit={saveIdentity}
        className="space-y-4 rounded-3xl border border-slate-900/10 bg-white/95 p-5 shadow-sm sm:p-6 dark:border-white/10 dark:bg-[#0d111a]/95"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-amber-600 dark:text-amber-300" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Customize Club Identity, Kits &amp; Home Ground
            </h2>
          </div>
          {selectedClub && (
            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              Base Club: {selectedClub.name} ({selectedClub.logo_license ?? 'Identity'})
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Club Name</label>
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Stadium Name</label>
            <input
              type="text"
              value={stadiumName}
              onChange={(e) => setStadiumName(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Stadium Theme</label>
            <select
              value={stadiumTheme}
              onChange={(e) => setStadiumTheme(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
            >
              <option value="floodlight-arena">Floodlight Night Arena</option>
              <option value="gold-cathedral">Golden Cathedral</option>
              <option value="neon-bowl">Cyber Neon Bowl</option>
              <option value="heritage-terrace">Classic Heritage Bowl</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Club Motto</label>
            <input
              type="text"
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/50 dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] text-slate-500 dark:text-zinc-400">Primary</label>
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-slate-900/15 bg-transparent p-1 dark:border-white/10" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-500 dark:text-zinc-400">Secondary</label>
            <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-slate-900/15 bg-transparent p-1 dark:border-white/10" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-500 dark:text-zinc-400">Accent</label>
            <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-9 w-full cursor-pointer rounded-lg border border-slate-900/15 bg-transparent p-1 dark:border-white/10" />
          </div>
          {[
            { label: 'Home Pattern', val: homePattern, set: setHomePattern },
            { label: 'Away Pattern', val: awayPattern, set: setAwayPattern },
            { label: 'Third Pattern', val: thirdPattern, set: setThirdPattern },
          ].map((k) => (
            <div key={k.label}>
              <label className="mb-1 block text-[11px] text-slate-500 dark:text-zinc-400">{k.label}</label>
              <select
                value={k.val}
                onChange={(e) => k.set(e.target.value as typeof homePattern)}
                className="w-full rounded-lg border border-slate-900/15 bg-slate-50 p-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              >
                <option value="stripes">Stripes</option>
                <option value="sash">Sash</option>
                <option value="halves">Halves</option>
                <option value="solid">Solid</option>
                <option value="gradient">Gradient</option>
              </select>
            </div>
          ))}
        </div>

        {statusMsg && (
          <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
            {statusMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 py-2.5 text-xs font-extrabold text-black transition hover:brightness-110 disabled:opacity-50 sm:w-auto sm:px-6"
        >
          {saving ? 'Saving Identity...' : 'Save Club Identity & Kits'}
        </button>
      </form>
    </div>
  );
}
