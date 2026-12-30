import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  architectSquadFromOwned,
  evaluateLiveAuctionAdvice,
  generateScoutingReportDeterministic,
  scoutPlayersDeterministic,
} from '@/lib/ai/scout-engine';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Player, Position } from '@/types/football';

const ScoutRequestSchema = z.object({
  action: z.enum(['search', 'architect', 'report', 'auction_advice']).default('search'),
  query: z.string().max(240).optional().default(''),
  player_id: z.string().optional(),
  room_code: z.string().optional(),
  formation: z.string().optional(),
  remaining_budget: z.number().int().min(0).max(10000).optional(),
  filters: z
    .object({
      position: z.enum(['ALL', 'GK', 'DEF', 'MID', 'FWD']).optional(),
      era: z.enum(['all', 'active', 'retired']).optional(),
      maxBudget: z.number().int().min(1).max(5000).optional(),
      nationality: z.string().optional(),
      leagueId: z.string().optional(),
      ageBand: z.enum(['all', 'u23', 'prime', 'veteran']).optional(),
    })
    .optional(),
});

async function loadAllVerifiedPlayers(admin: ReturnType<typeof createAdminClient>): Promise<Player[]> {
  const all: Player[] = [];
  for (let from = 0; from < 3000; from += 1000) {
    const { data, error } = await admin.from('players').select('*').range(from, from + 999);
    if (error || !data || data.length === 0) break;
    all.push(...(data as Player[]));
    if (data.length < 1000) break;
  }
  return all;
}

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`ai_scout:${getClientIp(req)}`, 45, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = ScoutRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid AI Scout query' }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const admin = createAdminClient();
    const allPlayers = await loadAllVerifiedPlayers(admin);
    const pMap = new Map(allPlayers.map((p) => [p.id, p]));

    let remainingBudget = parsed.data.remaining_budget;
    let ownedPlayers: Player[] = [];
    let activeParticipant: { id: string; budget_remaining: number; budget_starting: number; room_id: string } | null = null;

    if (user) {
      const { data: parts } = await admin
        .from('room_participants')
        .select('id, room_id, budget_remaining, budget_starting')
        .eq('user_id', user.id)
        .order('last_seen_at', { ascending: false })
        .limit(8);

      if (parts && parts.length > 0) {
        if (parsed.data.room_code) {
          const { data: rm } = await admin
            .from('auction_rooms')
            .select('id')
            .eq('room_code', parsed.data.room_code.toUpperCase())
            .maybeSingle();
          activeParticipant = (rm ? parts.find((pt) => pt.room_id === rm.id) : null) ?? parts[0];
        } else {
          activeParticipant = parts[0];
        }
        if (remainingBudget === undefined && activeParticipant) {
          remainingBudget = activeParticipant.budget_remaining;
        }
        if (activeParticipant) {
          const { data: purs } = await admin
            .from('purchases')
            .select('player_id')
            .eq('participant_id', activeParticipant.id);
          ownedPlayers = (purs ?? []).map((pr) => pMap.get(pr.player_id)).filter(Boolean) as Player[];
        }
      }
    }

    if (parsed.data.action === 'report') {
      if (!parsed.data.player_id) {
        return NextResponse.json({ error: 'player_id required for scouting report' }, { status: 400 });
      }
      const pl = pMap.get(parsed.data.player_id);
      if (!pl) return NextResponse.json({ error: 'Player not found' }, { status: 404 });
      return NextResponse.json({ report: generateScoutingReportDeterministic(pl) });
    }

    if (parsed.data.action === 'architect') {
      const plan = architectSquadFromOwned(ownedPlayers, parsed.data.formation);
      return NextResponse.json({
        plan,
        ownedCount: ownedPlayers.length,
        remainingBudget: remainingBudget ?? null,
      });
    }

    if (parsed.data.action === 'auction_advice') {
      const code = parsed.data.room_code?.toUpperCase();
      if (!code) return NextResponse.json({ error: 'room_code required' }, { status: 400 });
      const { data: room } = await admin.from('auction_rooms').select('*').eq('room_code', code).maybeSingle();
      if (!room || !room.current_player_id) {
        return NextResponse.json({ error: 'No active player on auction block' }, { status: 404 });
      }
      const curPlayer = pMap.get(room.current_player_id);
      if (!curPlayer) return NextResponse.json({ error: 'Current player record not found' }, { status: 404 });

      const queuePlayers = (room.player_queue ?? []).map((id: string) => pMap.get(id)).filter(Boolean) as Player[];
      const currentBid = room.current_bid || room.lot_starting_bid || 10;
      const inc = room.config?.bid_increment ?? 5;
      const nextValidBid = room.highest_bidder_slot_id ? currentBid + inc : currentBid;

      const advice = evaluateLiveAuctionAdvice({
        currentPlayer: curPlayer,
        currentBid,
        nextValidBid,
        budgetRemaining: remainingBudget ?? room.config?.starting_budget ?? 750,
        squadCount: ownedPlayers.length,
        squadCap: room.config?.squad_size ?? 15,
        ownedPlayers,
        poolCandidates: queuePlayers.length > 0 ? queuePlayers : allPlayers,
      });
      return NextResponse.json({ advice });
    }

    // Default: Natural-Language AI Football Scout & Search
    const ownedIds = new Set(ownedPlayers.map((p) => p.id));
    const result = scoutPlayersDeterministic({
      players: allPlayers,
      query: parsed.data.query,
      filters: parsed.data.filters
        ? {
            position: parsed.data.filters.position as Position | 'ALL' | undefined,
            era: parsed.data.filters.era,
            maxBudget: parsed.data.filters.maxBudget,
            nationality: parsed.data.filters.nationality,
            leagueId: parsed.data.filters.leagueId,
            ageBand: parsed.data.filters.ageBand,
          }
        : undefined,
      remainingBudget,
      ownedIds,
      limit: 20,
    });

    return NextResponse.json({
      ...result,
      remainingBudgetApplied: remainingBudget ?? null,
      ownedCount: ownedPlayers.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI Scout failed' },
      { status: 500 },
    );
  }
}
