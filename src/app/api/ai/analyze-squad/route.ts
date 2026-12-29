import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeSquadDeterministic, enhanceAnalysisWithGemini } from '@/lib/ai/tactical-engine';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Player } from '@/types/football';

const AnalyzeSchema = z.object({
  player_ids: z.array(z.string()).max(30),
  formation: z.string().default('4-3-3'),
  tactical_style: z.string().default('Balanced Possession'),
  budget_remaining: z.number().int().min(0).default(200),
  budget_starting: z.number().int().min(1).default(750),
  total_spent: z.number().int().min(0).default(0),
  room_id: z.string().uuid().optional().nullable(),
  participant_id: z.string().uuid().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`ai_analyze:${getClientIp(req)}`, 25, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = AnalyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid squad analysis input' }, { status: 400 });
    }

    const admin = createAdminClient();
    const [{ data: allPlayers }] = await Promise.all([admin.from('players').select('*')]);
    const pool = (allPlayers ?? []) as Player[];
    const pMap = new Map(pool.map((p) => [p.id, p]));

    const squadPlayers = parsed.data.player_ids.map((id) => pMap.get(id)).filter(Boolean) as Player[];
    const baseReport = analyzeSquadDeterministic({
      squadPlayers,
      formation: parsed.data.formation,
      tacticalStyle: parsed.data.tactical_style,
      budgetRemaining: parsed.data.budget_remaining,
      budgetStarting: parsed.data.budget_starting,
      totalSpent: parsed.data.total_spent,
      availablePool: pool,
    });

    const report = await enhanceAnalysisWithGemini(
      baseReport,
      squadPlayers,
      parsed.data.formation,
      parsed.data.tactical_style,
    );

    if (parsed.data.room_id && parsed.data.participant_id) {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: 'Authentication required to persist squad analysis' }, { status: 401 });
      }
      const { data: part } = await admin
        .from('room_participants')
        .select('user_id')
        .eq('id', parsed.data.participant_id)
        .eq('room_id', parsed.data.room_id)
        .maybeSingle();
      if (!part || part.user_id !== user.id) {
        return NextResponse.json({ error: 'You cannot modify another manager squad analysis' }, { status: 403 });
      }

      await admin
        .from('squads')
        .update({ ai_analysis: report })
        .eq('room_id', parsed.data.room_id)
        .eq('participant_id', parsed.data.participant_id);
    }

    return NextResponse.json({ report });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Squad analysis failed' },
      { status: 500 },
    );
  }
}
