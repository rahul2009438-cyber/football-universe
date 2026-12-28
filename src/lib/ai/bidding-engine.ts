import { AI_PERSONALITIES } from '@/lib/constants';
import type { AIDifficulty, AuctionRoom, Player, Position, RoomParticipant } from '@/types/football';

export interface AIBidEvaluation {
  ceiling: number;
  shouldBid: boolean;
  reason: string;
}

export function evaluateAIBidDecision(params: {
  participant: RoomParticipant;
  player: Player;
  room: AuctionRoom;
  ownedPlayers: Player[];
  nextBid: number;
}): AIBidEvaluation {
  const { participant, player, room, ownedPlayers, nextBid } = params;
  const squadSizeLimit = room.config.squad_size || 15;
  if (ownedPlayers.length >= squadSizeLimit) {
    return { ceiling: 0, shouldBid: false, reason: 'Squad limit reached; passing on remaining lots.' };
  }

  const difficulty: AIDifficulty = room.ai_difficulty ?? 'standard';
  const diffMult = difficulty === 'expert' ? 1.12 : difficulty === 'casual' ? 0.86 : 1.0;

  const remainingSlotsAfterThis = Math.max(0, squadSizeLimit - ownedPlayers.length - 1);
  const reservePerFutureSlot = Math.max(4, Math.floor((room.config.starting_bid || 8) * 0.65));
  const maxSafeSpend = participant.budget_remaining - remainingSlotsAfterThis * reservePerFutureSlot;
  if (maxSafeSpend <= 0) {
    return {
      ceiling: 0,
      shouldBid: false,
      reason: `Saving remaining €${participant.budget_remaining}M to complete ${remainingSlotsAfterThis + 1} open squad slots.`,
    };
  }

  const profile =
    AI_PERSONALITIES.find((p) => p.name === participant.ai_personality) ?? AI_PERSONALITIES[4];

  const posCounts: Record<Position, number> = {
    GK: ownedPlayers.filter((p) => p.position === 'GK').length,
    DEF: ownedPlayers.filter((p) => p.position === 'DEF').length,
    MID: ownedPlayers.filter((p) => p.position === 'MID').length,
    FWD: ownedPlayers.filter((p) => p.position === 'FWD').length,
  };

  const targetNeeds: Record<Position, number> = {
    GK: Math.max(1, room.config.min_gk || 1),
    DEF: Math.max(4, room.config.min_def || 4),
    MID: Math.max(3, room.config.min_mid || 3),
    FWD: Math.max(3, room.config.min_fwd || 3),
  };

  const pos = player.position;
  const deficit = Math.max(0, targetNeeds[pos] - posCounts[pos]);

  if (pos === 'GK' && posCounts.GK >= 2) {
    return { ceiling: 0, shouldBid: false, reason: 'Already holds 2 goalkeepers; avoiding redundant GK spend.' };
  }
  if (posCounts[pos] >= targetNeeds[pos] + 2) {
    return {
      ceiling: 0,
      shouldBid: false,
      reason: `${pos} department is well stocked (${posCounts[pos]}); saving budget for thinner lines.`,
    };
  }

  const missingLines = (['GK', 'DEF', 'MID', 'FWD'] as Position[]).filter((p) => posCounts[p] < targetNeeds[p]);

  let multiplier = profile.weights[pos] * profile.aggression * diffMult;
  if (deficit > 0) multiplier *= 1.24;
  else multiplier *= 0.72;

  if (player.is_retired || player.card_category === 'Icon' || player.card_category === 'Legendary') {
    multiplier *= profile.legendAffinity;
  }
  if (player.age && player.age <= 23) {
    multiplier *= profile.youthAffinity;
  }

  // Deterministic variance per (participant, player) so AI personalities behave distinctly
  const seedStr = `${participant.id}:${player.id}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  const variance = 0.88 + (hash % 26) / 100;

  // Budget-proportional scaling so AI adapts smoothly to 250M, 500M, 750M, 1000M+ or random budgets
  const budgetScale = Math.max(0.4, participant.budget_starting / 750);
  const currentHealth = Math.max(0.55, participant.budget_remaining / Math.max(1, participant.budget_starting));
  const rawCeiling = Math.round(
    player.base_auction_value * 0.78 * budgetScale * multiplier * variance * (0.85 + currentHealth * 0.3),
  );

  const ceiling = Math.min(maxSafeSpend, Math.max(room.config.starting_bid || 8, rawCeiling));
  const shouldBid = ceiling >= nextBid;

  let reason: string;
  if (shouldBid) {
    reason =
      deficit > 0
        ? `Targeting ${pos} starter slot (${posCounts[pos]}/${targetNeeds[pos]}); fits ${profile.name} valuation up to €${ceiling}M.`
        : `Adding quality ${pos} depth within safe €${maxSafeSpend}M budget ceiling.`;
  } else {
    const saveFor = missingLines.filter((x) => x !== pos).join('/') || 'late bargains';
    reason = `${pos} bid €${nextBid}M exceeds €${ceiling}M valuation; preserving €${participant.budget_remaining}M for ${saveFor}.`;
  }

  return { ceiling, shouldBid, reason };
}

export function evaluateAIBidCeiling(params: {
  participant: RoomParticipant;
  player: Player;
  room: AuctionRoom;
  ownedPlayers: Player[];
}): number {
  return evaluateAIBidDecision({ ...params, nextBid: params.room.config.starting_bid || 10 }).ceiling;
}
