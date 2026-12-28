import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ClubIdentitySchema = z.object({
  base_club_id: z.string().nullable().optional(),
  custom_name: z.string().min(2).max(60),
  primary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  secondary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accent_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  home_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('stripes'),
  away_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('sash'),
  third_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('gradient'),
  stadium_name: z.string().min(2).max(80).default('Universe Arena'),
  stadium_theme: z.string().min(2).max(40).default('floodlight-arena'),
  motto: z.string().max(100).default('Built for Glory'),
});

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ identity: null });

    const admin = createAdminClient();
    const { data } = await admin.from('club_identities').select('*').eq('user_id', user.id).maybeSingle();
    return NextResponse.json({ identity: data ?? null });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to load club identity' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Please sign in to save your club identity' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = ClubIdentitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid club identity settings', details: parsed.error.flatten() }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('club_identities')
      .upsert(
        {
          user_id: user.id,
          ...parsed.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ identity: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save club identity' }, { status: 500 });
  }
}