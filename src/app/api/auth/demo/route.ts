import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`demo_auth:${getClientIp(req)}`, 15, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, 'Too many demo accounts requested. Please try again in a moment.');
    const admin = createAdminClient();
    const rand = Math.random().toString(36).slice(2, 8);
    const email = `gaffer_${rand}@footballuniverse.app`;
    const password = `FuMgr!${rand}2026`;
    const username = `gaffer_${rand}`;

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        display_name: `Manager ${rand.toUpperCase()}`,
      },
    });

    if (error || !data.user) {
      return NextResponse.json({ error: error?.message ?? 'Failed to provision demo account' }, { status: 500 });
    }

    return NextResponse.json({ email, password, userId: data.user.id, username });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      { status: 500 },
    );
  }
}
