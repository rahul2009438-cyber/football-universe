import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

const KitSlotSchema = z.object({
  slot: z.enum(['home', 'away', 'third']),
  primaryColor: HexColor,
  secondaryColor: HexColor,
  accentColor: HexColor,
  collarColor: HexColor,
  cuffColor: HexColor,
  pattern: z.enum([
    'solid',
    'vertical_stripes',
    'hoops',
    'sash',
    'halves',
    'pinstripes',
    'chevron',
    'gradient',
    'checkered',
    'stripes',
  ]),
  collarStyle: z.enum(['crew', 'v_neck', 'polo', 'mandarin']),
  sleeveStyle: z.enum(['solid', 'raglan', 'cuffed', 'striped']),
  shortsColor: HexColor,
  socksColor: HexColor,
  squadNumber: z.number().int().min(1).max(99).default(10),
  numberColor: HexColor,
  backName: z.string().max(18).optional().default(''),
  sponsorText: z.string().max(24).optional().default(''),
  showCrest: z.boolean().default(true),
});

const KitPresetSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(48),
  slot: z.enum(['home', 'away', 'third']),
  config: KitSlotSchema,
  updated_at: z.string(),
});

const ClubIdentitySchema = z.object({
  base_club_id: z.string().nullable().optional(),
  custom_name: z.string().min(2).max(60),
  primary_color: HexColor,
  secondary_color: HexColor,
  accent_color: HexColor,
  home_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('stripes'),
  away_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('sash'),
  third_kit_pattern: z.enum(['stripes', 'sash', 'solid', 'halves', 'gradient']).default('gradient'),
  home_kit_config: KitSlotSchema.partial().optional(),
  away_kit_config: KitSlotSchema.partial().optional(),
  third_kit_config: KitSlotSchema.partial().optional(),
  kit_presets: z.array(KitPresetSchema).max(24).optional(),
  is_public: z.boolean().optional(),
  stadium_name: z.string().min(2).max(80).default('Universe Arena'),
  stadium_theme: z.string().min(2).max(40).default('floodlight-arena'),
  banner_style: z.enum(['gradient-clash', 'clean-carbon', 'gold-heritage', 'neon-pitch']).default('gradient-clash'),
  typography_style: z.enum(['modern-sans', 'classic-serif', 'condensed-pro']).default('modern-sans'),
  motto: z.string().max(100).default('Built for Glory'),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const publicUserId = searchParams.get('user_id');

    const admin = createAdminClient();
    if (publicUserId) {
      const { data } = await admin
        .from('club_identities')
        .select('*')
        .eq('user_id', publicUserId)
        .eq('is_public', true)
        .maybeSingle();
      return NextResponse.json({ identity: data ?? null });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ identity: null });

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
      return NextResponse.json({ error: 'Please sign in to save your club identity and kits' }, { status: 401 });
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

    const { data: prof } = await admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle();
    if (parsed.data.is_public !== false) {
      await admin.from('community_feed').insert({
        user_id: user.id,
        event_type: 'kit',
        club_name: parsed.data.custom_name,
        title: `Updated Club Identity & Kit Studio (${prof?.display_name ?? prof?.username ?? 'Manager'})`,
        detail: `${parsed.data.custom_name} refreshed custom kit patterns and "${parsed.data.motto}" club branding.`,
        metadata: { stadium_name: parsed.data.stadium_name, banner_style: parsed.data.banner_style },
      });
    }

    return NextResponse.json({ identity: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save club identity' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const slot = searchParams.get('slot');
    const presetId = searchParams.get('preset_id');

    const admin = createAdminClient();
    const { data: existing } = await admin.from('club_identities').select('*').eq('user_id', user.id).maybeSingle();
    if (!existing) return NextResponse.json({ ok: true });

    if (presetId) {
      const nextPresets = Array.isArray(existing.kit_presets)
        ? existing.kit_presets.filter((p: { id: string }) => p.id !== presetId)
        : [];
      const { data } = await admin
        .from('club_identities')
        .update({ kit_presets: nextPresets, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, identity: data });
    }

    if (slot === 'home' || slot === 'away' || slot === 'third') {
      const col = `${slot}_kit_config`;
      const { data } = await admin
        .from('club_identities')
        .update({ [col]: {}, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .select()
        .single();
      return NextResponse.json({ ok: true, identity: data });
    }

    return NextResponse.json({ error: 'Provide slot or preset_id to delete' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete kit failed' }, { status: 500 });
  }
}
