import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeSquadDeterministic, enhanceAnalysisWithGemini } from '@/lib/ai/tactical-engine';
import { createAdminClient } from '@/lib/supabase/admin';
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