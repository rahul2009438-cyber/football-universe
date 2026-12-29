import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const ImportPlayerSchema = z.object({
  full_name: z.string().min(2),
  common_name: z.string().min(2).optional(),
  nationality: z.string().min(2),
  nationality_code: z.string().length(2),
  position: z.enum(['GK', 'DEF', 'MID', 'FWD']),
  secondary_positions: z.array(z.string()).optional(),
  preferred_foot: z.string().optional(),
  club_name: z.string().min(2),
  league_name: z.string().min(2),
  card_category: z
    .enum(['Gold Elite', 'Legendary', 'Icon', 'Blue All-Star', 'Common', 'Special Edition'])
    .default('Common'),
  is_retired: z.boolean().default(false),
  birth_year: z.number().int().min(1900).max(2012).optional(),
  portrait_url: z.string().url().optional().nullable(),
  data_source: z.string().min(2).default('Authorized Dataset Import'),
  image_license: z.string().min(2).default('User-Verified Authorized License'),
  base_auction_value: z.number().int().min(5).max(150).default(25),
  tactical_role: z.string().optional(),
  playstyle_tags: z.array(z.string()).optional(),
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function POST(req: NextReque|Ý) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required to import authorized datasets' }, { status: 401 });
    }
    const rl = checkRateLimit(`import_players:${user.id}`, 15, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const rawItems = Array.isArray(body) ? body : Array.isArray(body?.players) ? body.players : null;
    const updateExisting = Boolean(body?.update_existing);

    if (!rawItems || rawItems.length === 0 || rawItems.length > 100) {
      return NextResponse.json(
        { error: 'Provide a non-empty players array (max 100 records per batch).' },
        { status: 400 },
      );
    }

    const validRows: Record<string, unknown>[] = [];
    const failedRecords: { index: number; name?: string; reason: string }[] = [];
    const batchSeenIds = new Set<string>();
    const duplicateInBatch: string[] = [];

    for (let i = 0; i < rawItems.length; i++) {
      const raw = rawItems[i];
      if (raw && typeof raw === 'object' && ('ovr' in raw || 'overall_rating' in raw)) {
        failedRecords.push({
          index: i,
          name: String((raw as Record<string, unknown>).full_name ?? ''),
          reason: 'OVR / overall_rating fields are prohibited by Zero-OVR policy',
        });
        continue;
      }

      const parsed = ImportPlayerSchema.safeParse(raw);
      if (!parsed.success) {
        failedRecords.push({
          index: i,
          name: typeof raw?.full_name === 'string' ? raw.full_name : `Record #${i + 1}`,
          reason: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
        });
        continue;
      }

      const p = parsed.data;
      const name = p.common_name ?? p.full_name;
      const pid = slugify(`${name}-${p.nationality_code}`);

      if (batchSeenIds.has(pid)) {
        duplicateInBatch.push(name);
        continue;
      }
      batchSeenIds.add(pid);

      validRows.push({
        id: pid,
        slug: pid,
        full_name: p.full_name,
        common_name: name,
        nationality: p.nationality,
        nationality_code: p.nationality_code.toUpperCase(),
        birth_year: p.birth_year ?? null,
        age: p.birth_year && !p.is_retired ? Math.max(16, 2026 - p.birth_year) : null,
        is_retired: p.is_retired,
        era: p.is_retired ? 'modern-legend' : 'active',
        position: p.position,
        secondary_positions: p.secondary_positions ?? [],
        preferred_foot: p.preferred_foot ?? 'Right',
        club_id: null,
        club_name: p.club_name,
        league_id: null,
        league_name: p.league_name,
        card_category: p.card_category,
        portrait_url: p.portrait_url ?? null,
        image_license: p.image_license,
        image_attribution: `Imported by manager ${user.id.slice(0, 6)}`,
        data_source: p.data_source,
        base_auction_value: p.base_auction_value,
        attributes: {
          tactical_role: p.tactical_role ?? `${p.position} Specialist`,
          playstyle_tags: p.playstyle_tags ?? [],
          bio_summary: `${name} (${p.nationality}) â€” imported via ${p.data_source}.`,
        },
      });
    }

    const admin = createAdminClient();
    const candidateIds = validRows.map((r) => r.id as string);
    const candidateNames = validRows.map((r) => r.full_name as string);
    const [{ data: existingById }, { data: existingByName }] = candidateIds.length
      ? await Promise.all([
          admin.from('players').select('id, full_name, common_name, nationality_code').in('id', candidateIds),
          admin.from('players').select('id, full_name, common_name, nationality_code').in('full_name', candidateNames),
        ])
      : [{ data: [] }, { data: [] }];

    const existingIdSet = new Set((existingById ?? []).map((r) => r.id));
    const existingNameNatSet = new Set(
      (existingByName ?? []).map((r) => `${String(r.full_name).toLowerCase()}::${String(r.nationality_code).toUpperCase()}`),
    );

    const isExistingDup = (r: Record<string, unknown>) =>
      existingIdSet.has(r.id as string) ||
      existingNameNatSet.has(`${String(r.full_name).toLowerCase()}::${String(r.nationality_code).toUpperCase()}`);

    const duplicateExisting = validRows.filter(isExistingDup).map((r) => r.common_name as string);

    const rowsToWrite = updateExisting ? validRows : validRows.filter((r) => !isExistingDup(r));

    if (rowsToWrite.length > 0) {
      const { error } = await admin.from('players').upsert(rowsToWrite, { onConflict: 'id' });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      importedCount: rowsToWrite.length,
      duplicatesSkipped: updateExisting ? duplicateInBatch : [...duplicateInBatch, ...duplicateExisting],
      updatedCount: updateExisting ? duplicateExisting.length : 0,
      failedCount: failedRecords.length,
      failedRecords,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Import failed' }, { status: 500 });
  }
}
