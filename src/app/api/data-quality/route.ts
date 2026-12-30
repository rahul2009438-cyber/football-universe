import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const rl = checkRateLimit(`data_quality:${getClientIp(req)}`, 30, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const admin = createAdminClient();
    const allPlayers: {
      id: string;
      full_name: string;
      common_name: string;
      portrait_url: string | null;
      birth_year: number | null;
      career_info: string | null;
      is_retired: boolean;
      position: string;
      league_id: string | null;
      attributes: Record<string, unknown> | null;
    }[] = [];

    for (let from = 0; from < 3000; from += 1000) {
      const { data, error } = await admin
        .from('players')
        .select('id, full_name, common_name, portrait_url, birth_year, career_info, is_retired, position, league_id, attributes')
        .range(from, from + 999);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!data || data.length === 0) break;
      allPlayers.push(...data);
      if (data.length < 1000) break;
    }

    const allClubs: { id: string; name: string; logo_url: string | null; is_official_crest: boolean; country: string }[] = [];
    for (let from = 0; from < 3000; from += 1000) {
      const { data } = await admin
        .from('clubs')
        .select('id, name, logo_url, is_official_crest, country')
        .range(from, from + 999);
      if (!data || data.length === 0) break;
      allClubs.push(...data);
      if (data.length < 1000) break;
    }

    const { count: leaguesCount } = await admin.from('leagues').select('id', { count: 'exact', head: true });

    const seenNames = new Map<string, string[]>();
    let missingPortraits = 0;
    let missingBirthYear = 0;
    let missingCareerInfo = 0;
    let invalidPortraitProtocol = 0;
    let ovrViolations = 0;
    const issues: { id: string; name: string; issue: string }[] = [];

    for (const p of allPlayers) {
      const norm = p.full_name.trim().toLowerCase();
      const arr = seenNames.get(norm) ?? [];
      arr.push(p.id);
      seenNames.set(norm, arr);

      if (!p.portrait_url) {
        missingPortraits += 1;
        issues.push({ id: p.id, name: p.common_name, issue: 'Missing portrait URL' });
      } else if (!p.portrait_url.startsWith('http') && !p.portrait_url.startsWith('/')) {
        invalidPortraitProtocol += 1;
        issues.push({ id: p.id, name: p.common_name, issue: 'Invalid portrait URL scheme' });
      }

      if (p.birth_year === null) {
        missingBirthYear += 1;
        issues.push({ id: p.id, name: p.common_name, issue: 'Missing verified birth_year' });
      }
      if (!p.career_info) {
        missingCareerInfo += 1;
        issues.push({ id: p.id, name: p.common_name, issue: 'Missing career_info summary' });
      }
      if (p.attributes && ('ovr' in p.attributes || 'overall_rating' in p.attributes)) {
        ovrViolations += 1;
      }
    }

    const duplicateNames = [...seenNames.entries()]
      .filter(([, ids]) => ids.length > 1)
      .map(([name, ids]) => ({ name, ids }));

    const officialCrests = allClubs.filter((c) => c.is_official_crest && c.logo_url).length;
    const customIdentityClubs = allClubs.length - officialCrests;

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      players: {
        total: allPlayers.length,
        active: allPlayers.filter((p) => !p.is_retired).length,
        retired: allPlayers.filter((p) => p.is_retired).length,
        missingPortraits,
        invalidPortraitProtocol,
        missingBirthYear,
        missingCareerInfo,
        duplicateCount: duplicateNames.length,
        duplicateNames: duplicateNames.slice(0, 15),
        ovrViolations,
        completenessPct:
          allPlayers.length > 0
            ? Number(
                (
                  ((allPlayers.length * 3 - missingPortraits - missingBirthYear - missingCareerInfo) /
                    (allPlayers.length * 3)) *
                  100
                ).toFixed(2),
              )
            : 100,
      },
      clubs: {
        total: allClubs.length,
        officialCrests,
        customAlternativeIdentities: customIdentityClubs,
        countriesCount: new Set(allClubs.map((c) => c.country)).size,
        leaguesCount: leaguesCount ?? 0,
      },
      issues: issues.slice(0, 30),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Data quality scan failed' }, { status: 500 });
  }
}
