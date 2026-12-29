'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Globe, MapPin, Shield, Sparkles, Trophy } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { countryToFlag, DivisionClubPicker } from '@/components/DivisionClubPicker';
import { KitCustomizer, KitSvgPreview } from '@/components/KitCustomizer';
import { defaultKitForClub } from '@/lib/kits';
import { createClient } from '@/lib/supabase/client';
import type { Club, ClubIdentity, KitPreset, KitSlotConfig, League } from '@/types/football';

export default function ClubPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [customName, setCustomName] = useState('Real Madrid');
  const [primaryColor, setPrimaryColor] = useState('#FFFFFF');
  const [secondaryColor, setSecondaryColor] = useState('#D4AF37');
  const [accentColor, setAccentColor] = useState('#1D4ED8');
  const [kits, setKits] = useState<{ home: KitSlotConfig; away: KitSlotConfig; third: KitSlotConfig }>({
    home: defaultKitForClub('home', null, { p: '#FFFFFF', s: '#D4AF37', a: '#1D4ED8' }),
    away: defaultKitForClub('away', null, { p: '#FFFFFF', s: '#D4AF37', a: '#1D4ED8' }),
    third: defaultKitForClub('third', null, { p: '#FFFFFF', s: '#D4AF37', a: '#1D4ED8' }),
  });
  const [presets, setPresets] = useState<KitPreset[]>([]);
  const [isPublic, setIsPublic] = useState(true);
  const [stadiumName, setStadiumName] = useState('Santiago Bernabéu');
  const [stadiumTheme, setStadiumTheme] = useState('floodlight-arena');
  const [bannerStyle, setBannerStyle] = useState<'gradient-clash' | 'clean-carbon' | 'gold-heritage' | 'neon-pitch'>('gradient-clash');
  const [typographyStyle, setTypographyStyle] = useState<'modern-sans' | 'classic-serif' | 'condensed-pro'>('modern-sans');
  const [motto, setMotto] = useState('Built for Glory');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));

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
          const matched = id.base_club_id ? fetchedClubs.find((c) => c.id === id.base_club_id) ?? null : null;
          if (matched) setSelectedClub(matched);
          setCustomName(id.custom_name);
          setPrimaryColor(id.primary_color);
          setSecondaryColor(id.secondary_color);
          setAccentColor(id.accent_color);
          setStadiumName(id.stadium_name);
          setStadiumTheme(id.stadium_theme);
          if (
            id.banner_style === 'gradient-clash' ||
            id.banner_style === 'clean-carbon' ||
            id.banner_style === 'gold-heritage' ||
            id.banner_style === 'neon-pitch'
          ) {
            setBannerStyle(id.banner_style);
          }
          if (
            id.typography_style === 'modern-sans' ||
            id.typography_style === 'classic-serif' ||
            id.typography_style === 'condensed-pro'
          ) {
            setTypographyStyle(id.typography_style);
          }
          setMotto(id.motto);
          setIsPublic(id.is_public ?? true);
          setPresets(id.kit_presets ?? []);
          const fb = { p: id.primary_color, s: id.secondary_color, a: id.accent_color };
          setKits({
            home: { ...defaultKitForClub('home', matched, fb), ...(id.home_kit_config ?? {}), slot: 'home' },
            away: { ...defaultKitForClub('away', matched, fb), ...(id.away_kit_config ?? {}), slot: 'away' },
            third: { ...defaultKitForClub('third', matched, fb), ...(id.third_kit_config ?? {}), slot: 'third' },
          });
        } else if (fetchedClubs.length > 0) {
          const def = fetchedClubs.find((c) => c.id === 'real-madrid') ?? fetchedClubs[0];
          setSelectedClub(def);
          setCustomName(def.name);
          setPrimaryColor(def.primary_color);
          setSecondaryColor(def.secondary_color);
          setAccentColor(def.accent_color);
          setStadiumName(def.stadium ?? `${def.short_name} Stadium`);
          const fb = { p: def.primary_color, s: def.secondary_color, a: def.accent_color };
          setKits({
            home: defaultKitForClub('home', def, fb),
            away: defaultKitForClub('away', def, fb),
            third: defaultKitForClub('third', def, fb),
          });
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
    const fb = { p: c.primary_color, s: c.secondary_color, a: c.accent_color };
    setKits({
      home: defaultKitForClub('home', c, fb),
      away: defaultKitForClub('away', c, fb),
      third: defaultKitForClub('third', c, fb),
    });
    setStatusMsg(null);
  }

  async function persistIdentityAndKits(nextPresets = presets, nextKits = kits) {
    setSaving(true);
    setStatusMsg(null);
    try {
      const legacyPattern = (p: string): 'stripes' | 'sash' | 'solid' | 'halves' | 'gradient' =>
        p === 'sash' || p === 'solid' || p === 'halves' || p === 'gradient' ? p : 'stripes';

      const res = await fetch('/api/club-identity', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_club_id: selectedClub?.id ?? null,
          custom_name: customName,
          primary_color: nextKits.home.primaryColor || primaryColor,
          secondary_color: nextKits.home.secondaryColor || secondaryColor,
          accent_color: nextKits.home.accentColor || accentColor,
          home_kit_pattern: legacyPattern(nextKits.home.pattern),
          away_kit_pattern: legacyPattern(nextKits.away.pattern),
          third_kit_pattern: legacyPattern(nextKits.third.pattern),
          home_kit_config: nextKits.home,
          away_kit_config: nextKits.away,
          third_kit_config: nextKits.third,
          kit_presets: nextPresets,
          is_public: isPublic,
          stadium_name: stadiumName,
          stadium_theme: stadiumTheme,
          banner_style: bannerStyle,
          typography_style: typographyStyle,
          motto,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save club identity & kits');
      setStatusMsg('Club identity, custom Home/Away/Third kits & presets saved to Supabase!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sign in first to save your club identity and kits.');
    } finally {
      setSaving(false);
    }
  }

  function handleResetSlot(slot: 'home' | 'away' | 'third') {
    const fb = { p: primaryColor, s: secondaryColor, a: accentColor };
    setKits((prev) => ({ ...prev, [slot]: defaultKitForClub(slot, selectedClub, fb) }));
  }

  async function handleDeleteSlot(slot: 'home' | 'away' | 'third') {
    handleResetSlot(slot);
    await fetch(`/api/club-identity?slot=${slot}`, { method: 'DELETE' }).catch(() => {});
    setStatusMsg(`Cleared saved ${slot.toUpperCase()} kit design.`);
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
            World Club Choice · {clubs.length} Clubs · {leagues.length} Divisions · {officialCount} Verified Crests
          </div>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">
            Club Choice &amp; Real Kit Studio
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Select any world club across {leagues.length} divisions, customize Home/Away/Third kits with collars, patterns &amp; presets, and enter live auctions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {userId && (
            <Link
              href={`/club/share/${userId}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              Shareable Profile
            </Link>
          )}
          <Link
            href={selectedClub ? `/auction?club=${selectedClub.id}` : '/auction'}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-xs font-extrabold text-black shadow-md transition hover:brightness-110"
          >
            <Sparkles className="h-4 w-4" />
            Take {selectedClub?.short_name ?? 'Club'} Into Live Auction
          </Link>
        </div>
      </div>

      {/* Selected Club Spotlight Banner */}
      {selectedClub && (
        <div
          className={`relative overflow-hidden rounded-3xl border border-amber-500/30 p-5 shadow-lg sm:p-6 ${
            typographyStyle === 'classic-serif'
              ? 'font-serif'
              : typographyStyle === 'condensed-pro'
                ? 'tracking-tight uppercase'
                : ''
          }`}
          style={{
            background:
              bannerStyle === 'clean-carbon'
                ? 'linear-gradient(125deg, #09090b 0%, #18181b 55%, #09090b 100%)'
                : bannerStyle === 'gold-heritage'
                  ? 'linear-gradient(125deg, rgba(180,83,9,0.4) 0%, #14110f 55%, rgba(234,179,8,0.25) 100%)'
                  : bannerStyle === 'neon-pitch'
                    ? 'linear-gradient(125deg, rgba(16,185,129,0.28) 0%, #071318 55%, rgba(56,189,248,0.25) 100%)'
                    : `linear-gradient(125deg, ${selectedClub.primary_color}22 0%, rgba(11,16,27,0.92) 45%, ${selectedClub.secondary_color}22 100%)`,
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
                <h2 className="mt-1.5 text-xl font-black text-white sm:text-2xl">{customName || selectedClub.name}</h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                  <span>
                    {countryToFlag(selectedClub.country)} {selectedClub.country}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-sky-400" />
                    {stadiumName}
                  </span>
                  <span>·</span>
                  <span className="italic text-amber-200">{motto}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['home', 'away', 'third'] as const).map((s) => (
                <div key={s} className="flex flex-col items-center rounded-2xl border border-white/10 bg-black/40 p-2">
                  <KitSvgPreview kit={kits[s]} club={selectedClub} clubName={customName} size="sm" />
                  <span className="mt-1 text-[10px] font-bold uppercase text-zinc-300">{s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-700 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Real Kit Customizer Studio */}
      <KitCustomizer
        club={selectedClub}
        clubName={customName || selectedClub?.name || 'Custom Club'}
        kits={kits}
        presets={presets}
        onChangeKit={(slot, next) => setKits((prev) => ({ ...prev, [slot]: next }))}
        onResetSlot={handleResetSlot}
        onDeleteSlot={handleDeleteSlot}
        onSavePreset={(pr) => {
          const next = [pr, ...presets.filter((x) => x.id !== pr.id)].slice(0, 18);
          setPresets(next);
          persistIdentityAndKits(next, kits);
        }}
        onDeletePreset={async (id) => {
          const next = presets.filter((x) => x.id !== id);
          setPresets(next);
          await fetch(`/api/club-identity?preset_id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
        }}
        onSaveAll={() => persistIdentityAndKits()}
        saving={saving}
      />

      {/* Club Identity Details */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          persistIdentityAndKits();
        }}
        className="grid gap-4 rounded-3xl border border-slate-900/10 bg-white/95 p-5 shadow-sm sm:grid-cols-2 sm:p-6 lg:grid-cols-4 dark:border-white/10 dark:bg-[#0d111a]/95"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Club Name</label>
          <input
            type="text"
            required
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/50 dark:text-white"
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
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Club Motto</label>
          <input
            type="text"
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
            className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-black/50 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-zinc-300">Banner &amp; Typography Style</label>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={bannerStyle}
              onChange={(e) => setBannerStyle(e.target.value as typeof bannerStyle)}
              className="rounded-xl border border-slate-900/15 bg-slate-50 px-2 py-2 text-[11px] text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
            >
              <option value="gradient-clash">Club Clash</option>
              <option value="clean-carbon">Clean Carbon</option>
              <option value="gold-heritage">Gold Heritage</option>
              <option value="neon-pitch">Neon Pitch</option>
            </select>
            <select
              value={typographyStyle}
              onChange={(e) => setTypographyStyle(e.target.value as typeof typographyStyle)}
              className="rounded-xl border border-slate-900/15 bg-slate-50 px-2 py-2 text-[11px] text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
            >
              <option value="modern-sans">Modern Sans</option>
              <option value="classic-serif">Classic Serif</option>
              <option value="condensed-pro">Condensed Pro</option>
            </select>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 lg:col-span-4 sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="accent-amber-400" />
            Public Shareable Club Profile
          </label>
          <button type="submit" disabled={saving} className="rounded-xl bg-amber-400 py-2 px-4 text-xs font-extrabold text-black">
            {saving ? 'Saving...' : 'Save Club Branding'}
          </button>
        </div>
      </form>

      {/* Club Command Center Quick Links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <Link href="/vault" className="rounded-2xl border border-slate-200 bg-white/90 p-3 font-bold text-slate-900 hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a] dark:text-white">
          Club Vault &amp; Financial Ledger →
        </Link>
        <Link href="/squad" className="rounded-2xl border border-slate-200 bg-white/90 p-3 font-bold text-slate-900 hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a] dark:text-white">
          Squad Builder &amp; Chemistry →
        </Link>
        <Link href="/ai-manager" className="rounded-2xl border border-slate-200 bg-white/90 p-3 font-bold text-slate-900 hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a] dark:text-white">
          AI Tactical Advisor →
        </Link>
        <Link href="/community" className="rounded-2xl border border-slate-200 bg-white/90 p-3 font-bold text-slate-900 hover:border-amber-500/50 dark:border-white/10 dark:bg-[#0d111a] dark:text-white">
          Trophy Cabinet &amp; Showcase →
        </Link>
      </div>

      {/* Hierarchical World Club Browser */}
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
    </div>
  );
}
