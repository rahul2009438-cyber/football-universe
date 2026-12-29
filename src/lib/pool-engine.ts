import { POOL_MODE_META } from '@/lib/constants';
import type { CustomPoolFilters, Player, PoolMode, PoolRoundMode, Position, RoomConfig } from '@/types/football';

export interface PoolBuildResult {
  poolMode: PoolMode;
  roundMode: PoolRoundMode;
  eligibleTotal: number;
  eligibleLegends: number;
  eligibleActive: number;
  selectedCount: number;
  queueIds: string[];
  previewPlayers: Player[];
  byPosition: Record<Position, number>;
  breakdown: { legendsCount: number; activeCount: number };
  explanation: string;
  insufficientTargetNote: string | null;
}

function shuffleArr<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function balanceByPositions(candidates: Player[], targetCount: number): Player[] {
  const unique = new Map<string, Player>();
  for (const p of candidates) {
    if (!unique.has(p.id)) unique.set(p.id, p);
  }
  const pool = [...unique.values()];
  if (pool.length <= targetCount) return pool;

  const gks = pool.filter((p) => p.position === 'GK').slice(0, Math.max(3, Math.floor(targetCount * 0.14)));
  const defs = pool.filter((p) => p.position === 'DEF').slice(0, Math.max(5, Math.floor(targetCount * 0.30)));
  const mids = pool.filter((p) => p.position === 'MID').slice(0, Math.max(5, Math.floor(targetCount * 0.30)));
  const fwds = pool.filter((p) => p.position === 'FWD').slice(0, Math.max(5, Math.floor(targetCount * 0.26)));

  const seen = new Set<string>();
  const picked: Player[] = [];
  for (const p of [...gks, ...defs, ...mids, ...fwds, ...pool]) {
    if (picked.length >= targetCount) break;
    if (!seen.has(p.id)) {
      seen.add(p.id);
      picked.push(p);
    }
  }
  return picked;
}

function applyCustomFilters(players: Player[], cfg: Partial<RoomConfig>, custom: CustomPoolFilters): Player[] {
  let list = [...players];
  const allowedLeagues = custom.league_ids?.length ? custom.league_ids : cfg.allowed_leagues ?? [];
  const allowedCats = cfg.allowed_categories ?? [];

  if (allowedLeagues.length > 0) {
    const set = new Set(allowedLeagues);
    list = list.filter((p) => p.league_id && set.has(p.league_id));
  }
  if (allowedCats.length > 0) {
    const set = new Set(allowedCats);
    list = list.filter((p) => set.has(p.card_category));
  }
  if (custom.positions && custom.positions.length > 0) {
    const posSet = new Set(custom.positions);
    list = list.filter((p) => posSet.has(p.position));
  }
  if (custom.nationalities && custom.nationalities.length > 0) {
    const natSet = new Set(custom.nationalities.map((n) => n.toLowerCase()));
    list = list.filter(
      (p) => natSet.has(p.nationality.toLowerCase()) || natSet.has(p.nationality_code.toLowerCase()),
    );
  }
  if (custom.club_ids && custom.club_ids.length > 0) {
    const clubSet = new Set(custom.club_ids);
    list = list.filter((p) => p.club_id && clubSet.has(p.club_id));
  }
  if (custom.era_filter && custom.era_filter !== 'all') {
    list = list.filter((p) => p.era === custom.era_filter);
  }
  if (custom.include_legends === false && custom.include_active !== false) {
    list = list.filter((p) => !p.is_retired);
  } else if (custom.include_active === false && custom.include_legends !== false) {
    list = list.filter((p) => p.is_retired);
  }

  if (custom.talent_tier === 'young') {
    list = list.filter((p) => !p.is_retired && ((p.age !== null && p.age <= 25) || (p.birth_year !== null && p.birth_year >= 2001)));
  } else if (custom.talent_tier === 'experienced') {
    list = list.filter((p) => p.is_retired || (p.age !== null && p.age >= 29) || (p.birth_year !== null && p.birth_year <= 1997));
  }

  return list;
}

export function buildAuctionPlayerPool(allPlayers: Player[], rawConfig: Partial<RoomConfig>): PoolBuildResult {
  const poolMode: PoolMode =
    rawConfig.pool_mode ??
    (rawConfig.legendary_enabled && rawConfig.active_enabled === false
      ? 'legends_only'
      : rawConfig.active_enabled && rawConfig.legendary_enabled === false
        ? 'present_stars'
        : 'classic_random');
  const roundMode: PoolRoundMode = rawConfig.round_mode ?? 'mixed';
  const targetSize = Math.max(15, Math.min(120, Number(rawConfig.player_pool_size ?? 45)));
  const custom = rawConfig.custom_pool ?? {};

  // Always apply league & category constraints unless custom overrides
  const baseAllowedLeagues = rawConfig.allowed_leagues ?? [];
  const baseAllowedCats = rawConfig.allowed_categories ?? [];
  let scoped = [...allPlayers];
  if (poolMode !== 'custom') {
    if (baseAllowedLeagues.length > 0) {
      const s = new Set(baseAllowedLeagues);
      scoped = scoped.filter((p) => p.league_id && s.has(p.league_id));
    }
    if (baseAllowedCats.length > 0) {
      const s = new Set(baseAllowedCats);
      scoped = scoped.filter((p) => s.has(p.card_category));
    }
  }

  let eligible: Player[] = [];
  let selected: Player[] = [];
  let insufficientTargetNote: string | null = null;

  if (poolMode === 'legends_only') {
    eligible = scoped.filter((p) => p.is_retired === true);
    // Prioritize verified Iconic / Legendary figures cleanly without fabricating scores, then shuffle inside tiers
    const tierIcons = shuffleArr(eligible.filter((p) => p.card_category === 'Icon'));
    const tierLegends = shuffleArr(eligible.filter((p) => p.card_category === 'Legendary'));
    const tierRest = shuffleArr(eligible.filter((p) => p.card_category !== 'Icon' && p.card_category !== 'Legendary'));
    selected = balanceByPositions([...tierIcons, ...tierLegends, ...tierRest], targetSize);
  } else if (poolMode === 'present_stars') {
    eligible = scoped.filter((p) => p.is_retired === false);
    // Prioritize verified active Elite/Special/All-Star records by verified market value + mild shuffle
    const sorted = [...eligible].sort(
      (a, b) => b.base_auction_value - a.base_auction_value + (Math.random() * 14 - 7),
    );
    selected = balanceByPositions(sorted, targetSize);
  } else if (poolMode === 'mixed_universe') {
    eligible = scoped;
    const legsPct = Math.max(0, Math.min(100, rawConfig.pool_mix?.legends_pct ?? 50));
    const legendsAvail = shuffleArr(eligible.filter((p) => p.is_retired));
    const activeAvail = shuffleArr(eligible.filter((p) => !p.is_retired));

    const wantLegends = Math.round((targetSize * legsPct) / 100);
    const wantActive = targetSize - wantLegends;

    const pickedLegends = balanceByPositions(legendsAvail, Math.min(legendsAvail.length, wantLegends));
    const pickedActive = balanceByPositions(activeAvail, Math.min(activeAvail.length, wantActive));

    const combined = new Map<string, Player>();
    for (const p of [...pickedLegends, ...pickedActive]) combined.set(p.id, p);

    if (combined.size < targetSize && eligible.length > combined.size) {
      insufficientTargetNote = `Target ${legsPct}% Legends / ${100 - legsPct}% Active adjusted where one eligible pool had fewer matching players; filled remaining slots from available verified pool.`;
      for (const p of shuffleArr(eligible)) {
        if (combined.size >= targetSize) break;
        combined.set(p.id, p);
      }
    }
    selected = [...combined.values()];
  } else if (poolMode === 'custom') {
    eligible = applyCustomFilters(allPlayers, rawConfig, custom);
    selected = balanceByPositions(shuffleArr(eligible), targetSize);
  } else {
    // Classic Random respecting legacy checkboxes if configured
    if (rawConfig.legendary_enabled === true && rawConfig.active_enabled === false) {
      eligible = scoped.filter((p) => p.is_retired);
    } else if (rawConfig.active_enabled === true && rawConfig.legendary_enabled === false) {
      eligible = scoped.filter((p) => !p.is_retired);
    } else {
      eligible = scoped;
    }
    selected = balanceByPositions(shuffleArr(eligible), targetSize);
  }

  if (selected.length < targetSize) {
    insufficientTargetNote =
      insufficientTargetNote ??
      `Eligible pool contains ${eligible.length} matching verified player(s), below requested ${targetSize} lots.`;
  }

  // Ordering: Mixed shuffled vs Position-Based Auction Rounds (GK -> DEF -> MID -> FWD)
  const ordered =
    roundMode === 'positional_rounds'
      ? [
          ...shuffleArr(selected.filter((p) => p.position === 'GK')),
          ...shuffleArr(selected.filter((p) => p.position === 'DEF')),
          ...shuffleArr(selected.filter((p) => p.position === 'MID')),
          ...shuffleArr(selected.filter((p) => p.position === 'FWD')),
        ]
      : shuffleArr(selected);

  // Final uniqueness check
  const seenIds = new Set<string>();
  const finalPlayers: Player[] = [];
  for (const p of ordered) {
    if (!seenIds.has(p.id)) {
      seenIds.add(p.id);
      finalPlayers.push(p);
    }
  }

  const byPosition: Record<Position, number> = {
    GK: finalPlayers.filter((p) => p.position === 'GK').length,
    DEF: finalPlayers.filter((p) => p.position === 'DEF').length,
    MID: finalPlayers.filter((p) => p.position === 'MID').length,
    FWD: finalPlayers.filter((p) => p.position === 'FWD').length,
  };

  const legendsCount = finalPlayers.filter((p) => p.is_retired).length;
  const activeCount = finalPlayers.filter((p) => !p.is_retired).length;
  const meta = POOL_MODE_META[poolMode];
  const roundDesc =
    roundMode === 'positional_rounds'
      ? 'Ordered in Position Rounds (GK → DEF → MID → FWD).'
      : 'Randomized across positions with balanced positional coverage.';

  return {
    poolMode,
    roundMode,
    eligibleTotal: eligible.length,
    eligibleLegends: eligible.filter((p) => p.is_retired).length,
    eligibleActive: eligible.filter((p) => !p.is_retired).length,
    selectedCount: finalPlayers.length,
    queueIds: finalPlayers.map((p) => p.id),
    previewPlayers: finalPlayers,
    byPosition,
    breakdown: { legendsCount, activeCount },
    explanation: `${meta.label}: ${eligible.length} eligible verified player(s). Sampled ${finalPlayers.length} unique lot(s) (${legendsCount} Legends, ${activeCount} Active Stars). ${roundDesc}`,
    insufficientTargetNote,
  };
}
