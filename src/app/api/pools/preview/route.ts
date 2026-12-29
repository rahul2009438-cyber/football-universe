import { buildAuctionPlayerPool } from '@/lib/pool-engine';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Player, RoomConfig } from '@/types/football';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Partial<RoomConfig>;
    const admin = createAdminClient();

    // Load all verified players safely via paginated range loop
    const allPlayers: Player[] = [];
    for (let from = 0; from < 3000; from += 1000) {
      const { data, error } = await admin.from('players').select('*').range(from, from + 999);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!data || data.length === 0) break;
      allPlayers.push(...(data as Player[]));
      if (data.length < 1000) break;
    }

    const result = buildAuctionPlayerPool(allPlayers, body);
    return NextResponse.json({
      ...result,
      // Keep payload light while returning preview cards & IDs
      previewPlayers: result.previewPlayers.slice(0, 60),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Pool preview failed' },
      { status: 500 },
    );
  }
}
