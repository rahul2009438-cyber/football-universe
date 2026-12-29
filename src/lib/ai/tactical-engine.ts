import { computeExplainableChemistry } from '@/lib/ai/chemistry-engine';
import { FORMATIONS } from '@/lib/constants';
import type { Player, Position, RankingEntry, RoomConfig, RoomParticipant, SquadAnalysisReport } from '@/types/football';

type Grade = 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak';

function gradeFromScore(score: number): Grade {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Strong';
  if (score >= 55) return 'Balanced';
  if (score >= 38) return 'Average';
  return 'Weak';
}

function scoreLineStrength(players: Player[], idealMin: number, eliteBoostCategories: string[]): { score: number; reason: string } {
  if (players.length === 0) {
    return { score: 15, reason: 'No specialist players acquired in this department yet.' };
  }
  const coverageRatio = Math.min(1.15, players.length / Math.max(1, idealMin));
  const avgVal = players.reduce((s, p) => s + p.base_auction_value, 0) / players.length;
  const marqueeCount = players.filter((p) => eliteBoostCategories.includes(p.card_category)).length;
  const raw = Math.round(coverageRatio * 48 + Math.min(35, avgVal * 0.38) + Math.min(17, marqueeCount * 6));
  const score = Math.max(15, Math.min(98, raw));
  const names = players
    .slice(0, 3)
    .map((p) => p.common_name)
    .join(', ');
  const tags = [...new Set(players.flatMap((p) => p.attributes.playstyle_tags ?? []))].slice(0, 3).join(', ');
  const reason = `${players.length} specialist(s) (${names}${players.length > 3 ? ` +${players.length - 3}` : ''}) bringing ${tags || 'balanced tactical profiles'}.`;
  return { score, reason };
}

export function analyzeSquadDeterministic(params: {
  squadPlayers: Player[];
  formation: string;
  tacticalStyle: string;
  budgetRemaining: number;
  budgetStarting: number;
  totalSpent: number;
  availablePool?: Player[];
  targetSquadSize?: number;
}): SquadAnalysisReport {
  const {
    squadPlayers,
    formation,
    tacticalStyle,
    budgetRemaining,
    budgetStarting,
    totalSpent,
    availablePool = [],
    targetSquadSize = 15,
  } = params;

  const byPos: Record<Position, Player[]> = {
    GK: squadPlayers.filter((p) => p.position === 'GK'),
    DEF: squadPlayers.filter((p) => p.position === 'DEF'),
    MID: squadPlayers.filter((p) => p.position === 'MID'),
    FWD: squadPlayers.filter((p) => p.position === 'FWD'),
  };

  const formDef = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const needByPos: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const s of formDef.slots) needByPos[s.role] += 1;

  const marquee = ['Icon', 'Legendary', 'Gold Elite'];
  const atk = scoreLineStrength(byPos.FWD, needByPos.FWD, marquee);
  const mid = scoreLineStrength(byPos.MID, needByPos.MID, marquee);
  const def = scoreLineStrength(byPos.DEF, needByPos.DEF, marquee);
  const gk = scoreLineStrength(byPos.GK, 1, marquee);

  const benchCount = Math.max(0, squadPlayers.length - 11);
  const benchPositionsPresent = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).filter(
    (pos) => byPos[pos].length > needByPos[pos],
  );
  const benchScore = Math.min(95, 20 + benchCount * 14 + benchPositionsPresent.length * 8);

  const missingPositions: string[] = [];
  const weakPositions: string[] = [];
  (['GK', 'DEF', 'MID', 'FWD'] as Position[]).forEach((pos) => {
    if (byPos[pos].length < needByPos[pos]) {
      missingPositions.push(`${pos} (have ${byPos[pos].length}, ${formation} needs ${needByPos[pos]})`);
    } else if (byPos[pos].length === needByPos[pos] && pos !== 'GK') {
      weakPositions.push(`${pos} lacks rotational bench cover`);
    }
  });

  // Compatibility across all formations
  const formationScores = Object.entries(FORMATIONS).map(([key, f]) => {
    const req: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    for (const s of f.slots) req[s.role] += 1;
    const deficit = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).reduce(
      (sum, pos) => sum + Math.max(0, req[pos] - byPos[pos].length),
      0,
    );
    return { key, deficit };
  });
  formationScores.sort((a, b) => a.deficit - b.deficit);
  const recommendedFormations = formationScores.slice(0, 3).map((x) => x.key);

  const secondaryCoverage = new Set(squadPlayers.flatMap((p) => p.secondary_positions ?? [])).size;
  const spentPct = budgetStarting > 0 ? Math.round((totalSpent / budgetStarting) * 100) : 0;

  // Combinations
  const combinations: string[] = [];
  if (byPos.MID.length >= 2 && byPos.FWD.length >= 1) {
    combinations.push(`${byPos.MID[0].common_name} supplying ${byPos.FWD[0].common_name} creates strong central-to-final-third progression.`);
  }
  if (byPos.DEF.length >= 2) {
    combinations.push(`${byPos.DEF[0].common_name} & ${byPos.DEF[1].common_name} anchor the defensive line with complementary profiles.`);
  }
  if (byPos.GK.length >= 1 && byPos.DEF.length >= 1) {
    combinations.push(`${byPos.GK[0].common_name} behind ${byPos.DEF[0].common_name} supports calm build-up from the back.`);
  }
  if (combinations.length === 0) {
    combinations.push('Acquire additional starters across adjacent lines to unlock tactical pairings.');
  }

  // Smart auction targets from available pool
  const priorityPos: Position[] = [];
  if (byPos.GK.length < 1) priorityPos.push('GK');
  if (byPos.DEF.length < needByPos.DEF + 1) priorityPos.push('DEF');
  if (byPos.MID.length < needByPos.MID + 1) priorityPos.push('MID');
  if (byPos.FWD.length < needByPos.FWD + 1) priorityPos.push('FWD');
  if (priorityPos.length === 0) priorityPos.push('MID', 'DEF', 'FWD');

  const ownedIds = new Set(squadPlayers.map((p) => p.id));
  const recommendedTargets = availablePool
    .filter((p) => !ownedIds.has(p.id) && priorityPos.includes(p.position) && p.base_auction_value <= Math.max(25, budgetRemaining))
    .slice(0, 4)
    .map((p) => ({
      id: p.id,
      name: p.common_name,
      position: p.position,
      base_value: p.base_auction_value,
      reason: `Fills ${p.position} depth (${p.attributes.tactical_role ?? p.card_category}) within your ${budgetRemaining}M budget.`,
    }));

  const tacticalImprovements: string[] = [];
  if (missingPositions.length > 0) {
    tacticalImprovements.push(`Prioritize filling ${missingPositions.join(', ')} before adding luxury depth.`);
  }
  if (benchCount < 4 && squadPlayers.length < targetSquadSize) {
    tacticalImprovements.push(`Add ${Math.max(1, 14 - squadPlayers.length)} squad rotation options so fatigue or tactical switches do not force out-of-position starters.`);
  }
  if (formationScores[0]?.key && formationScores[0].key !== formation && formationScores[0].deficit < (formationScores.find((f) => f.key === formation)?.deficit ?? 99)) {
    tacticalImprovements.push(`Consider switching from ${formation} to ${formationScores[0].key} to match your current player distribution.`);
  }
  if (tacticalImprovements.length === 0) {
    tacticalImprovements.push(`Your ${formation} shape suits the ${tacticalStyle} identity; focus on high-synergy luxury additions if budget permits.`);
  }

  return {
    generated_at: new Date().toISOString(),
    engine: 'tactical-engine',
    assessments: {
      attack: { grade: gradeFromScore(atk.score), reason: atk.reason },
      midfield: { grade: gradeFromScore(mid.score), reason: mid.reason },
      defence: { grade: gradeFromScore(def.score), reason: def.reason },
      goalkeeper: { grade: gradeFromScore(gk.score), reason: gk.reason },
      bench_depth: {
        grade: gradeFromScore(benchScore),
        reason: `${benchCount} substitute option(s) available${benchPositionsPresent.length ? `, covering ${benchPositionsPresent.join(', ')}` : ''}.`,
      },
    },
    position_coverage: {
      GK: { count: byPos.GK.length, status: byPos.GK.length >= needByPos.GK ? 'Covered' : 'Missing Starter' },
      DEF: { count: byPos.DEF.length, status: byPos.DEF.length >= needByPos.DEF ? 'Covered' : `Short by ${needByPos.DEF - byPos.DEF.length}` },
      MID: { count: byPos.MID.length, status: byPos.MID.length >= needByPos.MID ? 'Covered' : `Short by ${needByPos.MID - byPos.MID.length}` },
      FWD: { count: byPos.FWD.length, status: byPos.FWD.length >= needByPos.FWD ? 'Covered' : `Short by ${needByPos.FWD - byPos.FWD.length}` },
    },
    formation_suitability:
      missingPositions.length === 0
        ? `Well suited to ${formation}: all 11 starting roles have natural specialists.`
        : `${formation} currently has positional gaps (${missingPositions.join('; ')}); ${recommendedFormations[0]} fits best today.`,
    tactical_balance: `${tacticalStyle} approach backed by ${byPos.DEF.length} defenders, ${byPos.MID.length} midfielders, and ${byPos.FWD.length} forwards.`,
    squad_flexibility: `${secondaryCoverage} secondary role tags across ${squadPlayers.length} players allow transitions across ${recommendedFormations.join(', ')}.`,
    budget_efficiency: `Deployed ${totalSpent}M of ${budgetStarting}M (${spentPct}%) across ${squadPlayers.length} signings, keeping ${budgetRemaining}M in reserve.`,
    player_combinations: combinations,
    weak_positions: weakPositions.length ? weakPositions : ['No structural weaknesses detected among covered lines.'],
    missing_positions: missingPositions,
    recommended_formations: recommendedFormations,
    tactical_improvements: tacticalImprovements,
    recommended_targets: recommendedTargets,
    chemistry: (() => {
      const ch = computeExplainableChemistry(squadPlayers, formation);
      return {
        nationality_links: ch.nationality_links,
        league_links: ch.league_links,
        club_links: ch.club_links,
        positional_fit_summary: ch.positional_fit_summary,
        formula_explanation: ch.formula_explanation,
      };
    })(),
    executive_summary:
      squadPlayers.length === 0
        ? 'No players drafted yet. Enter a live auction or add players to unlock full tactical diagnostics.'
        : `This ${formation} (${tacticalStyle}) squad combines ${gradeFromScore(atk.score).toLowerCase()} attacking threat with ${gradeFromScore(mid.score).toLowerCase()} midfield control and ${gradeFromScore(def.score).toLowerCase()} defensive structure without relying on synthetic player OVR scores.`,
  };
}

export async function enhanceAnalysisWithGemini(
  baseReport: SquadAnalysisReport,
  squadPlayers: Player[],
  formation: string,
  tacticalStyle: string,
): Promise<SquadAnalysisReport> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || squadPlayers.length === 0) return baseReport;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
  const roster = squadPlayers.map((p) => ({
    name: p.common_name,
    pos: p.position,
    sec: p.secondary_positions,
    role: p.attributes.tactical_role,
    tags: p.attributes.playstyle_tags,
    cat: p.card_category,
    club: p.club_name,
  }));

  const prompt = `You are an elite football tactical director AI. Analyze this drafted squad in formation ${formation} (${tacticalStyle}).
STRICT RULE: NEVER invent or mention any player Overall Rating / OVR number (like 95, 89, 84). Evaluate purely by tactical profiles, role synergy, formation fit, and squad balance.
Roster: ${JSON.stringify(roster)}
Baseline Metrics: ${JSON.stringify({
    assessments: baseReport.assessments,
    missing_positions: baseReport.missing_positions,
    budget_efficiency: baseReport.budget_efficiency,
  })}
Return ONLY valid JSON with keys:
{
  "executive_summary": "2-3 concise sentences",
  "formation_suitability": "1-2 sentences",
  "tactical_balance": "1-2 sentences",
  "player_combinations": ["synergy 1", "synergy 2", "synergy 3"],
  "tactical_improvements": ["improvement 1", "improvement 2"]
}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
        }),
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!res.ok) return baseReport;
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!txt) return baseReport;
    const parsed = JSON.parse(txt);
    return {
      ...baseReport,
      engine: 'gemini',
      model_used: model,
      executive_summary: parsed.executive_summary || baseReport.executive_summary,
      formation_suitability: parsed.formation_suitability || baseReport.formation_suitability,
      tactical_balance: parsed.tactical_balance || baseReport.tactical_balance,
      player_combinations: Array.isArray(parsed.player_combinations) && parsed.player_combinations.length
        ? parsed.player_combinations
        : baseReport.player_combinations,
      tactical_improvements: Array.isArray(parsed.tactical_improvements) && parsed.tactical_improvements.length
        ? parsed.tactical_improvements
        : baseReport.tactical_improvements,
    };
  } catch {
    return baseReport;
  }
}

export function computeRoomRankings(
  config: RoomConfig,
  participants: RoomParticipant[],
  purchases: { participant_id: string; player_id: string; price: number }[],
  playersMap: Map<string, Player>,
): Omit<RankingEntry, 'id'>[] {
  const scored = participants.map((part) => {
    const mine = purchases.filter((p) => p.participant_id === part.id);
    const squadPlayers = mine.map((p) => playersMap.get(p.player_id)).filter(Boolean) as Player[];
    const totalSpent = mine.reduce((s, p) => s + p.price, 0);

    const byPos = {
      GK: squadPlayers.filter((p) => p.position === 'GK'),
      DEF: squadPlayers.filter((p) => p.position === 'DEF'),
      MID: squadPlayers.filter((p) => p.position === 'MID'),
      FWD: squadPlayers.filter((p) => p.position === 'FWD'),
    };

    const gkCov = Math.min(1, byPos.GK.length / Math.max(1, config.min_gk || 1));
    const defCov = Math.min(1, byPos.DEF.length / Math.max(1, config.min_def || 4));
    const midCov = Math.min(1, byPos.MID.length / Math.max(1, config.min_mid || 3));
    const fwdCov = Math.min(1, byPos.FWD.length / Math.max(1, config.min_fwd || 3));

    const positionalCoverage = Math.round(((gkCov + defCov + midCov + fwdCov) / 4) * 100);
    const atkStrength = byPos.FWD.reduce((s, p) => s + p.base_auction_value, 0);
    const defStrength = byPos.DEF.reduce((s, p) => s + p.base_auction_value, 0) + byPos.GK.reduce((s, p) => s + p.base_auction_value, 0);
    const totalValue = squadPlayers.reduce((s, p) => s + p.base_auction_value, 0);

    const benchDepth = Math.min(100, Math.round((Math.max(0, squadPlayers.length - 11) / Math.max(1, (config.squad_size || 15) - 11)) * 100));
    const tacticalSuitability = Math.min(100, Math.round(positionalCoverage * 0.7 + Math.min(30, squadPlayers.length * 2)));
    const budgetEfficiency =
      totalSpent > 0
        ? Math.min(100, Math.round((totalValue / totalSpent) * 65 + (part.budget_remaining / Math.max(1, part.budget_starting)) * 20))
        : 40;
    const balanceScore = Math.round(positionalCoverage * 0.45 + tacticalSuitability * 0.3 + benchDepth * 0.25);
    const compositeIndex = Math.round(
      balanceScore * 0.32 +
        positionalCoverage * 0.25 +
        tacticalSuitability * 0.2 +
        benchDepth * 0.1 +
        budgetEfficiency * 0.13,
    );

    return {
      part,
      squadPlayers,
      totalSpent,
      atkStrength,
      defStrength,
      balanceScore,
      positionalCoverage,
      tacticalSuitability,
      benchDepth,
      budgetEfficiency,
      compositeIndex,
    };
  });

  scored.sort((a, b) => b.compositeIndex - a.compositeIndex);

  const bestBalancedId = [...scored].sort((a, b) => b.balanceScore - a.balanceScore)[0]?.part.id;
  const bestAttackId = [...scored].sort((a, b) => b.atkStrength - a.atkStrength)[0]?.part.id;
  const bestDefenseId = [...scored].sort((a, b) => b.defStrength - a.defStrength)[0]?.part.id;
  const bestBudgetId = [...scored].sort((a, b) => b.budgetEfficiency - a.budgetEfficiency)[0]?.part.id;
  const bestStrategyId = scored[0]?.part.id;

  return scored.map((item, idx) => {
    const awards: string[] = [];
    if (item.part.id === bestStrategyId) awards.push('Best Auction Strategy');
    if (item.part.id === bestBalancedId) awards.push('Best Balanced Squad');
    if (item.part.id === bestAttackId) awards.push('Best Attacking Squad');
    if (item.part.id === bestDefenseId) awards.push('Best Defensive Squad');
    if (item.part.id === bestBudgetId) awards.push('Best Budget Management');

    return {
      room_id: item.part.room_id,
      participant_id: item.part.id,
      overall_rank: idx + 1,
      category_awards: awards,
      metrics: {
        balance_score: item.balanceScore,
        positional_coverage_score: item.positionalCoverage,
        tactical_suitability_score: item.tacticalSuitability,
        bench_depth_score: item.benchDepth,
        budget_efficiency_score: item.budgetEfficiency,
        total_spent: item.totalSpent,
        squad_count: item.squadPlayers.length,
        composite_index: item.compositeIndex,
      },
      explanation: `${item.part.club_name} drafted ${item.squadPlayers.length} players for ${item.totalSpent}M (${item.part.budget_remaining}M left). Positional coverage ${item.positionalCoverage}%, tactical balance ${item.balanceScore}%, budget efficiency ${item.budgetEfficiency}%.`,
    };
  });
}
