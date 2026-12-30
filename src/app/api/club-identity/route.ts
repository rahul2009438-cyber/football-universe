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

const IdentityPresetSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(48),
  custom_name: z.string().min(2).max(60),
  primary_color: HexColor,
  secondary_color: HexColor,
  accent_color: HexColor,
  banner_style: z.string().optional(),
  typography_style: z.string().optional(),
  stadium_name: z.string().optional(),
  stadium_theme: z.string().optional(),
  motto: z.string().optional(),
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
  identity_presets: z.array(IdentityPresetSchema).max(16).optional(),
  is_public: z.boolean().optional(),
  stadium_name: z.string().min(2).max(80).default('Universe Arena'),
  stadium_theme: z.string().min(2).max(40).default('floodlight-arena'),
  stadium_capacity: z.number().int().min(10000).max(130000).optional(),
  pitch_pattern: z.enum(['classic_stripes', 'checkered', 'rings', 'modern_cut']).optional(),
  floodlight_color: HexColor.optional(),
  atmosphere_level: z.enum(['Electric', 'Fortress', 'Historic', 'Minimal']).optional(),
  banner_style: z.enum(['gradient-clash', 'clean-carbon', 'gold-heritage', 'neon-pitch']).default('gradient-clash'),
  typography_style: z.enum(['modern-sans', 'classic-serif', 'condensed-pro']).default('modern-sans'),
  motto: z.string().max(100).default('Built for Glory'),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const publicUserId = searchParams.get('user_id');
    const includeHistory = searchParams.get('include_history') === '1';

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
    if (!user) return NextResponse.json({ identity: null, history: [], summary: null });

    const { data } = await admin.from('club_identities').select('*').eq('user_id', user.id).maybeSingle();
    if (!includeHistory) {
      return NextResponse.json({ identity: data ?? null });
    }

    const [{ data: parts }, { data: squads }, { data: feed }, { data: profile }] = await Promise.all([
      admin.from('room_participants').select('id, room_id, club_name, budget_starting, budget_remaining').eq('user_id', user.id),
      admin.from('squads').select('id, name, formation, updated_at').eq('user_id', user.id).order('updated_at', { ascending: false }).limit(10),
      admin.from('community_feed').select('id, event_type, title, detail, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(15),
      admin.from('profiles').select('achievements, stats, manager_level, reputation_points').eq('id', user.id).maybeSingle(),
    ]);

    const partIds = (parts ?? []).map((p) => p.id);
    const { data: purchases } = partIds.length
      ? await admin
          .from('purchases')
          .select('id, price, purchased_at, player:players(common_name, position)')
          .in('participant_id', partIds)
          .order('purchased_at', { ascending: false })
          .limit(20)
      : { data: [] };

    const history = [
      ...(purchases ?? []).map((pur) => {
        const pl = pur.player as unknown as { common_name?: string; position?: string } | null;
        return {
          id: `pur-${pur.id}`,
          type: 'purchase',
          title: `Signed ${pl?.common_name ?? 'Player'} (${pl?.position ?? 'PRO'})`,
          detail: `Confirmed auction transfer for €${pur.price}M`,
          at: pur.purchased_at,
        };
      }),
      ...(squads ?? []).map((sq) => ({
        id: `sq-${sq.id}`,
        type: 'squad',
        title: `Saved Tactical Squad: ${sq.name}`,
        detail: `Formation ${sq.formation}`,
        at: sq.updated_at,
      })),
      ...(feed ?? []).map((f) => ({
        id: `fd-${f.id}`,
        type: f.event_type,
        title: f.title,
        detail: f.detail,
        at: f.created_at,
      })),
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 25);

    const totalRemaining = (parts ?? []).reduce((s, p) => s + (p.budget_remaining ?? 0), 0);
    const totalStarting = (parts ?? []).reduce((s, p) => s + (p.budget_starting ?? 0), 0);

    return NextResponse.json({
      identity: data ?? null,
      history,
      summary: {
        roomsCount: (parts ?? []).length,
        purchasesCount: (purchases ?? []).length,
        squadsCount: (squads ?? []).length,
        totalRemaining,
        totalSpent: Math.max(0, totalStarting - totalRemaining),
        achievements: Array.isArray(profile?.achievements) ? profile.achievements : [],
        managerLevel: profile?.manager_level ?? 1,
        reputationPoints: profile?.reputation_points ?? 0,
      },
    });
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
