export interface ReputationBreakdown {
  points: number;
  level: number;
  title: string;
  nextLevelAt: number;
  formula: string;
}

/**
 * Transparent rules-based Football Universe Manager Reputation & Progression.
 * Strictly earned via legitimate auctions, squad completions, achievements, and social participation.
 * Zero paid advantages or pay-to-win modifiers.
 */
export function computeTransparentReputation(input: {
  auctionsPlayed: number;
  playersSigned: number;
  achievementsCount: number;
  friendsCount?: number;
  challengesCount?: number;
}): ReputationBreakdown {
  const auctionsPts = Math.max(0, input.auctionsPlayed) * 25;
  const signingsPts = Math.max(0, input.playersSigned) * 6;
  const achievementsPts = Math.max(0, input.achievementsCount) * 40;
  const friendsPts = Math.max(0, input.friendsCount ?? 0) * 15;
  const challengesPts = Math.max(0, input.challengesCount ?? 0) * 30;

  const points = auctionsPts + signingsPts + achievementsPts + friendsPts + challengesPts;
  const level = Math.max(1, Math.min(50, Math.floor(points / 150) + 1));
  const nextLevelAt = level * 150;

  const title =
    level >= 20
      ? 'Global Director of Football'
      : level >= 12
        ? 'Continental Sporting Director'
        : level >= 6
          ? 'Established Club Architect'
          : level >= 3
            ? 'Rising Auction Tactician'
            : 'Rookie Club Founder';

  return {
    points,
    level,
    title,
    nextLevelAt,
    formula: `${auctionsPts} (auctions) + ${signingsPts} (signings) + ${achievementsPts} (badges) + ${friendsPts} (friends) + ${challengesPts} (challenges)`,
  };
}
