import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Player, Position } from '@/types/football';

export type AvailabilityStatus = 'live_lot' | 'queued' | 'unsold' | 'purchased' | 'available';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const compareParam = searchParams.get('compare');
    const compareIds = compareParam
      ? compareParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];

    const admin = createAdminClient();
    const [{ data: playersRaw }, { data: recentRooms }, { data: purchasesRaw }] = await Promise.all([
      admin.from('players').select('*').range(0, 999),
      admin
        .from('auction_rooms')
        .select('id, room_code, status, current_player_id, player_queue, unsold_queue, visibility')
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(20),
      admin.from('purchases').select('player_id, room_id').order('purchased_at', { ascending: false }).limit(400),
    ]);

    const players = (playersRaw ?? []) as Player[];
    const availability: Record<string, { status: AvailabilityStatus; count: number; label: string }> = {};

    const purchaseCounts = new Map<string, number>();
    for (const pur of purchasesRaw ?? []) {
      purchaseCounts.set(pur.player_id, (purchaseCounts.get(pur.player_id) ?? 0) + 1);
    }

    const liveLotMap = new Map<string, string>();
    const queuedMap = new Map<string, string>();
    const unsoldMap = new Map<string, string>();

    for (const r of recentRooms ?? []) {
      if (r.status === 'live' && r.current_player_id && !liveLotMap.has(r.current_player_id)) {
        liveLotMap.set(r.current_player_id, r.room_code);
      }
      if ((r.status === 'lobby' || r.status === 'live' || r.status === 'paused') && Array.isArray(r.player_queue)) {
        for (const pid of r.player_queue as string[]) {
          if (!queuedMap.has(pid)) queuedMap.set(pid, r.room_code);
        }
      }
      if (Array.isArray(r.unsold_queue)) {
        for (const pid of r.unsold_queue as string[]) {
          if (!unsoldMap.has(pid)) unsoldMap.set(pid, r.room_code);
        }
      }
    }

    let liveCount = 0;
    let queuedCount = 0;
    let unsoldCount = 0;
    let purchasedCount = 0;
    let availableCount = 0;

    for (const p of players) {
      const liveCode = liveLotMap.get(p.id);
      const qCode = queuedMap.get(p.id);
      const uCode = unsoldMap.get(p.id);
      const pCount = purchaseCounts.get(p.id) ?? 0;

      if (liveCode) {
        liveCount++;
        availability[p.id] = { status: 'live_lot', count: pCount, label: `On Block · ${liveCode}` };
      } else if (uCode) {
        unsoldCount++;
        availability[p.id] = { status: 'unsold', count: pCount, label: `Unsold · ${uCode}` };
      } else if (qCode) {
        queuedCount++;
        availability[p.id] = { status: 'queued', count: pCount, label: `Queued · ${qCode}` };
      } else if (pCount > 0) {
        purchasedCount++;
        availability[p.id] = { status: 'purchased', count: pCount, label: `Signed in ${pCount} room(s)` };
      } else {
        availableCount++;
        availability[p.id] = { status: 'available', count: 0, label: 'Ready for Auction' };
      }
    }

    const youngTalents = players
      .filter((p) => !p.is_retired && ((p.birth_year !== null && p.birth_year >= 2001) || (p.age !== null && p.age <= 25)))
      .sort((a, b) => (b.birth_year ?? 0) - (a.birth_year ?? 0) || b.base_auction_value - a.base_auction_value);

    const hiddenGems = players
      .filter(
        (p) =>
          (!p.is_retired && p.base_auction_value <= 42) ||
          (p.is_retired && p.base_auction_value <= 30 && (p.secondary_positions?.length ?? 0) >= 1),
      )
      .sort((a, b) => a.base_auction_value - b.base_auction_value || (b.secondary_positions?.length ?? 0) - (a.secondary_positions?.length ?? 0))
      .slice(0, 36)
      .map((p) => {
        const sec = p.secondary_positions?.length ? `multi-role (${p.position}/${p.secondary_positions.join('/')})` : `${p.position} specialist`;
        const tags = p.attributes?.playstyle_tags?.slice(0, 2).join(', ') || p.attributes?.tactical_role || 'verified profile';
        return {
          ...p,
          gemReason: `Low base value (€${p.base_auction_value}M) paired with ${sec} coverage and verified traits (${tags}).`,
        };
      });

    const catOrder: Record<string, number> = {
      Icon: 6,
      Legendary: 5,
      'Special Edition': 4,
      'Gold Elite': 3,
      'Blue All-Star': 2,
      Common: 1,
    };

    const legendsArchive = players
      .filter((p) => p.is_retired)
      .sort((a, b) => (catOrder[b.card_category] ?? 0) - (catOrder[a.card_category] ?? 0) || b.base_auction_value - a.base_auction_value)
      .slice(0, 48);

    const presentStars = players
      .filter((p) => !p.is_retired)
      .sort((a, b) => b.base_auction_value - a.base_auction_value || (catOrder[b.card_category] ?? 0) - (catOrder[a.card_category] ?? 0))
      .slice(0, 48);

    const byPosition: Record<Position, number> = {
      GK: players.filter((p) => p.position === 'GK').length,
      DEF: players.filter((p) => p.position === 'DEF').length,
      MID: players.filter((p) => p.position === 'MID').length,
      FWD: players.filter((p) => p.position === 'FWD').length,
    };

    const playerMap = new Map(players.map((p) => [p.id, p]));
    const comparedPlayers = compareIds.map((id) => playerMap.get(id)).filter(Boolean);

    return NextResponse.json({
      counts: {
        totalPlayers: players.length,
        activeCount: players.filter((p) => !p.is_retired).length,
        retiredCount: players.filter((p) => p.is_retired).length,
        youngCount: youngTalents.length,
        hiddenGemCount: hiddenGems.length,
        byPosition,
        availability: {
          liveLot: liveCount,
          queued: queuedCount,
          unsold: unsoldCount,
          purchased: purchasedCount,
          availableCatalog: availableCount,
        },
      },
      legendsArchive,
      presentStars,
      youngTalents,
      hiddenGems,
      availability,
      comparedPlayers,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Discovery query failed' }, { status: 500 });
  }
}
