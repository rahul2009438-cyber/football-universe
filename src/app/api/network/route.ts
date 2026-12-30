import { NextRequest, NextResponse } from 'next/server';
import { COUNTRY_COMMUNITIES } from '@/lib/i18n';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`network:${getClientIp(req)}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { searchParams } = new URL(req.url);
    const region = (searchParams.get('region') ?? 'All').trim();
    const language = (searchParams.get('language') ?? 'all').trim();
    const country = (searchParams.get('country') ?? '').trim();
    const q = (searchParams.get('q') ?? '').trim().replace(/[,()]/g, ' ').trim();

    const admin = createAdminClient();

    const [
      { data: rooms },
      { data: events },
      { data: profiles },
      { data: identities },
      { data: rankings },
      { data: participants },
      { data: collections },
      { data: feed },
      { data: clubs },
    ] = await Promise.all([
      admin
        .from('auction_rooms')
        .select('id, room_code, name, host_user_id, visibility, mode, ai_difficulty, status, config, current_queue_index, player_queue, region, language, is_featured, scheduled_at, completed_at, created_at')
        .order('created_at', { ascending: false })
        .limit(60),
      admin.from('auction_events').select('*').order('starts_at', { ascending: true }).limit(30),
      admin
        .from('profiles')
        .select('id, username, display_name, preferred_club_id, bio, country, is_public, reputation_points, manager_level, achievements, stats, preferences, created_at')
        .eq('is_public', true)
        .limit(120),
      admin
        .from('club_identities')
        .select('user_id, custom_name, base_club_id, primary_color, secondary_color, accent_color, stadium_name, motto, is_public')
        .eq('is_public', true),
      admin
        .from('rankings')
        .select('participant_id, overall_rank, metrics, category_awards')
        .order('created_at', { ascending: false })
        .limit(250),
      admin
        .from('room_participants')
        .select('id, room_id, user_id, manager_name, club_name, club_id, budget_starting, budget_remaining, total_spent, squad_count, is_ai')
        .eq('is_ai', false)
        .limit(250),
      admin
        .from('player_collections')
        .select('user_id, player_id, player:players(card_category, is_retired)')
        .limit(400),
      admin.from('community_feed').select('*').order('created_at', { ascending: false }).limit(50),
      admin.from('clubs').select('id, name, short_name, country, league_id, logo_url, is_official_crest').limit(1000),
    ]);

    const roomIds = (rooms ?? []).map((r) => r.id);
    const { data: roomMemberships } =
      user && roomIds.length
        ? await admin.from('room_participants').select('room_id, user_id').eq('user_id', user.id).in('room_id', roomIds)
        : { data: [] };
    const memberRoomSet = new Set((roomMemberships ?? []).map((m) => m.room_id));

    const visibleRooms = (rooms ?? []).filter((r) => {
      if (r.visibility === 'public') return true;
      if (!user) return false;
      return r.host_user_id === user.id || memberRoomSet.has(r.id);
    });

    const filteredRooms = visibleRooms.filter((r) => {
      const rRegion = r.region || 'Global';
      const rLang = r.language || 'en';
      if (region !== 'All' && region !== 'Global' && rRegion !== region && rRegion !== 'Global') return false;
      if (language !== 'all' && rLang !== language) return false;
      if (q && !r.name.toLowerCase().includes(q.toLowerCase()) && !r.room_code.toLowerCase().includes(q.toLowerCase())) {
        return false;
      }
      return true;
    });

    const filteredEvents = (events ?? []).filter((e) => {
      const eRegion = e.region || 'Global';
      const eLang = e.language || 'en';
      if (region !== 'All' && region !== 'Global' && eRegion !== region && eRegion !== 'Global') return false;
      if (language !== 'all' && eLang !== language) return false;
      if (q && !e.title.toLowerCase().includes(q.toLowerCase()) && !e.description.toLowerCase().includes(q.toLowerCase())) {
        return false;
      }
      return true;
    });

    const idMap = new Map((identities ?? []).map((i) => [i.user_id, i]));
    const publicProfileSet = new Set((profiles ?? []).map((p) => p.id));

    const managers = (profiles ?? [])
      .filter((p) => {
        if (country && p.country?.toLowerCase() !== country.toLowerCase()) return false;
        if (region !== 'All' && region !== 'Global') {
          const countryMeta = COUNTRY_COMMUNITIES.find((c) => c.country.toLowerCase() === (p.country ?? '').toLowerCase());
          const pReg = (p.preferences as Record<string, unknown> | null)?.region ?? countryMeta?.region ?? 'Global';
          if (pReg !== region && pReg !== 'Global') return false;
        }
        if (q) {
          const hay = `${p.display_name} ${p.username} ${p.country ?? ''} ${idMap.get(p.id)?.custom_name ?? ''}`.toLowerCase();
          if (!hay.includes(q.toLowerCase())) return false;
        }
        return true;
      })
      .map((p) => ({
        id: p.id,
        username: p.username,
        display_name: p.display_name,
        country: p.country ?? 'Global',
        preferred_club_id: p.preferred_club_id,
        bio: p.bio ?? '',
        reputation_points: p.reputation_points ?? 0,
        manager_level: p.manager_level ?? 1,
        achievements: Array.isArray(p.achievements) ? p.achievements : [],
        stats: p.stats ?? { auctions_played: 0, players_signed: 0, total_spent: 0 },
        club_identity: idMap.get(p.id) ?? null,
      }));

    // Build 6 Zero-OVR Leaderboards from real database records
    const partByUser = new Map<string, typeof participants>();
    for (const part of participants ?? []) {
      if (!part.user_id || !publicProfileSet.has(part.user_id)) continue;
      const arr = partByUser.get(part.user_id) ?? [];
      arr.push(part);
      partByUser.set(part.user_id, arr);
    }

    const rankByPart = new Map((rankings ?? []).map((r) => [r.participant_id, r]));
    const legendCountByUser = new Map<string, number>();
    for (const col of collections ?? []) {
      const pl = col.player as unknown as { card_category?: string; is_retired?: boolean } | null;
      if (pl && (pl.is_retired || pl.card_category === 'Icon' || pl.card_category === 'Legendary')) {
        legendCountByUser.set(col.user_id, (legendCountByUser.get(col.user_id) ?? 0) + 1);
      }
    }

    const leaderboardRows = (profiles ?? []).map((p) => {
      const parts = partByUser.get(p.id) ?? [];
      let bestComposite = 0;
      let wins = 0;
      let bestEfficiency = 0;
      for (const pt of parts) {
        const rk = rankByPart.get(pt.id);
        if (rk) {
          if (rk.overall_rank === 1) wins += 1;
          bestComposite = Math.max(bestComposite, Number(rk.metrics?.composite_index ?? 0));
          bestEfficiency = Math.max(bestEfficiency, Number(rk.metrics?.budget_efficiency_score ?? 0));
        } else if (pt.squad_count > 0) {
          const avgSpendRatio = pt.budget_starting > 0 ? Math.round((pt.budget_remaining / pt.budget_starting) * 40 + pt.squad_count * 4) : 0;
          bestEfficiency = Math.max(bestEfficiency, Math.min(95, avgSpendRatio));
        }
      }
      const statsObj = (p.stats ?? {}) as { auctions_played?: number; players_signed?: number; total_spent?: number };
      const auctionsPlayed = Math.max(Number(statsObj.auctions_played ?? 0), parts.length);
      const playersSigned = Math.max(
        Number(statsObj.players_signed ?? 0),
        parts.reduce((s, pt) => s + (pt.squad_count ?? 0), 0),
      );
      const achievementsCount = Array.isArray(p.achievements) ? p.achievements.length : 0;
      const legendsOwned = legendCountByUser.get(p.id) ?? 0;

      return {
        user_id: p.id,
        display_name: p.display_name,
        country: p.country ?? 'Global',
        club_name: idMap.get(p.id)?.custom_name ?? 'Independent Club',
        best_squad_index: bestComposite,
        auction_wins: wins,
        players_signed: playersSigned,
        budget_efficiency: bestEfficiency,
        auctions_played: auctionsPlayed,
        achievements_count: achievementsCount,
        legends_collected: legendsOwned,
        reputation_points: p.reputation_points ?? 0,
      };
    });

    const leaderboards = {
      best_squad_building: [...leaderboardRows].sort((a, b) => b.best_squad_index - a.best_squad_index || b.players_signed - a.players_signed).slice(0, 12),
      most_successful_auctions: [...leaderboardRows].sort((a, b) => b.auction_wins - a.auction_wins || b.players_signed - a.players_signed).slice(0, 12),
      best_budget_management: [...leaderboardRows].sort((a, b) => b.budget_efficiency - a.budget_efficiency || b.players_signed - a.players_signed).slice(0, 12),
      most_active_managers: [...leaderboardRows].sort((a, b) => b.auctions_played - a.auctions_played || b.reputation_points - a.reputation_points).slice(0, 12),
      community_achievements: [...leaderboardRows].sort((a, b) => b.achievements_count - a.achievements_count || b.reputation_points - a.reputation_points).slice(0, 12),
      legendary_collection: [...leaderboardRows].sort((a, b) => b.legends_collected - a.legends_collected || b.players_signed - a.players_signed).slice(0, 12),
    };

    // Privacy-respecting Global Activity Feed
    const feedItems = (feed ?? []).filter((f) => {
      if (!f.user_id) return true;
      const prof = (profiles ?? []).find((p) => p.id === f.user_id);
      if (!prof) return false;
      const prefs = (prof.preferences ?? {}) as { show_activity_public?: boolean };
      return prefs.show_activity_public !== false;
    });

    // Country Communities summary
    const countryCommunities = COUNTRY_COMMUNITIES.filter((c) => region === 'All' || region === 'Global' || c.region === region).map((c) => {
      const countryClubs = (clubs ?? []).filter((cl) => cl.country.toLowerCase().includes(c.country.toLowerCase()));
      const countryManagers = (profiles ?? []).filter((p) => (p.country ?? '').toLowerCase() === c.country.toLowerCase());
      return {
        ...c,
        club_count: countryClubs.length,
        manager_count: countryManagers.length,
        featured_clubs: countryClubs.slice(0, 4),
      };
    });

    return NextResponse.json({
      rooms: {
        featured: filteredRooms.filter((r) => r.is_featured || r.status === 'live').slice(0, 8),
        public_rooms: filteredRooms.filter((r) => r.visibility === 'public' && r.status !== 'completed').slice(0, 18),
        private_rooms: filteredRooms.filter((r) => r.visibility === 'private').slice(0, 12),
        completed_rooms: filteredRooms.filter((r) => r.status === 'completed').slice(0, 12),
      },
      events: filteredEvents,
      countryCommunities,
      managers: managers.slice(0, 36),
      leaderboards,
      feed: feedItems.slice(0, 25),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load Global Football Network' },
      { status: 500 },
    );
  }
}
