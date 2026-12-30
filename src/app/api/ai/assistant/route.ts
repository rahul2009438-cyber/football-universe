import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { computeExplainableChemistry } from '@/lib/ai/chemistry-engine';
import { architectSquadFromOwned, scoutPlayersDeterministic } from '@/lib/ai/scout-engine';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Player, Position } from '@/types/football';

const AssistantSchema = z.object({
  message: z.string().min(2).max(1000),
  formation: z.string().optional(),
  squad_names: z.array(z.string()).optional(),
  room_code: z.string().optional(),
  remaining_budget: z.number().optional(),
});

function buildDeterministicAssistantReply(params: {
  question: string;
  formation: string;
  squadPlayers: Player[];
  allPlayers: Player[];
  remainingBudget: number | null;
  spentByPos: Record<Position, number>;
}): string {
  const { question, formation, squadPlayers, allPlayers, remainingBudget, spentByPos } = params;
  const q = question.toLowerCase();
  const byPos: Record<Position, number> = {
    GK: squadPlayers.filter((p) => p.position === 'GK').length,
    DEF: squadPlayers.filter((p) => p.position === 'DEF').length,
    MID: squadPlayers.filter((p) => p.position === 'MID').length,
    FWD: squadPlayers.filter((p) => p.position === 'FWD').length,
  };
  const targets: Record<Position, number> =
    formation === '3-5-2'
      ? { GK: 1, DEF: 3, MID: 5, FWD: 2 }
      : formation === '4-4-2'
        ? { GK: 1, DEF: 4, MID: 4, FWD: 2 }
        : formation === '5-3-2'
          ? { GK: 1, DEF: 5, MID: 3, FWD: 2 }
          : { GK: 1, DEF: 4, MID: 3, FWD: 3 };

  const missingLines = (['GK', 'DEF', 'MID', 'FWD'] as Position[])
    .filter((pos) => byPos[pos] < targets[pos])
    .map((pos) => ({ pos, deficit: targets[pos] - byPos[pos] }))
    .sort((a, b) => b.deficit - a.deficit);

  const ownedSet = new Set(squadPlayers.map((p) => p.id));
  const budgetCap = remainingBudget ?? 45;
  const chem = computeExplainableChemistry(squadPlayers, formation || '4-3-3');

  // Natural-Language Football Search (Feature #20 + #11)
  if (
    q.includes('find ') ||
    q.includes('search') ||
    q.includes('wingers') ||
    q.includes('striker') ||
    q.includes('goalkeeper') ||
    q.includes('defender') ||
    q.includes('midfielder') ||
    q.includes('scout ')
  ) {
    const { matches } = scoutPlayersDeterministic({
      players: allPlayers,
      query: question,
      remainingBudget: remainingBudget ?? undefined,
      ownedIds: ownedSet,
      limit: 5,
    });
    if (matches.length > 0) {
      const list = matches
        .map((m) => `${m.player.common_name} (${m.player.position}, ${m.player.club_name}, ${m.player.is_retired ? 'Legend' : 'Active'}, ref €${m.player.base_auction_value}M)`)
        .join('; ');
      return `AI Football Scout found ${matches.length} verified target(s)${remainingBudget !== null ? ` within €${remainingBudget}M remaining budget` : ''}: ${list}.`;
    }
    return `No unowned verified players matched "${question}"${remainingBudget !== null ? ` under €${remainingBudget}M` : ''}. Try broadening position or era filters.`;
  }

  if (q.includes('lineup') || q.includes('architect') || q.includes('starting xi')) {
    const plan = architectSquadFromOwned(squadPlayers, formation || undefined);
    return `${plan.explanation} ${plan.starters.filter((s) => s.player).map((s) => `${s.slot_label}: ${s.player?.common_name}`).join(', ')}.`;
  }

  if (q.includes('overspend') || q.includes('spending too much') || q.includes('attacker') || q.includes('budget')) {
    const totalSpent = Object.values(spentByPos).reduce((a, b) => a + b, 0);
    const fwdShare = totalSpent > 0 ? Math.round((spentByPos.FWD / totalSpent) * 100) : 0;
    const warning =
      fwdShare >= 48
        ? `Yes — forwards account for ${fwdShare}% of your tracked spend (€${spentByPos.FWD}M of €${totalSpent}M).`
        : totalSpent > 0
          ? `Forward spend is ${fwdShare}% of your €${totalSpent}M outlay, which stays balanced alongside €${spentByPos.MID}M in midfield and €${spentByPos.DEF}M in defence.`
          : 'You have not spent room funds yet — target roughly 30% DEF, 32% MID, 28% FWD, and 10% GK + reserves.';
    return `${warning} ${missingLines.length ? `Prioritize ${missingLines[0].pos} (${missingLines[0].deficit} starter slot(s) open) with remaining funds.` : 'Your starting XI lines are covered; reserve late funds for bench versatility.'}`;
  }

  if (q.includes('weakness') || q.includes('formation')) {
    const gaps = missingLines.map((m) => `${m.pos} (short ${m.deficit})`).join(', ');
    return `${formation} analysis across ${squadPlayers.length} owned player(s): ${gaps ? `Weakest coverage is ${gaps}.` : 'Every starter line meets minimum formation counts.'} Verified chemistry: ${chem.club_links.length} club group(s), ${chem.league_links.length} league group(s), ${chem.nationality_links.length} nationality group(s).`;
  }

  if (q.includes('alternative') || q.includes('fit') || q.includes('bid') || q.includes('next') || q.includes('strengthen')) {
    const targetPos = missingLines[0]?.pos ?? 'MID';
    const topClubs = new Set(squadPlayers.map((p) => p.club_name).filter(Boolean));
    const topLeagues = new Set(squadPlayers.map((p) => p.league_name).filter(Boolean));
    const candidates = allPlayers
      .filter((p) => !ownedSet.has(p.id) && p.position === targetPos && p.base_auction_value <= Math.max(25, budgetCap))
      .sort((a, b) => {
        const aLink = (a.league_name && topLeagues.has(a.league_name) ? 10 : 0) + (a.club_name && topClubs.has(a.club_name) ? 15 : 0);
        const bLink = (b.league_name && topLeagues.has(b.league_name) ? 10 : 0) + (b.club_name && topClubs.has(b.club_name) ? 15 : 0);
        return bLink - aLink || b.base_auction_value - a.base_auction_value;
      })
      .slice(0, 4);

    if (candidates.length > 0) {
      const list = candidates
        .map((c) => `${c.common_name} (${c.position}, ${c.club_name ?? 'Verified Pool'}, base €${c.base_auction_value}M)`)
        .join('; ');
      return `Priority line: ${targetPos}${missingLines[0] ? ` (need ${missingLines[0].deficit} more for ${formation})` : ' (bench depth upgrade)'}. Verified targets fitting your pool & chemistry links: ${list}.`;
    }
  }

  return `Squad snapshot (${squadPlayers.length} owned): GK ${byPos.GK}, DEF ${byPos.DEF}, MID ${byPos.MID}, FWD ${byPos.FWD}. ${missingLines.length ? `Strengthen ${missingLines.map((m) => m.pos).join(' & ')} next.` : 'Core XI covered — add flexible secondary-position reserves.'} ${chem.formula_explanation}`;
}

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`ai_assistant:${getClientIp(req)}`, 25, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);
    const body = await req.json();
    const parsed = AssistantSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid question' }, { status: 400 });

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const admin = createAdminClient();
    const { data: allPlayersRaw } = await admin
      .from('players')
      .select('*')
      .range(0, 999);
    const allPlayers = (allPlayersRaw ?? []) as Player[];
    const pMap = new Map(allPlayers.map((p) => [p.id, p]));

    let squadPlayers: Player[] = [];
    let remainingBudget: number | null = parsed.data.remaining_budget ?? null;
    const spentByPos: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };

    if (user) {
      let partQuery = admin
        .from('room_participants')
        .select('id, room_id, budget_remaining')
        .eq('user_id', user.id)
        .order('last_seen_at', { ascending: false })
        .limit(1);

      if (parsed.data.room_code) {
        const { data: rRow } = await admin
          .from('auction_rooms')
          .select('id')
          .eq('room_code', parsed.data.room_code.toUpperCase())
          .maybeSingle();
        if (rRow) {
          partQuery = admin
            .from('room_participants')
            .select('id, room_id, budget_remaining')
            .eq('user_id', user.id)
            .eq('room_id', rRow.id)
            .limit(1);
        }
      }

      const { data: partRows } = await partQuery;
      const myPart = partRows?.[0];
      if (myPart) {
        if (remainingBudget === null) remainingBudget = myPart.budget_remaining;
        const { data: myPurchases } = await admin
          .from('purchases')
          .select('player_id, price')
          .eq('participant_id', myPart.id);
        for (const pur of myPurchases ?? []) {
          const pl = pMap.get(pur.player_id);
          if (pl) {
            squadPlayers.push(pl);
            spentByPos[pl.position] += pur.price ?? 0;
          }
        }
      }
    }

    if (squadPlayers.length === 0 && parsed.data.squad_names?.length) {
      const nameSet = new Set(parsed.data.squad_names.map((s) => s.toLowerCase()));
      squadPlayers = allPlayers.filter((p) => nameSet.has(p.common_name.toLowerCase()));
    }

    const formation = parsed.data.formation ?? '4-3-3';
    const deterministic = buildDeterministicAssistantReply({
      question: parsed.data.message,
      formation,
      squadPlayers,
      allPlayers,
      remainingBudget,
      spentByPos,
    });

    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';

    if (apiKey) {
      try {
        const prompt = `You are the Football Universe AI Tactical Director.
STRICT RULES:
- NEVER mention or invent individual player Overall Ratings / OVR (e.g., 95, 89) or claim simulated match outcomes.
- Base answers ONLY on the verified data below.
Formation: ${formation}
Manager Owned Squad (${squadPlayers.length} players): ${squadPlayers.map((p) => `${p.common_name} (${p.position}, ${p.club_name}, €${p.base_auction_value}M)`).join(', ') || 'None drafted yet'}
Spend breakdown: GK €${spentByPos.GK}M, DEF €${spentByPos.DEF}M, MID €${spentByPos.MID}M, FWD €${spentByPos.FWD}M | Remaining budget: ${remainingBudget ?? 'Unknown'}M
Verified Tactical Diagnostics: ${deterministic}
Question: ${parsed.data.message}`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4, maxOutputTokens: 450 },
            }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (res.ok) {
          const data = await res.json();
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (reply) {
            return NextResponse.json({ reply, engine: 'gemini', model });
          }
        }
      } catch {
        // Fallback below
      }
    }

    return NextResponse.json({ reply: deterministic, engine: 'tactical-engine' });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Assistant error' }, { status: 500 });
  }
}
