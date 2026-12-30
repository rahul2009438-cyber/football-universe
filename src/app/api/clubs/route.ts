import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`clubs:${getClientIp(req)}`, 60, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const admin = createAdminClient();
    const { searchParams } = new URL(req.url);
    const rawSearch = (searchParams.get('q') ?? '').trim();
    const search = rawSearch.replace(/[,()]/g, ' ').trim();
    const league = (searchParams.get('league') ?? '').trim();

    async function fetchAllClubs() {
      const pageSize = 1000;
      const all = [];
      for (let from = 0; from < 4000; from += pageSize) {
        let clubQuery = admin.from('clubs').select('*').order('name').range(from, from + pageSize - 1);
        if (search) {
          clubQuery = clubQuery.or(`name.ilike.%${search}%,country.ilike.%${search}%,stadium.ilike.%${search}%`);
        }
        if (league && league !== 'ALL') {
          clubQuery = clubQuery.eq('league_id', league);
        }
        const { data, error } = await clubQuery;
        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
      }
      return all;
    }

    const [clubs, { data: leagues, error: leagueErr }] = await Promise.all([
      fetchAllClubs(),
      admin.from('leagues').select('*').order('tier').order('name'),
    ]);

    if (leagueErr) {
      return NextResponse.json({ error: leagueErr.message }, { status: 500 });
    }

    return NextResponse.json({ clubs, leagues: leagues ?? [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to load clubs' }, { status: 500 });
  }
}
