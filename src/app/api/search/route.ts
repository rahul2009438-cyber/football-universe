import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`search:${getClientIp(req)}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const { searchParams } = new URL(req.url);
    const rawQ = (searchParams.get('q') ?? '').trim();
    const q = rawQ.replace(/[,()]/g, ' ').trim();
    if (!q || q.length < 2) {
      return NextResponse.json({ players: [], clubs: [], managers: [], rooms: [], squads: [], events: [] });
    }

    const admin = createAdminClient();

    const [
      { data: players },
      { data: clubs },
      { data: managers },
      { data: rooms },
      { data: squads },
      { data: events },
    ] = await Promise.all([
      admin
        .from('players')
        .select('id, common_name, full_name, position, club_name, nationality, nationality_code, card_category, base_auction_value, portrait_url')
        .or(`common_name.ilike.%${q}%,full_name.ilike.%${q}%,club_name.ilike.%${q}%,nationality.ilike.%${q}%`)
        .order('base_auction_value', { ascending: false })
        .limit(8),
      admin
        .from('clubs')
        .select('id, name, short_name, country, league_id, logo_url, is_official_crest, primary_color, secondary_color, accent_color')
        .or(`name.ilike.%${q}%,short_name.ilike.%${q}%,country.ilike.%${q}%`)
        .limit(8),
      admin
        .from('profiles')
        .select('id, username, display_name, preferred_club_id')
        .eq('is_public', true)
        .or(`display_name.ilike.%${q}%,username.ilike.%${q}%`)
        .limit(6),
      admin
        .from('auction_rooms')
        .select('id, room_code, name, status, mode, visibility')
        .eq('visibility', 'public')
        .or(`name.ilike.%${q}%,room_code.ilike.%${q}%`)
        .order('created_at', { ascending: false })
        .limit(6),
      admin
        .from('squads')
        .select('id, name, formation, tactical_style, room_id, user_id')
        .ilike('name', `%${q}%`)
        .limit(6),
      admin
        .from('auction_events')
        .select('id, title, description, theme_pool_mode, region, status')
        .or(`title.ilike.%${q}%,description.ilike.%${q}%,region.ilike.%${q}%`)
        .limit(6),
    ]);

    return NextResponse.json({
      players: players ?? [],
      clubs: clubs ?? [],
      managers: managers ?? [],
      rooms: rooms ?? [],
      squads: squads ?? [],
      events: events ?? [],
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Global search failed' }, { status: 500 });
  }
}
