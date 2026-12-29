import type { Player, Position, SquadChemistrySummary } from '@/types/football';

const FORMATION_TARGETS: Record<string, Record<Position, number>> = {
  '4-3-3': { GK: 1, DEF: 4, MID: 3, FWD: 3 },
  '4-2-3-1': { GK: 1, DEF: 4, MID: 5, FWD: 1 },
  '4-4-2': { GK: 1, DEF: 4, MID: 4, FWD: 2 },
  '3-5-2': { GK: 1, DEF: 3, MID: 5, FWD: 2 },
  '4-1-2-1-2': { GK: 1, DEF: 4, MID: 4, FWD: 2 },
};

export interface ChemistryDiagnosticBundle extends SquadChemistrySummary {
  totalLinks: number;
  positionCoverageRatio: number;
  allLinks: { type: 'club' | 'league' | 'nationality'; label: string; count: number; players: string[] }[];
  benchOptimization: { role: string; playerId: string; playerName: string; reason: string }[];
}

/**
 * Computes strictly explainable squad compatibility links from verified database fields
 * (shared club, shared league, shared nationality, and formation position fit).
 * Zero invented player OVR or opaque team ratings.
 */
export function computeExplainableChemistry(players: Player[], formation = '4-3-3'): ChemistryDiagnosticBundle {
  const unique = [...new Map(players.map((p) => [p.id, p])).values()];
  if (unique.length === 0) {
    return {
      nationality_links: [],
      league_links: [],
      club_links: [],
      positional_fit_summary: '0/11 Starting XI role slots covered.',
      formula_explanation:
        'Compatibility counts verified shared Club, League, and Nationality links across your purchased players plus exact Starting XI position coverage.',
      totalLinks: 0,
      positionCoverageRatio: 0,
      allLinks: [],
      benchOptimization: [],
    };
  }

  const byClub = new Map<string, string[]>();
  const byLeague = new Map<string, string[]>();
  const byNation = new Map<string, string[]>();

  for (const p of unique) {
    if (p.club_name && p.club_name !== 'Free Agent' && p.club_name !== 'International') {
      byClub.set(p.club_name, [...(byClub.get(p.club_name) ?? []), p.common_name]);
    }
    if (p.league_name && p.league_name !== 'Other') {
      byLeague.set(p.league_name, [...(byLeague.get(p.league_name) ?? []), p.common_name]);
    }
    if (p.nationality) {
      byNation.set(p.nationality, [...(byNation.get(p.nationality) ?? []), p.common_name]);
    }
  }

  const club_links = [...byClub.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([label, list]) => ({ label, count: list.length, players: list }))
    .sort((a, b) => b.count - a.count);

  const league_links = [...byLeague.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([label, list]) => ({ label, count: list.length, players: list }))
    .sort((a, b) => b.count - a.count);

  const nationality_links = [...byNation.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([label, list]) => ({ label, count: list.length, players: list }))
    .sort((a, b) => b.count - a.count);

  const targets = FORMATION_TARGETS[formation] ?? FORMATION_TARGETS['4-3-3'];
  const counts: Record<Position, number> = {
    GK: unique.filter((p) => p.position === 'GK').length,
    DEF: unique.filter((p) => p.position === 'DEF').length,
    MID: unique.filter((p) => p.position === 'MID').length,
    FWD: unique.filter((p) => p.position === 'FWD').length,
  };

  let coveredSlots = 0;
  (['GK', 'DEF', 'MID', 'FWD'] as Position[]).forEach((pos) => {
    coveredSlots += Math.min(counts[pos], targets[pos]);
  });
  const positionCoverageRatio = Math.round((coveredSlots / 11) * 100);

  const benchOptimization: { role: string; playerId: string; playerName: string; reason: string }[] = [];
  (['GK', 'DEF', 'MID', 'FWD'] as Position[]).forEach((pos) => {
    const group = unique.filter((p) => p.position === pos);
    const starterNeed = targets[pos];
    if (group.length > starterNeed) {
      const reserves = group.slice(starterNeed);
      for (const res of reserves.slice(0, 2)) {
        const subRoles = res.secondary_positions?.length ? ` (${res.secondary_positions.join('/')})` : '';
        benchOptimization.push({
          role: `${pos} Impact Sub`,
          playerId: res.id,
          playerName: res.common_name,
          reason: `Covers ${pos}${subRoles} depth for ${formation} (${res.preferred_foot ?? 'balanced'} foot).`,
        });
      }
    }
  });

  const clubPairCount = club_links.reduce((s, l) => s + (l.count * (l.count - 1)) / 2, 0);
  const leaguePairCount = league_links.reduce((s, l) => s + (l.count * (l.count - 1)) / 2, 0);
  const natPairCount = nationality_links.reduce((s, l) => s + (l.count * (l.count - 1)) / 2, 0);

  const allLinks = [
    ...club_links.map((l) => ({ type: 'club' as const, ...l })),
    ...league_links.map((l) => ({ type: 'league' as const, ...l })),
    ...nationality_links.map((l) => ({ type: 'nationality' as const, ...l })),
  ].sort((a, b) => b.count - a.count);

  return {
    nationality_links,
    league_links,
    club_links,
    positional_fit_summary: `${coveredSlots}/11 Starting XI role slots covered for ${formation} (${positionCoverageRatio}%).`,
    formula_explanation: `Verified metadata links: ${clubPairCount} same-club pair(s), ${leaguePairCount} same-league pair(s), ${natPairCount} same-nationality pair(s), plus ${coveredSlots}/11 Starting XI role fit.`,
    totalLinks: clubPairCount + leaguePairCount + natPairCount,
    positionCoverageRatio,
    allLinks,
    benchOptimization,
  };
}
