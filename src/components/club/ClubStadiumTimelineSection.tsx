'use client';

import React from 'react';
import { History, Sparkles } from 'lucide-react';
import type { ClubIdentityPreset, KitPreset, KitSlotConfig } from '@/types/football';

interface ClubStadiumTimelineProps {
  stadiumName: string;
  stadiumTheme: string;
  stadiumCapacity: number;
  setStadiumCapacity: (v: number) => void;
  pitchPattern: 'classic_stripes' | 'checkered' | 'rings' | 'modern_cut';
  setPitchPattern: (v: 'classic_stripes' | 'checkered' | 'rings' | 'modern_cut') => void;
  floodlightColor: string;
  atmosphereLevel: 'Electric' | 'Fortress' | 'Historic' | 'Minimal';
  setAtmosphereLevel: (v: 'Electric' | 'Fortress' | 'Historic' | 'Minimal') => void;
  accentColor: string;
  customName: string;
  primaryColor: string;
  secondaryColor: string;
  bannerStyle: 'gradient-clash' | 'clean-carbon' | 'gold-heritage' | 'neon-pitch';
  typographyStyle: 'modern-sans' | 'classic-serif' | 'condensed-pro';
  motto: string;
  presetNameInput: string;
  setPresetNameInput: (v: string) => void;
  identityPresets: ClubIdentityPreset[];
  setIdentityPresets: (v: ClubIdentityPreset[]) => void;
  presets: KitPreset[];
  kits: { home: KitSlotConfig; away: KitSlotConfig; third: KitSlotConfig };
  onSavePresetAndPersist: (nextIdentityPresets: ClubIdentityPreset[]) => void;
  onLoadIdentityPreset: (ip: ClubIdentityPreset) => void;
  history: { id: string; type: string; title: string; detail: string; at: string }[];
  formatLocalTime: (iso: string) => string;
}

export function ClubStadiumTimelineSection({
  stadiumName,
  stadiumTheme,
  stadiumCapacity,
  setStadiumCapacity,
  pitchPattern,
  setPitchPattern,
  floodlightColor,
  atmosphereLevel,
  setAtmosphereLevel,
  accentColor,
  customName,
  primaryColor,
  secondaryColor,
  bannerStyle,
  typographyStyle,
  motto,
  presetNameInput,
  setPresetNameInput,
  identityPresets,
  setIdentityPresets,
  onSavePresetAndPersist,
  onLoadIdentityPreset,
  history,
  formatLocalTime,
}: ClubStadiumTimelineProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-3xl border border-slate-900/10 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-amber-500" /> Club Stadium Identity (Visual Presentation)
          </h2>
          <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
            {stadiumCapacity.toLocaleString()} Seats · {atmosphereLevel}
          </span>
        </div>

        {/* Interactive SVG Stadium Arena Preview */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#070b14] p-4">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-20 opacity-35 blur-2xl"
            style={{ background: `radial-gradient(circle at 50% 0%, ${floodlightColor}, transparent 75%)` }}
          />
          <svg viewBox="0 0 400 180" className="h-40 w-full rounded-xl">
            <rect x="0" y="0" width="400" height="180" rx="14" fill="#0d1522" />
            <rect x="16" y="14" width="368" height="152" rx="20" fill="#182438" stroke={accentColor} strokeWidth="2.5" />
            <rect x="34" y="28" width="332" height="124" rx="8" fill="#15803d" stroke="#dcfce7" strokeWidth="1.5" />
            {pitchPattern === 'classic_stripes' &&
              Array.from({ length: 8 }).map((_, idx) => (
                <rect
                  key={idx}
                  x={34 + idx * 41.5}
                  y="28"
                  width="20.75"
                  height="124"
                  fill="rgba(255,255,255,0.08)"
                />
              ))}
            {pitchPattern === 'checkered' &&
              Array.from({ length: 8 }).map((_, cx) =>
                Array.from({ length: 4 }).map((__, cy) =>
                  (cx + cy) % 2 === 0 ? (
                    <rect key={`${cx}-${cy}`} x={34 + cx * 41.5} y={28 + cy * 31} width="41.5" height="31" fill="rgba(255,255,255,0.08)" />
                  ) : null,
                ),
              )}
            {pitchPattern === 'rings' && (
              <circle cx="200" cy="90" r="46" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="14" />
            )}
            <line x1="200" y1="28" x2="200" y2="152" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
            <circle cx="200" cy="90" r="22" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
            <rect x="34" y="56" width="36" height="68" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
            <rect x="330" y="56" width="36" height="68" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
            <circle cx="28" cy="22" r="5" fill={floodlightColor} />
            <circle cx="372" cy="22" r="5" fill={floodlightColor} />
            <circle cx="28" cy="158" r="5" fill={floodlightColor} />
            <circle cx="372" cy="158" r="5" fill={floodlightColor} />
          </svg>
          <p className="mt-2 text-center text-xs font-extrabold text-white">{stadiumName}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-300">Pitch Cut Pattern</label>
            <select
              value={pitchPattern}
              onChange={(e) => setPitchPattern(e.target.value as typeof pitchPattern)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-white/10 dark:bg-black/50 dark:text-white"
            >
              <option value="classic_stripes">Classic Stripes</option>
              <option value="checkered">Checkered Turf</option>
              <option value="rings">Concentric Rings</option>
              <option value="modern_cut">Clean Modern Cut</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-zinc-300">Atmosphere &amp; Capacity</label>
            <div className="flex gap-1.5">
              <select
                value={atmosphereLevel}
                onChange={(e) => setAtmosphereLevel(e.target.value as typeof atmosphereLevel)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-white/10 dark:bg-black/50 dark:text-white"
              >
                <option value="Electric">Electric</option>
                <option value="Fortress">Fortress</option>
                <option value="Historic">Historic</option>
                <option value="Minimal">Minimal</option>
              </select>
              <input
                type="number"
                min={10000}
                max={130000}
                step={5000}
                value={stadiumCapacity}
                onChange={(e) => setStadiumCapacity(Number(e.target.value) || 65000)}
                className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
          <input
            type="text"
            value={presetNameInput}
            onChange={(e) => setPresetNameInput(e.target.value)}
            placeholder="New Identity Preset Name..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-black/50 dark:text-white"
          />
          <button
            type="button"
            onClick={() => {
              const name = presetNameInput.trim() || `${customName} Look`;
              const nextPreset: ClubIdentityPreset = {
                id: `id-${Date.now()}`,
                name,
                custom_name: customName,
                primary_color: primaryColor,
                secondary_color: secondaryColor,
                accent_color: accentColor,
                banner_style: bannerStyle,
                typography_style: typographyStyle,
                stadium_name: stadiumName,
                stadium_theme: stadiumTheme,
                motto,
                updated_at: new Date().toISOString(),
              };
              const next = [nextPreset, ...identityPresets].slice(0, 12);
              setIdentityPresets(next);
              setPresetNameInput('');
              onSavePresetAndPersist(next);
            }}
            className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-black"
          >
            Save Identity Preset
          </button>
        </div>
        {identityPresets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {identityPresets.map((ip) => (
              <button
                key={ip.id}
                type="button"
                onClick={() => onLoadIdentityPreset(ip)}
                className="rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"
              >
                {ip.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* #29 Club History Timeline */}
      <div className="space-y-3 rounded-3xl border border-slate-900/10 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
          <History className="h-4 w-4 text-sky-500" /> Club History Timeline
        </h2>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-white/15 dark:text-zinc-400">
            Sign players in auctions, save squads, or publish branding updates to populate your club history timeline.
          </p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {history.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-white/10 dark:bg-black/40">
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-400">
                  <span className="font-black uppercase text-amber-600 dark:text-amber-300">{h.type}</span>
                  <span>{formatLocalTime(h.at)}</span>
                </div>
                <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{h.title}</p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-300">{h.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
