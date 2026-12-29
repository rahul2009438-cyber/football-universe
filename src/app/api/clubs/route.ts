import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const admin = createAdminClient();
    const { searchParams } = new URL(req.url);
    const rawSearch = (searchParams.get('q') ?? '').trim();
    const search = rawSearch.replace(/[,()]/g, ' ').trim();
    const league = (searchParams.get('league') ?? '').trim();

    let clubQuery = admin.from('clubs').select('*').order('name');
    if (search) {
      clubQuery = clubQuery.or(`name.ilike.%${search}%,country.ilike.%${search}%,stadium.ilike.%${search}%`);
    }
    if (league && league !== 'ALL') {
      clubQuery = clubQuery.eq('league_id', league);
    }

    const [{ data: clubs, error: clubErr }, { data: leagues, error: leagueErr }] = await Promise.all([
      clubQuery,
      admin.from('leagues').select('*').order('name'),
    ]);

    if (clubErr || leagueErr) {
      return NextResponse.json({ error: clubErr?.message ?? leagueErr?.message }, { status: 500 });
    }

    return NextResponse.json({ clubs: clubs ?? [], leagues: leagues ?? [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to load clubs' }, { status: 500 });
  }
}
