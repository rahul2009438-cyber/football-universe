'use client';

import React, { useState } from 'react';
import { Bookmark, Check, Eye, RotateCcw, Shirt, Trash2 } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import type { Club, CollarStyle, KitPattern, KitPreset, KitSlotConfig, SleeveStyle } from '@/types/football';

const PATTERNS: { id: KitPattern; label: string }[] = [
  { id: 'solid', label: 'Classic Solid' },
  { id: 'vertical_stripes', label: 'Vertical Stripes' },
  { id: 'hoops', label: 'Horizontal Hoops' },
  { id: 'sash', label: 'Diagonal Sash' },
  { id: 'halves', label: 'Split Halves' },
  { id: 'pinstripes', label: 'Pinstripes' },
  { id: 'chevron', label: 'Chest Chevron' },
  { id: 'gradient', label: 'Sunset Fade' },
  { id: 'checkered', label: 'Checkered' },
];

const COLLARS: { id: CollarStyle; label: string }[] = [
  { id: 'crew', label: 'Crew Neck' },
  { id: 'v_neck', label: 'V-Neck' },
  { id: 'polo', label: 'Folded Polo' },
  { id: 'mandarin', label: 'Mandarin Trim' },
];

const SLEEVES: { id: SleeveStyle; label: string }[] = [
  { id: 'solid', label: 'Clean Solid' },
  { id: 'raglan', label: 'Contrast Raglan' },
  { id: 'cuffed', label: 'Contrast Cuffs' },
  { id: 'striped', label: 'Shoulder Stripes' },
];

export { defaultKitForClub } from '@/lib/kits';

export function KitSvgPreview({
  kit,
  club,
  clubName,
  view = 'front',
  size = 'lg',
}: {
  kit: KitSlotConfig;
  club?: Club | null;
  clubName: string;
  view?: 'front' | 'back';
  size?: 'sm' | 'lg';
}) {
  const uid = `${kit.slot}-${view}-${size}-${kit.pattern}`;
  const isLg = size === 'lg';
  const bodyFill = kit.pattern === 'gradient' ? `url(#kit-grad-${uid})` : kit.primaryColor;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        viewBox="0 0 220 265"
        className={isLg ? 'h-64 w-56 drop-shadow-2xl' : 'h-24 w-20 drop-shadow-md'}
        aria-label={`${clubName} ${kit.slot} kit ${view}`}
      >
        <defs>
          <linearGradient id={`kit-grad-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={kit.primaryColor} />
            <stop offset="100%" stopColor={kit.secondaryColor} />
          </linearGradient>
          <clipPath id={`torso-clip-${uid}`}>
            <path d="M62 28 L88 22 Q110 38 132 22 L158 28 L194 64 L172 90 L156 75 L156 172 L64 172 L64 75 L48 90 L26 64 Z" />
          </clipPath>
        </defs>

        {/* Shirt Base Silhouette */}
        <path
          d="M62 28 L88 22 Q110 38 132 22 L158 28 L194 64 L172 90 L156 75 L156 172 L64 172 L64 75 L48 90 L26 64 Z"
          fill={bodyFill}
          stroke={kit.accentColor}
          strokeWidth="2.5"
        />

        {/* Patterns clipped cleanly to shirt */}
        <g clipPath={`url(#torso-clip-${uid})`}>
          {(kit.pattern === 'vertical_stripes' || kit.pattern === 'stripes') &&
            [68, 88, 108, 128, 148].map((x) => (
              <rect key={x} x={x} y="18" width="9" height="160" fill={kit.secondaryColor} opacity="0.88" />
            ))}
          {kit.pattern === 'pinstripes' &&
            [70, 80, 90, 100, 110, 120, 130, 140, 150].map((x) => (
              <rect key={x} x={x} y="18" width="2.2" height="160" fill={kit.secondaryColor} opacity="0.85" />
            ))}
          {kit.pattern === 'hoops' &&
            [36, 62, 88, 114, 140].map((y) => (
              <rect key={y} x="20" y={y} width="180" height="13" fill={kit.secondaryColor} opacity="0.88" />
            ))}
          {kit.pattern === 'sash' && <polygon points="56,22 84,22 162,174 134,174" fill={kit.secondaryColor} opacity="0.9" />}
          {kit.pattern === 'halves' && <rect x="110" y="18" width="90" height="160" fill={kit.secondaryColor} opacity="0.9" />}
          {kit.pattern === 'chevron' && <polygon points="60,55 110,88 160,55 160,76 110,109 60,76" fill={kit.secondaryColor} opacity="0.92" />}
          {kit.pattern === 'checkered' &&
            [0, 1, 2, 3, 4].flatMap((row) =>
              [0, 1, 2, 3, 4].map((col) =>
                (row + col) % 2 === 0 ? (
                  <rect
                    key={`${row}-${col}`}
                    x={62 + col * 19}
                    y={24 + row * 30}
                    width="19"
                    height="30"
                    fill={kit.secondaryColor}
                    opacity="0.72"
                  />
                ) : null,
              ),
            )}

          {/* Sleeve Variants */}
          {kit.sleeveStyle === 'raglan' && (
            <>
              <polygon points="24,62 66,24 68,78 46,94" fill={kit.secondaryColor} opacity="0.92" />
              <polygon points="196,62 154,24 152,78 174,94" fill={kit.secondaryColor} opacity="0.92" />
            </>
          )}
          {kit.sleeveStyle === 'striped' && (
            <>
              <line x1="34" y1="54" x2="64" y2="28" stroke={kit.accentColor} strokeWidth="5" />
              <line x1="186" y1="54" x2="156" y2="28" stroke={kit.accentColor} strokeWidth="5" />
            </>
          )}
          {kit.sleeveStyle === 'cuffed' && (
            <>
              <polygon points="26,64 34,56 54,82 48,90" fill={kit.cuffColor} />
              <polygon points="194,64 186,56 166,82 172,90" fill={kit.cuffColor} />
            </>
          )}

          {/* Fabric Subtle Depth Shadow */}
          <rect x="64" y="20" width="92" height="154" fill={`url(#kit-grad-${uid})`} opacity="0.06" />
        </g>

        {/* Collar Detail */}
        {kit.collarStyle === 'crew' && (
          <path d="M86 22 Q110 42 134 22" fill="none" stroke={kit.collarColor} strokeWidth="6" strokeLinecap="round" />
        )}
        {kit.collarStyle === 'v_neck' && (
          <polygon points="86,22 110,46 134,22 126,22 110,38 94,22" fill={kit.collarColor} />
        )}
        {kit.collarStyle === 'polo' && (
          <>
            <polygon points="84,22 108,40 94,44 76,28" fill={kit.collarColor} stroke={kit.accentColor} strokeWidth="1" />
            <polygon points="136,22 112,40 126,44 144,28" fill={kit.collarColor} stroke={kit.accentColor} strokeWidth="1" />
          </>
        )}
        {kit.collarStyle === 'mandarin' && (
          <rect x="88" y="18" width="44" height="9" rx="3" fill={kit.collarColor} stroke={kit.accentColor} strokeWidth="1" />
        )}

        {/* Front details vs Back details */}
        {view === 'front' ? (
          <>
            {kit.showCrest && (
              <g>
                <circle cx="131" cy="70" r="11" fill="#0b101b" stroke={kit.accentColor} strokeWidth="1.5" />
                <text x="131" y="73" textAnchor="middle" fontSize="7" fontWeight="900" fill="#FFFFFF">
                  {(club?.short_name ?? clubName).slice(0, 3).toUpperCase()}
                </text>
              </g>
            )}
            {/* Chest Sponsor / Club Motto Plate */}
            {kit.sponsorText && (
              <text
                x="110"
                y="112"
                textAnchor="middle"
                fontSize="11"
                fontWeight="900"
                letterSpacing="1.4"
                fill={kit.numberColor}
              >
                {kit.sponsorText.slice(0, 14).toUpperCase()}
              </text>
            )}
          </>
        ) : (
          <>
            {kit.backName && (
              <text x="110" y="74" textAnchor="middle" fontSize="11" fontWeight="900" letterSpacing="1.5" fill={kit.numberColor}>
                {kit.backName.slice(0, 12).toUpperCase()}
              </text>
            )}
            <text x="110" y="132" textAnchor="middle" fontSize="48" fontWeight="900" fill={kit.numberColor} stroke="#00000044" strokeWidth="1.5">
              {kit.squadNumber}
            </text>
          </>
        )}

        {/* Shorts Silhouette */}
        <path
          d="M72 178 L148 178 L156 226 L118 226 L110 202 L102 226 L64 226 Z"
          fill={kit.shortsColor}
          stroke={kit.accentColor}
          strokeWidth="2"
        />

        {/* Socks Pair */}
        <rect x="74" y="232" width="16" height="28" rx="4" fill={kit.socksColor} stroke={kit.accentColor} strokeWidth="1.5" />
        <rect x="130" y="232" width="16" height="28" rx="4" fill={kit.socksColor} stroke={kit.accentColor} strokeWidth="1.5" />
      </svg>

      {view === 'front' && kit.showCrest && club?.is_official_crest && club.logo_url && (
        <div className="-mt-6 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white">
          <ClubCrest club={club} size="xs" />
          <span>Badge Applied</span>
        </div>
      )}
    </div>
  );
}

interface KitCustomizerProps {
  club: Club | null;
  clubName: string;
  kits: { home: KitSlotConfig; away: KitSlotConfig; third: KitSlotConfig };
  presets: KitPreset[];
  onChangeKit: (slot: 'home' | 'away' | 'third', next: KitSlotConfig) => void;
  onResetSlot: (slot: 'home' | 'away' | 'third') => void;
  onDeleteSlot: (slot: 'home' | 'away' | 'third') => void;
  onSavePreset: (preset: KitPreset) => void;
  onDeletePreset: (presetId: string) => void;
  onSaveAll: () => void;
  saving: boolean;
}

export function KitCustomizer({
  club,
  clubName,
  kits,
  presets,
  onChangeKit,
  onResetSlot,
  onDeleteSlot,
  onSavePreset,
  onDeletePreset,
  onSaveAll,
  saving,
}: KitCustomizerProps) {
  const [activeSlot, setActiveSlot] = useState<'home' | 'away' | 'third'>('home');
  const [view, setView] = useState<'front' | 'back'>('front');
  const [presetName, setPresetName] = useState('');

  const kit = kits[activeSlot];
  const update = (patch: Partial<KitSlotConfig>) => onChangeKit(activeSlot, { ...kit, ...patch });

  function handleSaveAsPreset() {
    const clean = presetName.trim() || `${clubName} ${activeSlot.toUpperCase()} Custom`;
    onSavePreset({
      id: `${Date.now()}`,
      name: clean,
      slot: activeSlot,
      config: { ...kit },
      updated_at: new Date().toISOString(),
    });
    setPresetName('');
  }

  return (
    <div className="space-y-5 rounded-3xl border border-slate-900/10 bg-white/95 p-5 shadow-sm sm:p-6 dark:border-white/10 dark:bg-[#0d111a]/95">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            <Shirt className="h-5 w-5 text-amber-600 dark:text-amber-300" />
            Real Club Jersey Customization Studio (Home / Away / Third)
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Custom club-inspired design studio — {club?.is_official_crest ? 'paired with verified club crest metadata' : 'uses custom club identity (never labeled official retail kit)'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onResetSlot(activeSlot)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-zinc-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset {activeSlot}
          </button>
          <button
            type="button"
            onClick={() => onDeleteSlot(activeSlot)}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Saved
          </button>
          <button
            type="button"
            onClick={onSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-black shadow hover:brightness-110 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? 'Saving Kits…' : 'Save All 3 Kits'}
          </button>
        </div>
      </div>

      {/* 3 Slot Switcher */}
      <div className="grid grid-cols-3 gap-2">
        {(['home', 'away', 'third'] as const).map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => setActiveSlot(slot)}
            className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-extrabold uppercase tracking-wider transition ${
              activeSlot === slot
                ? 'border-amber-500 bg-amber-400/20 text-amber-800 dark:text-amber-200'
                : 'border-slate-900/10 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-black/35 dark:text-zinc-400'
            }`}
          >
            <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: kits[slot].primaryColor }} />
            {slot} Kit
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Preview Stage */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-900/10 bg-gradient-to-b from-slate-900 via-[#0e1525] to-black p-5 text-white lg:col-span-5">
          <div className="flex w-full items-center justify-between">
            <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              {clubName} · {activeSlot}
            </span>
            <button
              type="button"
              onClick={() => setView(view === 'front' ? 'back' : 'front')}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200"
            >
              <Eye className="h-3 w-3" /> {view === 'front' ? 'Switch to Back (#)' : 'Switch to Front'}
            </button>
          </div>

          <div className="my-3">
            <KitSvgPreview kit={kit} club={club} clubName={clubName} view={view} size="lg" />
          </div>

          <p className="text-center text-[10px] text-zinc-400">
            Custom Club-Inspired Design · Full Shirt, Collar, Sleeves, Shorts &amp; Socks
          </p>
        </div>

        {/* Editor Controls */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Shirt Pattern</label>
              <select
                value={kit.pattern}
                onChange={(e) => update({ pattern: e.target.value as KitPattern })}
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              >
                {PATTERNS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Collar Style</label>
              <select
                value={kit.collarStyle}
                onChange={(e) => update({ collarStyle: e.target.value as CollarStyle })}
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              >
                {COLLARS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Sleeve Style</label>
              <select
                value={kit.sleeveStyle}
                onChange={(e) => update({ sleeveStyle: e.target.value as SleeveStyle })}
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/60 dark:text-white"
              >
                {SLEEVES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Colors Grid */}
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {(
              [
                ['Primary', 'primaryColor'],
                ['Secondary', 'secondaryColor'],
                ['Trim', 'accentColor'],
                ['Collar', 'collarColor'],
                ['Cuffs', 'cuffColor'],
                ['Shorts', 'shortsColor'],
                ['Socks', 'socksColor'],
                ['Number', 'numberColor'],
              ] as const
            ).map(([label, key]) => (
              <div key={key} className="text-center">
                <label className="mb-1 block text-[10px] font-bold text-slate-600 dark:text-zinc-400">{label}</label>
                <input
                  type="color"
                  value={kit[key]}
                  onChange={(e) => update({ [key]: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-transparent dark:border-white/15"
                />
              </div>
            ))}
          </div>

          {/* Text, Squad Number & Badge */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Squad Number</label>
              <input
                type="number"
                min={1}
                max={99}
                value={kit.squadNumber}
                onChange={(e) => update({ squadNumber: Math.max(1, Math.min(99, Number(e.target.value) || 10)) })}
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Back Name</label>
              <input
                type="text"
                maxLength={14}
                value={kit.backName ?? ''}
                onChange={(e) => update({ backName: e.target.value })}
                placeholder="CAPTAIN"
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-zinc-300">Chest Label / Sponsor</label>
              <input
                type="text"
                maxLength={18}
                value={kit.sponsorText ?? ''}
                onChange={(e) => update({ sponsorText: e.target.value })}
                placeholder="Custom text"
                className="w-full rounded-xl border border-slate-900/15 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={kit.showCrest}
              onChange={(e) => update({ showCrest: e.target.checked })}
              className="accent-amber-400"
            />
            Display club crest badge on chest
          </label>

          {/* Kit Preset Library */}
          <div className="space-y-2 rounded-2xl border border-slate-900/10 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-black/40">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-amber-300">
              <Bookmark className="h-3.5 w-3.5" /> Kit Preset Library ({presets.length})
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder={`Preset name for ${activeSlot} kit...`}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-black/50 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveAsPreset}
                className="rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-extrabold text-black"
              >
                Save Preset
              </button>
            </div>
            {presets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {presets.map((pr) => (
                  <div
                    key={pr.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:border-white/10 dark:bg-black/60 dark:text-zinc-200"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSlot(pr.slot);
                        onChangeKit(pr.slot, { ...pr.config, slot: pr.slot });
                      }}
                      className="hover:text-amber-500"
                    >
                      {pr.name} ({pr.slot.toUpperCase()})
                    </button>
                    <button type="button" onClick={() => onDeletePreset(pr.id)} className="text-rose-500" aria-label="Delete preset">
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}