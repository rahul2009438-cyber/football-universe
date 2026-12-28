import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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

const ImportBatchSchema = z.object({
  players: z.array(ImportPlayerSchema).min(1).max(100),
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required to import authorized datasets' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = ImportBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid dataset payload', details: parsed.error.flatten() }, { status: 400 });
    }

    const rows = parsed.data.players.map((p) => {
      const name = p.common_name ?? p.full_name;
      const pid = slugify(`${name}-${p.nationality_code}`);
      return {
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
          bio_summary: `${name} (${p.nationality}) — imported via ${p.data_source}.`,
        },
      };
    });

    const admin = createAdminClient();
    const { error } = await admin.from('players').upsert(rows, { onConflict: 'id' });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, importedCount: rows.length });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Import failed' }, { status: 500 });
  }
}