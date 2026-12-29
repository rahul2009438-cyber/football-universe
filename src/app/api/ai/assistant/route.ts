import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

const AssistantSchema = z.object({
  message: z.string().min(2).max(1000),
  formation: z.string().optional(),
  squad_names: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`ai_assistant:${getClientIp(req)}`, 25, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);
    const body = await req.json();
    const parsed = AssistantSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid question' }, { status: 400 });

    const admin = createAdminClient();
    const { data: topPlayers } = await admin
      .from('players')
      .select('common_name, position, club_name, card_category, base_auction_value, attributes')
      .limit(20);

    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';

    if (apiKey) {
      try {
        const prompt = `You are the Football Universe AI Tactical Director.
Rules:
- NEVER mention or invent individual player Overall Ratings / OVR (e.g., 95, 89).
- Give strategic auction, formation, and squad-building advice.
- Never claim a simulated match score.
User formation: ${parsed.data.formation ?? 'Not set'}
User squad players: ${(parsed.data.squad_names ?? []).join(', ') || 'None yet'}
Sample verified pool: ${JSON.stringify((topPlayers ?? []).slice(0, 12).map((p) => `${p.common_name} (${p.position}, ${p.card_category}, €${p.base_auction_value}M)`))}
User question: ${parsed.data.message}`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.5, maxOutputTokens: 450 },
            }),
            signal: AbortSignal.timeout(10000),
          },
        );
        if (res.ok) {
          const data = await res.json();
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (reply) {
            return NextResponse.json({ reply, engine: 'gemini' });
          }
        }
      } catch {
        // Fallback below
      }
    }

    // Deterministic tactical fallback
    const q = parsed.data.message.toLowerCase();
    let reply =
      'Focus on securing at least 1 commanding GK, 4 versatile DEF, 3 balanced MID (1 holding anchor + 2 progressive creators), and 3 complementary FWD before chasing luxury depth.';
    if (q.includes('budget') || q.includes('bid') || q.includes('auction')) {
      reply =
        'Reserve at least 35% of your starting budget for late-round value steals after aggressive buyers exhaust their funds on early marquee forwards.';
    } else if (q.includes('formation') || q.includes('4-3-3') || q.includes('3-5-2')) {
      reply =
        'Use 4-3-3 when you have inverted wingers and a press-resistant #6; switch to 3-5-2 if your auction haul leans heavily toward centre-backs and twin strikers.';
    }

    return NextResponse.json({ reply, engine: 'tactical-engine' });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Assistant error' }, { status: 500 });
  }
}
