import { FORMATIONS } from '@/lib/constants';
import type { Player, Position } from '@/types/football';

export interface ParsedScoutQuery {
  position?: Position;
  era?: 'active' | 'retired' | 'all';
  maxBudget?: number;
  ageBand?: 'u23' | 'prime' | 'veteran';
  nationalityKeyword?: string;
  leagueKeyword?: string;
  clubKeyword?: string;
  roleKeywords: string[];
  raw: string;
}

export interface ScoutMatch {
  player: Player;
  why_matched: string;
  data_confidence: 'High' | 'Medium';
  fits_budget: boolean;
}

export interface ScoutingReport {
  player_id: string;
  player_name: string;
  position: Position;
  secondary_positions: string[];
  strengths: string[];
  limitations: string[];
  position_suitability: string[];
  tactical_roles: string[];
  data_confidence: 'High' | 'Medium';
  verified_evidence: string[];
}

export interface LiveAuctionAdvice {
  verdict: 'Strong Value' | 'Fair Target' | 'Caution — Expensive' | 'Pass Recommended';
  price_assessment: string;
  squad_need_assessment: string;
  budget_impact: string;
  remaining_slots_safe_max: number;
  alternatives: {
    id: string;
    common_name: string;
    position: Position;
    club_name: string;
    base_auction_value: number;
    reason: string;
  }[];
  data_source_note: string;
}

export interface SquadArchitectPlan {
  recommended_formation: string;
  starters: { slot_label: string; role: Position; player: Player | null }[];
  bench: Player[];
  unassigned_slots: number;
  explanation: string;
}

const KNOWN_COUNTRIES = [
  'argentina',
  'brazil',
  'france',
  'england',
  'spain',
  'germany',
  'italy',
  'portugal',
  'netherlands',
  'belgium',
  'croatia',
  'norway',
  'uruguay',
  'colombia',
  'india',
  'japan',
  'egypt',
  'morocco',
  'nigeria',
  'usa',
  'mexico',
];

const KNOWN_LEAGUES = [
  { kw: 'premier league', id: 'premier-league' },
  { kw: 'epl', id: 'premier-league' },
  { kw: 'la liga', id: 'la-liga' },
  { kw: 'serie a', id: 'serie-a' },
  { kw: 'bundesliga', id: 'bundesliga' },
  { kw: 'ligue 1', id: 'ligue-1' },
  { kw: 'mls', id: 'mls' },
  { kw: 'isl', id: 'isl' },
  { kw: 'brasileirao', id: 'brasileirao' },
  { kw: 'eredivisie', id: 'eredivisie' },
  { kw: 'primeira liga', id: 'primeira-liga' },
];

export function parseNaturalLanguageFootballQuery(query: string, remainingBudget?: number): ParsedScoutQuery {
  const q = query.trim().toLowerCase();
  const roleKeywords: string[] = [];

  let position: Position | undefined;
  if (/\b(gks?|goalkeepers?|keepers?)\b/.test(q)) position = 'GK';
  else if (/\b(defs?|defenders?|centre backs?|center backs?|cbs?|fullbacks?|rbs?|lbs?|wingbacks?)\b/.test(q)) position = 'DEF';
  else if (/\b(mids?|midfielders?|playmakers?|cdms?|cams?|cms?|box to box)\b/.test(q)) position = 'MID';
  else if (/\b(fwds?|forwards?|strikers?|wingers?|left wingers?|right wingers?|lws?|rws?|sts?|cfs?|attackers?)\b/.test(q)) position = 'FWD';

  if (/\b(left winger|lw|left)\b/.test(q)) roleKeywords.push('Left', 'Winger');
  if (/\b(right winger|rw|right)\b/.test(q)) roleKeywords.push('Right', 'Winger');
  if (/\b(striker|finisher|poacher|9)\b/.test(q)) roleKeywords.push('Striker', 'Finisher');
  if (/\b(playmaker|creator|vision|pass)\b/.test(q)) roleKeywords.push('Playmaker');
  if (/\b(anchor|sweeper|tackl|press)\b/.test(q)) roleKeywords.push('Ball Winner', 'Press');

  let era: 'active' | 'retired' | 'all' = 'all';
  if (/\b(active|current|present|modern)\b/.test(q)) era = 'active';
  else if (/\b(legend|retired|icon|classic|historical)\b/.test(q)) era = 'retired';

  let ageBand: 'u23' | 'prime' | 'veteran' | undefined;
  if (/\b(young|u23|wonderkid|prospect|teen)\b/.test(q)) ageBand = 'u23';
  else if (/\b(prime|peak)\b/.test(q)) ageBand = 'prime';
  else if (/\b(experienced|veteran)\b/.test(q)) ageBand = 'veteran';

  let maxBudget: number | undefined;
  const underBudgetMatch = q.match(/(?:under|below|max|<=?)\s*€?\s*(\d{1,4})\s*m?/i);
  if (underBudgetMatch) {
    maxBudget = Number(underBudgetMatch[1]);
  } else if (/\b(remaining budget|my budget|within budget|affordable)\b/.test(q) && typeof remainingBudget === 'number') {
    maxBudget = Math.max(1, remainingBudget);
  }

  const nationalityKeyword = KNOWN_COUNTRIES.find((c) => q.includes(c));
  const leagueMatch = KNOWN_LEAGUES.find((l) => q.includes(l.kw));

  return {
    position,
    era,
    maxBudget,
    ageBand,
    nationalityKeyword,
    leagueKeyword: leagueMatch?.id,
    roleKeywords,
    raw: query,
  };
}

export function scoutPlayersDeterministic(params: {
  players: Player[];
  query?: string;
  filters?: {
    position?: Position | 'ALL';
    era?: 'active' | 'retired' | 'all';
    maxBudget?: number;
    nationality?: string;
    leagueId?: string;
    ageBand?: 'u23' | 'prime' | 'veteran' | 'all';
  };
  remainingBudget?: number;
  ownedIds?: Set<string>;
  limit?: number;
}): { parsed: ParsedScoutQuery; matches: ScoutMatch[] } {
  const { players, query = '', filters, remainingBudget, ownedIds = new Set(), limit = 16 } = params;
  const parsed = parseNaturalLanguageFootballQuery(query, remainingBudget);

  const pos = filters?.position && filters.position !== 'ALL' ? filters.position : parsed.position;
  const era = filters?.era && filters.era !== 'all' ? filters.era : parsed.era;
  const maxBudget = filters?.maxBudget ?? parsed.maxBudget;
  const nat = filters?.nationality || parsed.nationalityKeyword;
  const league = filters?.leagueId && filters.leagueId !== 'ALL' ? filters.leagueId : parsed.leagueKeyword;
  const ageBand = filters?.ageBand && filters.ageBand !== 'all' ? filters.ageBand : parsed.ageBand;

  const filtered = players.filter((p) => {
    if (ownedIds.has(p.id)) return false;
    if (pos && p.position !== pos) return false;
    if (era === 'active' && p.is_retired) return false;
    if (era === 'retired' && !p.is_retired) return false;
    if (typeof maxBudget === 'number' && p.base_auction_value > maxBudget) return false;
    if (nat && !p.nationality.toLowerCase().includes(nat.toLowerCase())) return false;
    if (league && p.league_id !== league) return false;
    if (ageBand === 'u23' && (p.is_retired || !p.age || p.age > 23)) return false;
    if (ageBand === 'prime' && (p.is_retired || !p.age || p.age < 24 || p.age > 29)) return false;
    if (ageBand === 'veteran' && (p.is_retired || !p.age || p.age < 30)) return false;
    return true;
  });

  // Prioritize role keyword matches and verified attributes (zero synthetic OVR)
  const scored = filtered.map((p) => {
    const tagsText = `${p.attributes.tactical_role ?? ''} ${(p.attributes.playstyle_tags ?? []).join(' ')} ${p.secondary_positions.join(' ')} ${p.career_info ?? ''} ${p.common_name}`.toLowerCase();
    let hits = 0;
    for (const kw of parsed.roleKeywords) {
      if (tagsText.includes(kw.toLowerCase())) hits += 1;
    }
    const cleanWords = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['find', 'active', 'under', 'remaining', 'budget', 'players', 'with', 'that'].includes(w));
    for (const w of cleanWords) {
      if (tagsText.includes(w)) hits += 1;
    }
    return { p, hits };
  });

  scored.sort((a, b) => b.hits - a.hits || b.p.base_auction_value - a.p.base_auction_value);

  const matches: ScoutMatch[] = scored.slice(0, limit).map(({ p, hits }) => {
    const hasRichMeta = Boolean(p.career_info && p.birth_year && p.attributes.playstyle_tags?.length);
    const fitsBudget = typeof remainingBudget === 'number' ? p.base_auction_value <= remainingBudget : true;
    const roleLabel = p.attributes.tactical_role || p.position;
    const whyParts = [
      `${p.is_retired ? 'Verified Legend' : 'Active Pro'} (${p.position} · ${roleLabel})`,
      `${p.club_name} · ${p.nationality}`,
      `Base ref €${p.base_auction_value}M`,
    ];
    if (hits > 0) whyParts.push(`Matches ${hits} search trait(s)`);
    return {
      player: p,
      why_matched: whyParts.join(' · '),
      data_confidence: hasRichMeta ? 'High' : 'Medium',
      fits_budget: fitsBudget,
    };
  });

  return { parsed, matches };
}

export function generateScoutingReportDeterministic(player: Player): ScoutingReport {
  const tags = player.attributes.playstyle_tags ?? [];
  const role = player.attributes.tactical_role ?? `${player.position} Specialist`;

  const strengths: string[] = [];
  if (tags.length > 0) {
    strengths.push(`Verified tactical profile: ${tags.join(', ')}.`);
  }
  strengths.push(`Natural ${player.position} (${role}) with ${player.preferred_foot ?? 'Right'}-footed distribution.`);
  if (player.secondary_positions.length > 0) {
    strengths.push(`Multi-role adaptability across ${player.secondary_positions.join(', ')}.`);
  }
  if (player.attributes.honors_context) {
    strengths.push(`Verified career honours context: ${player.attributes.honors_context}.`);
  }

  const limitations: string[] = [];
  if (player.secondary_positions.length === 0) {
    limitations.push(`Specialist ${player.position} profile with limited verified secondary-position flexibility.`);
  }
  if (player.base_auction_value >= 75) {
    limitations.push(`High baseline valuation (€${player.base_auction_value}M) may strain balanced squad budgets.`);
  }
  if (!player.attributes.goals && !player.attributes.appearances) {
    limitations.push('Match-by-match granular stat totals are summarized as career context rather than full season splits.');
  }

  const suitability: string[] = [];
  for (const [fKey, fDef] of Object.entries(FORMATIONS)) {
    const hasSlot = fDef.slots.some(
      (s) => s.role === player.position || player.secondary_positions.includes(s.label),
    );
    if (hasSlot) suitability.push(`${fKey} (${fDef.name})`);
  }

  const evidence: string[] = [
    `Source: ${player.data_source}`,
    `Career status: ${player.is_retired ? 'Retired Legend' : 'Active Professional'}${player.birth_year ? ` (b. ${player.birth_year})` : ''}`,
    `Club & League context: ${player.club_name} (${player.league_name})`,
  ];
  if (player.attributes.appearances !== undefined) evidence.push(`Verified appearances ref: ${player.attributes.appearances}`);
  if (player.attributes.goals !== undefined) evidence.push(`Verified goals ref: ${player.attributes.goals}`);

  const data_confidence: 'High' | 'Medium' =
    player.career_info && player.birth_year && tags.length > 0 ? 'High' : 'Medium';

  return {
    player_id: player.id,
    player_name: player.common_name,
    position: player.position,
    secondary_positions: player.secondary_positions,
    strengths,
    limitations,
    position_suitability: suitability.slice(0, 4),
    tactical_roles: [role, ...tags].slice(0, 4),
    data_confidence,
    verified_evidence: evidence,
  };
}

export function architectSquadFromOwned(ownedPlayers: Player[], requestedFormation?: string): SquadArchitectPlan {
  if (ownedPlayers.length === 0) {
    return {
      recommended_formation: requestedFormation ?? '4-3-3',
      starters: [],
      bench: [],
      unassigned_slots: 11,
      explanation: 'Your club has no signed players yet. Win players in a live auction room to construct your XI.',
    };
  }

  const byPos: Record<Position, Player[]> = {
    GK: ownedPlayers.filter((p) => p.position === 'GK'),
    DEF: ownedPlayers.filter((p) => p.position === 'DEF'),
    MID: ownedPlayers.filter((p) => p.position === 'MID'),
    FWD: ownedPlayers.filter((p) => p.position === 'FWD'),
  };

  let chosenKey = requestedFormation && FORMATIONS[requestedFormation] ? requestedFormation : '4-3-3';
  if (!requestedFormation) {
    let bestDeficit = 99;
    for (const [k, def] of Object.entries(FORMATIONS)) {
      const req: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
      for (const s of def.slots) req[s.role] += 1;
      const deficit = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).reduce(
        (sum, pos) => sum + Math.max(0, req[pos] - byPos[pos].length),
        0,
      );
      if (deficit < bestDeficit) {
        bestDeficit = deficit;
        chosenKey = k;
      }
    }
  }

  const formDef = FORMATIONS[chosenKey] ?? FORMATIONS['4-3-3'];
  const used = new Set<string>();
  const starters: { slot_label: string; role: Position; player: Player | null }[] = [];

  for (const slot of formDef.slots) {
    const exactMatch = ownedPlayers.find((p) => !used.has(p.id) && p.position === slot.role);
    const secondaryMatch =
      exactMatch ??
      ownedPlayers.find((p) => !used.has(p.id) && p.secondary_positions.includes(slot.role));
    const chosen = secondaryMatch ?? null;
    if (chosen) used.add(chosen.id);
    starters.push({ slot_label: slot.label, role: slot.role, player: chosen });
  }

  const bench = ownedPlayers.filter((p) => !used.has(p.id));
  const unassigned = starters.filter((s) => !s.player).length;

  return {
    recommended_formation: chosenKey,
    starters,
    bench,
    unassigned_slots: unassigned,
    explanation:
      unassigned === 0
        ? `All 11 ${chosenKey} roles filled strictly using your ${ownedPlayers.length} owned club players, with ${bench.length} substitute(s).`
        : `${chosenKey} fills ${11 - unassigned}/11 starter roles using your ${ownedPlayers.length} owned signings; ${unassigned} slot(s) still await auction signings.`,
  };
}

export function evaluateLiveAuctionAdvice(params: {
  currentPlayer: Player;
  currentBid: number;
  nextValidBid: number;
  budgetRemaining: number;
  squadCount: number;
  squadCap: number;
  ownedPlayers: Player[];
  poolCandidates: Player[];
  reservePerRemainingSlot?: number;
}): LiveAuctionAdvice {
  const {
    currentPlayer,
    currentBid,
    nextValidBid,
    budgetRemaining,
    squadCount,
    squadCap,
    ownedPlayers,
    poolCandidates,
    reservePerRemainingSlot = 8,
  } = params;

  const remainingSlotsAfter = Math.max(0, squadCap - squadCount - 1);
  const safeMax = Math.max(0, budgetRemaining - remainingSlotsAfter * reservePerRemainingSlot);
  const base = Math.max(1, currentPlayer.base_auction_value);
  const ratio = nextValidBid / base;

  const posCount = ownedPlayers.filter((p) => p.position === currentPlayer.position).length;
  const targetMin: Record<Position, number> = { GK: 1, DEF: 4, MID: 3, FWD: 3 };
  const needed = posCount < targetMin[currentPlayer.position];

  let verdict: LiveAuctionAdvice['verdict'] = 'Fair Target';
  if (nextValidBid > budgetRemaining || nextValidBid > safeMax + reservePerRemainingSlot) {
    verdict = 'Pass Recommended';
  } else if (ratio <= 1.05 && needed) {
    verdict = 'Strong Value';
  } else if (ratio > 1.65) {
    verdict = 'Caution — Expensive';
  }

  const price_assessment =
    ratio <= 1.05
      ? `Next bid (€${nextValidBid}M) is right around reference auction value (€${base}M).`
      : ratio <= 1.5
        ? `Next bid (€${nextValidBid}M) is ${(ratio * 100 - 100).toFixed(0)}% above reference value (€${base}M) — active competition.`
        : `Next bid (€${nextValidBid}M) is ${ratio.toFixed(1)}x reference value (€${base}M); consider budget discipline.`;

  const squad_need_assessment = needed
    ? `Fills key ${currentPlayer.position} priority (${posCount}/${targetMin[currentPlayer.position]} minimum filled).`
    : `You already hold ${posCount} ${currentPlayer.position}(s); adds depth rather than filling an empty starter slot.`;

  const budget_impact =
    nextValidBid > budgetRemaining
      ? `Exceeds remaining €${budgetRemaining}M budget.`
      : `Leaves €${budgetRemaining - nextValidBid}M for ${remainingSlotsAfter} remaining slot(s) (recommended safe max: €${safeMax}M).`;

  const ownedSet = new Set(ownedPlayers.map((p) => p.id));
  const alternatives = poolCandidates
    .filter(
      (p) =>
        p.id !== currentPlayer.id &&
        !ownedSet.has(p.id) &&
        p.position === currentPlayer.position &&
        p.base_auction_value <= Math.max(15, safeMax),
    )
    .sort((a, b) => b.base_auction_value - a.base_auction_value)
    .slice(0, 3)
    .map((p) => ({
      id: p.id,
      common_name: p.common_name,
      position: p.position,
      club_name: p.club_name,
      base_auction_value: p.base_auction_value,
      reason: `${p.position} · ${p.attributes.tactical_role ?? p.card_category} (${p.nationality})`,
    }));

  return {
    verdict,
    price_assessment,
    squad_need_assessment,
    budget_impact,
    remaining_slots_safe_max: safeMax,
    alternatives,
    data_source_note: `Evaluated deterministically in base EUR using verified ${currentPlayer.data_source} profile. Never auto-bids.`,
  };
}
