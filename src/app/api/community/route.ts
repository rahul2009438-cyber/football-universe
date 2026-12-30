import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const CommunityPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('follow'),
    following_user_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal('unfollow'),
    following_user_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal('create_event'),
    title: z.string().min(3).max(80),
    description: z.string().max(240).optional().default(''),
    theme: z.string().max(60).optional().default('Mixed Universe'),
    pool_mode: z.enum(['legends_only', 'present_stars', 'mixed_universe', 'classic_random', 'custom']).default('mixed_universe'),
    visibility: z.enum(['public', 'private']).default('public'),
  }),
  z.object({
    action: z.literal('create_post'),
    title: z.string().min(3).max(90),
    detail: z.string().min(3).max(320),
    club_name: z.string().min(2).max(60).optional(),
  }),
  z.object({
    action: z.literal('react_post'),
    post_id: z.string().uuid(),
    emoji: z.enum(['🔥', '👏', '💎', '🏆']),
  }),
]);

function computeLevel(xp: number): { level: number; title: string; nextLevelXp: number; progressPct: number } {
  const tiers = [
    { min: 0, max: 100, level: 1, title: 'Academy Scout' },
    { min: 100, max: 250, level: 2, title: 'Technical Director' },
    { min: 250, max: 500, level: 3, title: 'Transfer Architect' },
    { min: 500, max: 900, level: 4, title: 'Continental Strategist' },
    { min: 900, max: 1500, level: 5, title: 'Global Universe Icon' },
  ];
  const tier = tiers.find((t) => xp < t.max) ?? tiers[tiers.length - 1];
  const span = Math.max(1, tier.max - tier.min);
  const progressPct = Math.min(100, Math.round(((xp - tier.min) / span) * 100));
  return { level: tier.level, title: tier.title, nextLevelXp: tier.max, progressPct };
}

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const admin = createAdminClient();
    const [
      { data: publicClubs },
      { data: profiles },
      { data: allHumanParts },
      { data: allPurchases },
      { data: allSquads },
      { data: allFollows },
      { data: events },
      { data: feed },
    ] = await Promise.all([
      admin.from('club_identities').select('*').eq('is_public', true).order('updated_at', { ascending: false }).limit(30),
      admin.from('profiles').select('id, username, display_name, avatar_url'),
      admin.from('room_participants').select('id, room_id, user_id, manager_name, club_name, club_id, budget_starting, budget_remaining').eq('is_ai', false),
      admin.from('purchases').select('participant_id, price'),
      admin.from('squads').select('user_id, formation'),
      admin.from('manager_follows').select('follower_user_id, following_user_id'),
      admin.from('auction_events').select('*').order('created_at', { ascending: false }).limit(20),
      admin.from('community_feed').select('*').order('created_at', { ascending: false }).limit(40),
    ]);

    const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const partPurchases = new Map<string, { count: number; spent: number }>();
    for (const pur of allPurchases ?? []) {
      const prev = partPurchases.get(pur.participant_id) ?? { count: 0, spent: 0 };
      partPurchases.set(pur.participant_id, { count: prev.count + 1, spent: prev.spent + (pur.price ?? 0) });
    }

    const followerCounts = new Map<string, number>();
    const myFollows: string[] = [];
    for (const f of allFollows ?? []) {
      followerCounts.set(f.following_user_id, (followerCounts.get(f.following_user_id) ?? 0) + 1);
      if (user && f.follower_user_id === user.id) myFollows.push(f.following_user_id);
    }

    // Aggregate per real authenticated manager (Zero OVR — purely auction achievements & squad building)
    const managerStats = new Map<
      string,
      {
        userId: string;
        managerName: string;
        clubName: string;
        roomsCount: number;
        totalPurchases: number;
        totalSpent: number;
        savedSquads: number;
        followers: number;
        xp: number;
      }
    >();

    for (const p of allHumanParts ?? []) {
      if (!p.user_id) continue;
      const cur = managerStats.get(p.user_id) ?? {
        userId: p.user_id,
        managerName: profMap.get(p.user_id)?.display_name ?? p.manager_name,
        clubName: p.club_name,
        roomsCount: 0,
        totalPurchases: 0,
        totalSpent: 0,
        savedSquads: 0,
        followers: followerCounts.get(p.user_id) ?? 0,
        xp: 0,
      };
      const stat = partPurchases.get(p.id) ?? { count: 0, spent: 0 };
      cur.roomsCount += 1;
      cur.totalPurchases += stat.count;
      cur.totalSpent += stat.spent;
      cur.clubName = p.club_name || cur.clubName;
      managerStats.set(p.user_id, cur);
    }

    for (const sq of allSquads ?? []) {
      if (!sq.user_id) continue;
      const cur = managerStats.get(sq.user_id);
      if (cur) cur.savedSquads += 1;
    }

    const leaderboard = [...managerStats.values()]
      .map((m) => {
        const xp = m.roomsCount * 45 + m.totalPurchases * 15 + m.savedSquads * 25 + m.followers * 10;
        const lvl = computeLevel(xp);
        return { ...m, xp, ...lvl };
      })
      .sort((a, b) => b.xp - a.xp || b.totalPurchases - a.totalPurchases)
      .slice(0, 25);

    const showcases = (publicClubs ?? []).map((c) => {
      const prof = profMap.get(c.user_id);
      const stat = leaderboard.find((l) => l.userId === c.user_id);
      return {
        ...c,
        manager_name: prof?.display_name ?? prof?.username ?? 'Club Manager',
        followers: followerCounts.get(c.user_id) ?? 0,
        purchases: stat?.totalPurchases ?? 0,
        rooms_played: stat?.roomsCount ?? 0,
        level: stat?.level ?? 1,
        level_title: stat?.title ?? 'Academy Scout',
      };
    });

    // Current user progression & Trophy Cabinet
    let myProgression = null;
    if (user) {
      const myStat = managerStats.get(user.id);
      const myIdentity = (publicClubs ?? []).find((c) => c.user_id === user.id);
      const xp =
        (myStat?.roomsCount ?? 0) * 45 +
        (myStat?.totalPurchases ?? 0) * 15 +
        (myStat?.savedSquads ?? 0) * 25 +
        (followerCounts.get(user.id) ?? 0) * 10 +
        (myIdentity ? 30 : 0);
      const lvl = computeLevel(xp);
      const trophies = [
        {
          id: 'first-signing',
          title: 'First Auction Signing',
          unlocked: (myStat?.totalPurchases ?? 0) >= 1,
          detail: 'Win your first player lot in a verified auction room.',
        },
        {
          id: 'squad-eleven',
          title: 'Complete Starting XI',
          unlocked: (myStat?.totalPurchases ?? 0) >= 11,
          detail: 'Accumulate 11+ verified player signings across auction rooms.',
        },
        {
          id: 'tactical-architect',
          title: 'Tactical Architect',
          unlocked: (myStat?.savedSquads ?? 0) >= 1,
          detail: 'Save a tactical formation arrangement from owned signings.',
        },
        {
          id: 'club-founder',
          title: 'Public Club Showcase',
          unlocked: Boolean(myIdentity),
          detail: 'Publish your custom Club Identity and kit designs publicly.',
        },
        {
          id: 'multi-room-veteran',
          title: 'Multi-Room Veteran',
          unlocked: (myStat?.roomsCount ?? 0) >= 3,
          detail: 'Enter 3 or more Football Universe auction rooms.',
        },
      ];
      myProgression = {
        xp,
        ...lvl,
        roomsCount: myStat?.roomsCount ?? 0,
        totalPurchases: myStat?.totalPurchases ?? 0,
        savedSquads: myStat?.savedSquads ?? 0,
        followers: followerCounts.get(user.id) ?? 0,
        following: myFollows.length,
        trophies,
      };
    }

    return NextResponse.json({
      showcases,
      leaderboard,
      events: events ?? [],
      feed: feed ?? [],
      myFollows,
      myProgression,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Community fetch failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });

    const body = await req.json();
    const parsed = CommunityPostSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid community request' }, { status: 400 });

    const admin = createAdminClient();
    const { data: prof } = await admin.from('profiles').select('display_name, username').eq('id', user.id).maybeSingle();
    const actorName = prof?.display_name ?? prof?.username ?? user.email?.split('@')[0] ?? 'Manager';

    if (parsed.data.action === 'follow') {
      if (parsed.data.following_user_id === user.id) {
        return NextResponse.json({ error: 'You cannot follow yourself' }, { status: 400 });
      }
      const { error } = await admin
        .from('manager_follows')
        .upsert(
          { follower_user_id: user.id, following_user_id: parsed.data.following_user_id },
          { onConflict: 'follower_user_id,following_user_id' },
        );
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, following: true });
    }

    if (parsed.data.action === 'unfollow') {
      await admin
        .from('manager_follows')
        .delete()
        .eq('follower_user_id', user.id)
        .eq('following_user_id', parsed.data.following_user_id);
      return NextResponse.json({ ok: true, following: false });
    }

    if (parsed.data.action === 'create_event') {
      const { data: ev, error } = await admin
        .from('auction_events')
        .insert({
          title: parsed.data.title.trim(),
          description: parsed.data.description.trim(),
          host_user_id: user.id,
          theme_pool_mode: parsed.data.pool_mode,
          status: 'open',
        })
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await admin.from('community_feed').insert({
        user_id: user.id,
        event_type: 'event',
        club_name: actorName,
        title: `Created Auction Event: ${ev.title}`,
        detail: `${actorName} launched a ${parsed.data.pool_mode.replace('_', ' ')} themed community auction event.`,
        metadata: { event_id: ev.id, pool_mode: parsed.data.pool_mode },
      });

      return NextResponse.json({ ok: true, event: ev });
    }

    if (parsed.data.action === 'create_post') {
      const { data: post, error } = await admin
        .from('community_feed')
        .insert({
          user_id: user.id,
          event_type: 'milestone',
          club_name: parsed.data.club_name ?? actorName,
          title: parsed.data.title.trim(),
          detail: parsed.data.detail.trim(),
          reactions: {},
        })
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, post });
    }

    if (parsed.data.action === 'react_post') {
      const { data: post } = await admin
        .from('community_feed')
        .select('id, reactions')
        .eq('id', parsed.data.post_id)
        .maybeSingle();
      if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      const current = (post.reactions ?? {}) as Record<string, number>;
      const next = { ...current, [parsed.data.emoji]: (Number(current[parsed.data.emoji]) || 0) + 1 };
      const { error } = await admin.from('community_feed').update({ reactions: next }).eq('id', post.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, reactions: next });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Community action failed' }, { status: 500 });
  }
}
