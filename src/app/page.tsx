import { HomeDashboardClient } from '@/components/HomeDashboardClient';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AuctionEventRecord, Club, CommunityFeedItem, Player } from '@/types/football';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const admin = createAdminClient();
  const [
    { count: totalPlayers },
    { count: activePlayers },
    { count: retiredPlayers },
    { count: totalClubs },
    { count: totalLeagues },
    { data: legends },
    { data: activeStars },
    { data: featuredClubs },
    { data: rooms },
    { data: events },
    { data: feed },
  ] = await Promise.all([
    admin.from('players').select('id', { count: 'exact', head: true }),
    admin.from('players').select('id', { count: 'exact', head: true }).eq('is_retired', false),
    admin.from('players').select('id', { count: 'exact', head: true }).eq('is_retired', true),
    admin.from('clubs').select('id', { count: 'exact', head: true }),
    admin.from('leagues').select('id', { count: 'exact', head: true }),
    admin.from('players').select('*').eq('is_retired', true).order('base_auction_value', { ascending: false }).limit(4),
    admin.from('players').select('*').eq('is_retired', false).order('base_auction_value', { ascending: false }).limit(4),
    admin.from('clubs').select('*').eq('is_official_crest', true).limit(6),
    admin
      .from('auction_rooms')
      .select('id, room_code, name, mode, status, region, created_at')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(6),
    admin.from('auction_events').select('*').order('starts_at', { ascending: true }).limit(6),
    admin.from('community_feed').select('*').order('created_at', { ascending: false }).limit(6),
  ]);

  return (
    <HomeDashboardClient
      stats={{
        totalPlayers: totalPlayers ?? 0,
        activePlayers: activePlayers ?? 0,
        retiredPlayers: retiredPlayers ?? 0,
        totalClubs: totalClubs ?? 0,
        totalLeagues: totalLeagues ?? 0,
      }}
      legends={(legends ?? []) as Player[]}
      activeStars={(activeStars ?? []) as Player[]}
      featuredClubs={(featuredClubs ?? []) as Club[]}
      rooms={rooms ?? []}
      events={(events ?? []) as AuctionEventRecord[]}
      feed={(feed ?? []) as CommunityFeedItem[]}
    />
  );
}
