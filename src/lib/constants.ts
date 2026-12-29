import type { AIPersonality, CardCategory, PoolMode, Position, RoomConfig } from '@/types/football';

export function isoToFlag(iso2: string): string {
  const code = iso2.trim().toUpperCase();
  if (code.length !== 2) return '🌍';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}

export const CARD_CATEGORY_STYLES: Record<
  CardCategory,
  {
    border: string;
    bg: string;
    badge: string;
    glow: string;
    shimmer: string;
    textAccent: string;
    rarityLabel: string;
  }
> = {
  'Gold Elite': {
    border: 'border-amber-400/60',
    bg: 'from-amber-950/80 via-zinc-900 to-amber-900/40',
    badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
    glow: 'shadow-[0_0_28px_-6px_rgba(245,158,11,0.45)]',
    shimmer: 'from-amber-300/20 via-transparent to-yellow-500/10',
    textAccent: 'text-amber-300',
    rarityLabel: 'Elite',
  },
  Legendary: {
    border: 'border-orange-300/65',
    bg: 'from-stone-900 via-amber-950/70 to-zinc-950',
    badge: 'bg-orange-400/20 text-orange-200 border-orange-300/40',
    glow: 'shadow-[0_0_28px_-6px_rgba(251,146,60,0.45)]',
    shimmer: 'from-orange-300/20 via-transparent to-amber-400/15',
    textAccent: 'text-orange-200',
    rarityLabel: 'Legendary',
  },
  Icon: {
    border: 'border-yellow-200/75',
    bg: 'from-zinc-900 via-stone-800 to-amber-950/80',
    badge: 'bg-yellow-200/20 text-yellow-100 border-yellow-200/50',
    glow: 'shadow-[0_0_32px_-4px_rgba(254,240,138,0.45)]',
    shimmer: 'from-yellow-100/25 via-transparent to-amber-200/15',
    textAccent: 'text-yellow-100',
    rarityLabel: 'Icon',
  },
  'Blue All-Star': {
    border: 'border-sky-400/60',
    bg: 'from-slate-900 via-sky-950/80 to-indigo-950/80',
    badge: 'bg-sky-400/20 text-sky-200 border-sky-400/40',
    glow: 'shadow-[0_0_28px_-6px_rgba(56,189,248,0.45)]',
    shimmer: 'from-sky-300/20 via-transparent to-blue-500/15',
    textAccent: 'text-sky-300',
    rarityLabel: 'Star',
  },
  'Special Edition': {
    border: 'border-emerald-400/60',
    bg: 'from-zinc-950 via-emerald-950/75 to-teal-950/80',
    badge: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/40',
    glow: 'shadow-[0_0_28px_-6px_rgba(52,211,153,0.4)]',
    shimmer: 'from-emerald-300/20 via-transparent to-cyan-400/10',
    textAccent: 'text-emerald-300',
    rarityLabel: 'Special Edition',
  },
  Common: {
    border: 'border-zinc-500/50',
    bg: 'from-zinc-900 via-zinc-900 to-slate-900',
    badge: 'bg-zinc-500/20 text-zinc-200 border-zinc-400/30',
    glow: 'shadow-[0_0_20px_-8px_rgba(161,161,170,0.3)]',
    shimmer: 'from-zinc-400/10 via-transparent to-slate-400/10',
    textAccent: 'text-zinc-200',
    rarityLabel: 'Standard',
  },
};

export const POOL_MODE_META: Record<
  PoolMode,
  { label: string; badge: string; summary: string }
> = {
  legends_only: {
    label: 'Legends Only',
    badge: 'Retired Icons & Legends',
    summary: 'Verified retired legends (Pelé, Maradona, Zidane, Ronaldinho, Ronaldo Nazário, Maldini, Henry, Beckham, Cruyff & more).',
  },
  present_stars: {
    label: 'Present Stars',
    badge: 'Active Pros Only',
    summary: 'Strictly verified active footballers (Mbappé, Haaland, Bellingham, Vinícius Jr., Lamine Yamal, Salah, Kane, De Bruyne & peers).',
  },
  mixed_universe: {
    label: 'Mixed Universe',
    badge: 'Legends + Active Blend',
    summary: 'Blends retired legends and active stars at configurable target ratios (50/50, 30/70, 70/30).',
  },
  classic_random: {
    label: 'Classic Random',
    badge: 'Full Verified Pool',
    summary: 'Classic Football Universe auction selecting across all eligible players without prioritizing era.',
  },
  custom: {
    label: 'Custom Pool Builder',
    badge: 'Host Filtered',
    summary: 'Build a bespoke auction sequence by position, talent tier, era, countries, leagues, and clubs.',
  },
};

export const POSITION_COLORS: Record<Position, string> = {
  GK: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  DEF: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  MID: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  FWD: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
};

export interface FormationSlot {
  key: string;
  label: string;
  role: Position;
  x: number;
  y: number;
}

export const FORMATIONS: Record<string, { name: string; description: string; slots: FormationSlot[] }> = {
  '4-3-3': {
    name: '4-3-3',
    description: 'High wing width, balanced midfield triangle, front-foot pressing.',
    slots: [
      { key: 'gk', label: 'GK', role: 'GK', x: 50, y: 88 },
      { key: 'lb', label: 'LB', role: 'DEF', x: 16, y: 69 },
      { key: 'lcb', label: 'CB', role: 'DEF', x: 38, y: 73 },
      { key: 'rcb', label: 'CB', role: 'DEF', x: 62, y: 73 },
      { key: 'rb', label: 'RB', role: 'DEF', x: 84, y: 69 },
      { key: 'lcm', label: 'CM', role: 'MID', x: 28, y: 47 },
      { key: 'cdm', label: 'CDM', role: 'MID', x: 50, y: 54 },
      { key: 'rcm', label: 'CM', role: 'MID', x: 72, y: 47 },
      { key: 'lw', label: 'LW', role: 'FWD', x: 20, y: 21 },
      { key: 'st', label: 'ST', role: 'FWD', x: 50, y: 15 },
      { key: 'rw', label: 'RW', role: 'FWD', x: 80, y: 21 },
    ],
  },
  '4-4-2': {
    name: '4-4-2',
    description: 'Classic twin-striker partnership with compact two-bank structure.',
    slots: [
      { key: 'gk', label: 'GK', role: 'GK', x: 50, y: 88 },
      { key: 'lb', label: 'LB', role: 'DEF', x: 16, y: 70 },
      { key: 'lcb', label: 'CB', role: 'DEF', x: 38, y: 73 },
      { key: 'rcb', label: 'CB', role: 'DEF', x: 62, y: 73 },
      { key: 'rb', label: 'RB', role: 'DEF', x: 84, y: 70 },
      { key: 'lm', label: 'LM', role: 'MID', x: 16, y: 45 },
      { key: 'lcm', label: 'CM', role: 'MID', x: 39, y: 49 },
      { key: 'rcm', label: 'CM', role: 'MID', x: 61, y: 49 },
      { key: 'rm', label: 'RM', role: 'MID', x: 84, y: 45 },
      { key: 'lst', label: 'ST', role: 'FWD', x: 38, y: 18 },
      { key: 'rst', label: 'ST', role: 'FWD', x: 62, y: 18 },
    ],
  },
  '4-2-3-1': {
    name: '4-2-3-1',
    description: 'Double pivot protection feeding a creative #10 and wide runners.',
    slots: [
      { key: 'gk', label: 'GK', role: 'GK', x: 50, y: 88 },
      { key: 'lb', label: 'LB', role: 'DEF', x: 16, y: 70 },
      { key: 'lcb', label: 'CB', role: 'DEF', x: 38, y: 74 },
      { key: 'rcb', label: 'CB', role: 'DEF', x: 62, y: 74 },
      { key: 'rb', label: 'RB', role: 'DEF', x: 84, y: 70 },
      { key: 'ldm', label: 'CDM', role: 'MID', x: 37, y: 55 },
      { key: 'rdm', label: 'CDM', role: 'MID', x: 63, y: 55 },
      { key: 'lam', label: 'LW', role: 'FWD', x: 20, y: 34 },
      { key: 'cam', label: 'CAM', role: 'MID', x: 50, y: 35 },
      { key: 'ram', label: 'RW', role: 'FWD', x: 80, y: 34 },
      { key: 'st', label: 'ST', role: 'FWD', x: 50, y: 14 },
    ],
  },
  '3-5-2': {
    name: '3-5-2',
    description: 'Three-back stability with wing-back overloads and twin strikers.',
    slots: [
      { key: 'gk', label: 'GK', role: 'GK', x: 50, y: 88 },
      { key: 'lcb', label: 'CB', role: 'DEF', x: 27, y: 72 },
      { key: 'ccb', label: 'CB', role: 'DEF', x: 50, y: 74 },
      { key: 'rcb', label: 'CB', role: 'DEF', x: 73, y: 72 },
      { key: 'lwb', label: 'LWB', role: 'DEF', x: 13, y: 49 },
      { key: 'lcm', label: 'CM', role: 'MID', x: 34, y: 49 },
      { key: 'cam', label: 'CAM', role: 'MID', x: 50, y: 38 },
      { key: 'rcm', label: 'CM', role: 'MID', x: 66, y: 49 },
      { key: 'rwb', label: 'RWB', role: 'DEF', x: 87, y: 49 },
      { key: 'lst', label: 'ST', role: 'FWD', x: 38, y: 17 },
      { key: 'rst', label: 'ST', role: 'FWD', x: 62, y: 17 },
    ],
  },
  '4-1-2-1-2': {
    name: '4-1-2-1-2',
    description: 'Midfield diamond mastery dominating central zones and two strikers.',
    slots: [
      { key: 'gk', label: 'GK', role: 'GK', x: 50, y: 88 },
      { key: 'lb', label: 'LB', role: 'DEF', x: 16, y: 70 },
      { key: 'lcb', label: 'CB', role: 'DEF', x: 38, y: 73 },
      { key: 'rcb', label: 'CB', role: 'DEF', x: 62, y: 73 },
      { key: 'rb', label: 'RB', role: 'DEF', x: 84, y: 70 },
      { key: 'cdm', label: 'CDM', role: 'MID', x: 50, y: 58 },
      { key: 'lcm', label: 'CM', role: 'MID', x: 29, y: 45 },
      { key: 'rcm', label: 'CM', role: 'MID', x: 71, y: 45 },
      { key: 'cam', label: 'CAM', role: 'MID', x: 50, y: 32 },
      { key: 'lst', label: 'ST', role: 'FWD', x: 38, y: 16 },
      { key: 'rst', label: 'ST', role: 'FWD', x: 62, y: 16 },
    ],
  },
};

export const AI_PERSONALITIES: {
  name: AIPersonality;
  description: string;
  weights: { GK: number; DEF: number; MID: number; FWD: number };
  aggression: number;
  legendAffinity: number;
  youthAffinity: number;
}[] = [
  {
    name: 'Conservative Buyer',
    description: 'Refuses inflated bidding wars and strictly protects reserve margins.',
    weights: { GK: 1.05, DEF: 1.15, MID: 1.05, FWD: 0.9 },
    aggression: 0.8,
    legendAffinity: 0.95,
    youthAffinity: 1.1,
  },
  {
    name: 'Aggressive Buyer',
    description: 'Pushes early marquee auctions hard and fights for star names.',
    weights: { GK: 0.9, DEF: 0.95, MID: 1.15, FWD: 1.25 },
    aggression: 1.32,
    legendAffinity: 1.15,
    youthAffinity: 1.0,
  },
  {
    name: 'Tactical Planner',
    description: 'Builds multi-role compatibility and positional triangles systematically.',
    weights: { GK: 1.08, DEF: 1.12, MID: 1.22, FWD: 1.05 },
    aggression: 1.02,
    legendAffinity: 1.0,
    youthAffinity: 1.12,
  },
  {
    name: 'Budget Controller',
    description: 'Hunts undervalued role fits and keeps deep capital for late steals.',
    weights: { GK: 1.0, DEF: 1.1, MID: 1.1, FWD: 0.95 },
    aggression: 0.85,
    legendAffinity: 0.9,
    youthAffinity: 1.15,
  },
  {
    name: 'Star Collector',
    description: 'Chases marquee Icons, Gold Elites, and high-profile global forwards.',
    weights: { GK: 0.95, DEF: 0.95, MID: 1.15, FWD: 1.3 },
    aggression: 1.24,
    legendAffinity: 1.35,
    youthAffinity: 1.05,
  },
  {
    name: 'Balanced Manager',
    description: 'Maintains strict spine coverage across every line and bench depth.',
    weights: { GK: 1.05, DEF: 1.05, MID: 1.08, FWD: 1.05 },
    aggression: 1.0,
    legendAffinity: 1.0,
    youthAffinity: 1.05,
  },
  {
    name: 'Budget Strategist',
    description: 'Value-focused buyer maximizing squad depth per million spent.',
    weights: { GK: 1.0, DEF: 1.1, MID: 1.1, FWD: 0.95 },
    aggression: 0.86,
    legendAffinity: 0.92,
    youthAffinity: 1.15,
  },
  {
    name: 'Defensive Specialist',
    description: 'Prioritizes elite centre-backs, full-backs, and commanding keepers.',
    weights: { GK: 1.3, DEF: 1.35, MID: 1.0, FWD: 0.85 },
    aggression: 1.05,
    legendAffinity: 1.05,
    youthAffinity: 1.0,
  },
  {
    name: 'Attacking Specialist',
    description: 'Builds devastating frontlines and creative #10 combinations.',
    weights: { GK: 0.85, DEF: 0.85, MID: 1.15, FWD: 1.38 },
    aggression: 1.2,
    legendAffinity: 1.1,
    youthAffinity: 1.1,
  },
  {
    name: 'Youth Development Manager',
    description: 'Targets high-upside young stars and dynamic pressing profiles.',
    weights: { GK: 0.95, DEF: 1.0, MID: 1.15, FWD: 1.15 },
    aggression: 1.02,
    legendAffinity: 0.72,
    youthAffinity: 1.4,
  },
  {
    name: 'Legendary Squad Builder',
    description: 'Chases World Icons and Legendary greats to anchor the dressing room.',
    weights: { GK: 1.0, DEF: 1.0, MID: 1.1, FWD: 1.15 },
    aggression: 1.15,
    legendAffinity: 1.45,
    youthAffinity: 0.85,
  },
];

export const QUICK_BID_DELTAS = [1, 5, 10, 25, 50] as const;

export function scalePlayerOpeningBid(
  baseAuctionValue: number,
  startingBudget: number,
  floorBid: number,
): number {
  const budgetScale = Math.max(0.35, Math.min(3.0, startingBudget / 750));
  const scaled = Math.round((baseAuctionValue || 20) * 0.35 * budgetScale);
  const maxOpeningCap = Math.round(startingBudget * 0.12);
  return Math.max(Math.max(1, floorBid), Math.min(scaled, maxOpeningCap));
}

export function recommendRoomBudget(params: {
  squadSize: number;
  poolSize: number;
  countdownSeconds: number;
}): { recommended: number; explanation: string } {
  const squad = Math.max(11, params.squadSize || 15);
  const basePerSlot = 48;
  const scarcityBonus = params.poolSize < squad * 3 ? 60 : 0;
  const raw = Math.round((squad * basePerSlot + scarcityBonus) / 25) * 25;
  const recommended = Math.max(300, Math.min(2000, raw));
  return {
    recommended,
    explanation: `AI suggests €${recommended}M for a ${squad}-player squad across ${params.poolSize} pool lots (~€${Math.round(recommended / squad)}M avg per signing${scarcityBonus ? ', +scarcity buffer for tight pool' : ''}).`,
  };
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  starting_budget: 750,
  squad_size: 15,
  starting_bid: 8,
  bid_increment: 1,
  countdown_seconds: 22,
  min_gk: 1,
  min_def: 4,
  min_mid: 3,
  min_fwd: 3,
  allowed_leagues: [],
  allowed_categories: [],
  player_pool_size: 45,
  legendary_enabled: true,
  active_enabled: true,
  pool_mode: 'classic_random',
  pool_mix: { legends_pct: 50, active_pct: 50 },
  round_mode: 'mixed',
  custom_pool: {
    positions: [],
    talent_tier: 'all',
    era_filter: 'all',
    nationalities: [],
    league_ids: [],
    club_ids: [],
    include_legends: true,
    include_active: true,
  },
  budget_mode: 'preset',
  random_budget_min: 550,
  random_budget_max: 950,
  participating_clubs: [],
  ai_personalities: [],
};
