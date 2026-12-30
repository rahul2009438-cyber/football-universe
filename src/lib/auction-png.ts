import type { AuctionRoom, Player, PurchaseRecord, RankingEntry, RoomParticipant } from '@/types/football';

export function downloadPurchaseCardPng(
  player: Player,
  buyerClubName: string,
  priceEurM: number,
  roomCode: string,
  formatPrice: (eurM: number) => string,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 760, 420);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.55, '#111c2d');
  grad.addColorStop(1, '#061512');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 760, 420);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 724, 384);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`FOOTBALL UNIVERSE 4.0 · OFFICIAL AUCTION SIGNING · ROOM ${roomCode}`, 44, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px sans-serif';
  ctx.fillText(player.common_name, 44, 130);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${player.position} · ${player.nationality} · ${player.club_name}`, 44, 170);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Signed by ${buyerClubName} · Category: ${player.card_category}`, 44, 225);

  ctx.fillStyle = '#34d399';
  ctx.font = '900 34px sans-serif';
  ctx.fillText(`Final Fee: ${formatPrice(priceEurM)} (€${priceEurM}M)`, 44, 295);

  ctx.fillStyle = '#64748b';
  ctx.font = '13px sans-serif';
  ctx.fillText('Zero Player OVR · Verified Server-Authoritative Auction Record', 44, 365);

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `signing-${player.common_name.toLowerCase().replace(/\s+/g, '-')}-${roomCode}.png`;
  a.click();
}

export function downloadAuctionSummaryPng(
  room: AuctionRoom,
  rankings: RankingEntry[],
  participants: RoomParticipant[],
  purchases: PurchaseRecord[],
  topPurchase: PurchaseRecord | null,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1040;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 1040, 560);
  grad.addColorStop(0, '#070b14');
  grad.addColorStop(1, '#111c33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1040, 560);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 992, 512);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`FOOTBALL UNIVERSE 5.0 · AUCTION SUMMARY (#${room.room_code})`, 56, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px sans-serif';
  ctx.fillText(room.name, 56, 128);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`Confirmed Signings: ${purchases.length} · Mode: ${room.mode.toUpperCase()}`, 56, 174);

  let y = 232;
  rankings.slice(0, 5).forEach((rk) => {
    const part = participants.find((p) => p.id === rk.participant_id);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(
      `#${rk.overall_rank}  ${part?.club_name ?? 'Club'} (${rk.metrics?.squad_count ?? 0} signed · €${rk.metrics?.total_spent ?? 0}M)`,
      56,
      y,
    );
    y += 42;
  });

  if (topPurchase?.player) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`Headline Transfer: ${topPurchase.player.common_name} (€${topPurchase.price}M)`, 56, 492);
  }

  const a = document.createElement('a');
  a.download = `auction-${room.room_code.toLowerCase()}-summary.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}
