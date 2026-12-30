import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`players:${getClientIp(req)}`, 90, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const admin = createAdminClient();
    const { searchParams } = new URL(req.url);

    const rawSearch = (searchParams.get('q') ?? '').trim();
    const search = rawSearch.replace(/[,()]/g, ' ').trim();
    const position = (searchParams.get('position') ?? '').trim();
    const league = (searchParams.get('league') ?? '').trim();
    const category = (searchParams.get('category') ?? '').trim();
    const era = (searchParams.get('era') ?? '').trim();
    const nationality = (searchParams.get('nationality') ?? '').trim();
    const sort = searchParams.get('sort') ?? 'base_auction_value';
    const order = searchParams.get('order') === 'asc';
    const page = Math.max(1, Number(searchParams.get('page') ?? '1'));
    const limit = Math.min(60, Math.max(1, Number(searchParams.get('limit') ?? '24')));

    let query = admin.from('players').select('*', { count: 'exact' });

    if (search) {
      query = query.or(
        `common_name.ilike.%${search}%,full_name.ilike.%${search}%,club_name.ilike.%${search}%,nationality.ilike.%${search}%`,
      );
    }
    if (position && position !== 'ALL') {
      query = query.eq('position', position);
    }
    if (league && league !== 'ALL') {
      query = query.eq('league_id', league);
    }
    if (category && category !== 'ALL') {
      query = query.eq('card_category', category);
    }
    if (era === 'retired') {
      query = query.eq('is_retired', true);
    } else if (era === 'active') {
      query = query.eq('is_retired', false);
    }
    if (nationality && nationality !== 'ALL') {
      query = query.ilike('nationality', `%${nationality}%`);
    }

    const allowedSort = ['base_auction_value', 'common_name', 'birth_year', 'nationality'];
    const sortCol = allowedSort.includes(sort) ? sort : 'base_auction_value';
    query = query.order(sortCol, { ascending: order });

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const { data, count, error } = await query.range(from, to);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        players: data ?? [],
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil((count ?? 0) / limit)),
      },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } },
    );
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to fetch players' }, { status: 500 });
  }
}
