import { AI_PERSONALITIES } from '@/lib/constants';
import type { AuctionRoom, Player, Position, RoomParticipant } from '@/types/football';

export function evaluateAIBidCeiling(params: {
  participant: RoomParticipant;
  player: Player;
  room: AuctionRoom;
  ownedPlayers: Player[];
}): number {
  const { participant, player, room, ownedPlayers } = params;
  const squadSizeLimit = room.config.squad_size || 15;
  if (ownedPlayers.length >= squadSizeLimit) return 0;

  const remainingSlotsAfterThis = Math.max(0, squadSizeLimit - ownedPlayers.length - 1);
  const reservePerFutureSlot = Math.max(4, Math.floor((room.config.starting_bid || 10) * 0.6));
  const maxSafeSpend = participant.budget_remaining - remainingSlotsAfterThis * reservePerFutureSlot;
  if (maxSafeSpend <= 0) return 0;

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
  // Prevent hoarding too many GKs
  if (pos === 'GK' && posCounts.GK >= 2) return 0;

  let multiplier = profile.weights[pos] * profile.aggression;
  if (deficit > 0) multiplier *= 1.22;
  else multiplier *= 0.72;

  if (player.is_retired || player.card_category === 'Icon' || player.card_category === 'Legendary') {
    multiplier *= profile.legendAffinity;
  }
  if (player.age && player.age <= 23) {
    multiplier *= profile.youthAffinity;
  }

  // Deterministic pseudo-variance per (participant, player) so AI managers diverge naturally
  const seedStr = `${participant.id}:${player.id}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  const variance = 0.88 + (hash % 28) / 100; // 0.88 .. 1.15

  const budgetScale = Math.max(0.55, participant.budget_remaining / Math.max(1, participant.budget_starting));
  const rawCeiling = Math.round(player.base_auction_value * multiplier * variance * (0.85 + budgetScale * 0.35));

  return Math.min(maxSafeSpend, Math.max(room.config.starting_bid || 10, rawCeiling));
}