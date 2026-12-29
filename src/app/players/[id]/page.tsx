import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Award, ExternalLink, Shield, Sparkles } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { CurrencyValue } from '@/components/CurrencyValue';
import { PlayerProfileActions, PlayerProfilePortrait } from '@/components/PlayerProfileVisuals';
import { CARD_CATEGORY_STYLES, POSITION_COLORS, isoToFlag } from '@/lib/constants';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Club, Player } from '@/types/football';

const ERA_DISPLAY: Record<string, string> = {
  active: 'Active Era',
  'modern-legend': 'Modern Legend (2000–2024)',
  'classic-icon': 'Classic Football Icon (Pre-2000)',
};

export const dynamic = 'force-dynamic';

export default async function PlayerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  const { data } = await admin.from('players').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();

  const player = data as Player;
  const [{ data: clubData }, { data: purchasesData }, { data: publicRooms }] = await Promise.all([
    player.club_id ? admin.from('clubs').select('*').eq('id', player.club_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from('purchases').select('id').eq('player_id', player.id),
    admin
      .from('auction_rooms')
      .select('room_code, status, current_player_id, player_queue, unsold_queue')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(15),
  ]);
  const club = (clubData as Club | null) ?? null;

  const liveRoom = (publicRooms ?? []).find((r) => r.status === 'live' && r.current_player_id === player.id);
  const queuedRoom = (publicRooms ?? []).find(
    (r) => (r.status === 'lobby' || r.status === 'live') && Array.isArray(r.player_queue) && r.player_queue.includes(player.id),
  );
  const unsoldRoom = (publicRooms ?? []).find(
    (r) => Array.isArray(r.unsold_queue) && r.unsold_queue.includes(player.id),
  );
  const purchaseCount = (purchasesData ?? []).length;
  const availabilityLabel = liveRoom
    ? `Live on Auction Block (${liveRoom.room_code})`
    : unsoldRoom
      ? `Unsold Market (${unsoldRoom.room_code})`
      : queuedRoom
        ? `Scheduled in Queue (${queuedRoom.room_code})`
        : purchaseCount > 0
          ? `Purchased in ${purchaseCount} auction(s)`
          : 'Available in Verified Catalog';

  const style = CARD_CATEGORY_STYLES[player.card_category] ?? CARD_CATEGORY_STYLES.Common;
  const posStyle = POSITION_COLORS[player.position] ?? POSITION_COLORS.MID;

  const strengths: string[] = [];
  if (player.attributes.tactical_role) strengths.push(`Natural ${player.attributes.tactical_role} profile`);
  if ((player.attributes.playstyle_tags ?? []).length > 0) {
    strengths.push(`Verified traits: ${player.attributes.playstyle_tags!.join(', ')}`);
  }
  if (player.secondary_positions.length > 0) {
    strengths.push(`Multi-role tactical flexibility (${player.position} + ${player.secondary_positions.join('/')})`);
  }

  const considerations: string[] = [];
  if (player.base_auction_value >= 75) {
    considerations.push('High marquee base valuation requires strict reserve budgeting for remaining squad slots.');
  } else if (player.base_auction_value <= 25) {
    considerations.push('Budget-friendly base valuation preserves funds for elite positional upgrades.');
  }
  if (player.secondary_positions.length === 0) {
    considerations.push(`Specialist ${player.position} profile; pair with versatile squad rotation cover.`);
  }
  if (player.is_retired) {
    considerations.push('Eligible in Legends Only, Mixed Universe, and Classic Random auction pools.');
  } else {
    considerations.push('Eligible in Present Stars, Mixed Universe, and Classic Random auction pools.');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/players" className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to Global Player Collection
      </Link>

      <div className={`overflow-hidden rounded-3xl border-2 ${style.border} bg-gradient-to-br ${style.bg} p-6 text-white shadow-2xl sm:p-8`}>
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <PlayerProfilePortrait player={player} />
            <p className="mt-2 text-[11px] text-zinc-300">
              Image License: <strong className="text-white">{player.image_license}</strong>
              {player.image_attribution ? ` · ${player.image_attribution}` : ''}
            </p>
          </div>

          <div className="space-y-5 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-md border px-2.5 py-1 text-xs font-extrabold ${posStyle}`}>
                {player.position}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold uppercase ${style.badge}`}>
                {player.is_retired ? <Award className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                {style.rarityLabel} · {player.card_category}
              </span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                {availabilityLabel}
              </span>
              <span className="rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs font-semibold text-zinc-200">
                {isoToFlag(player.nationality_code)} {player.nationality}
              </span>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-black text-white">{player.full_name}</h1>
                <p className="mt-1 text-sm font-semibold text-amber-300">
                  {player.attributes.tactical_role ?? `${player.position} Specialist`}
                </p>
              </div>
              <ClubCrest club={club} fallbackName={player.club_name} size="md" />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Club</p>
                <p className="mt-0.5 text-sm font-bold text-white">{player.club_name}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Competition</p>
                <p className="mt-0.5 text-sm font-bold text-white">{player.league_name}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Market Base Value</p>
                <p className="mt-0.5 text-sm font-extrabold text-amber-300">
                  <CurrencyValue eurMillions={player.base_auction_value} includeBaseWhenConverted />
                </p>
                <p className="text-[10px] text-zinc-300">
                  {player.base_auction_value <= 18
                    ? 'Budget Friendly'
                    : player.base_auction_value <= 42
                      ? 'Fairly Priced'
                      : player.base_auction_value <= 72
                        ? 'Potentially Good Value'
                        : 'Expensive'}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Era / Age</p>
                <p className="mt-0.5 text-sm font-bold text-white">
                  {player.is_retired ? 'Retired Legend' : player.age ? `Active · Age ${player.age}` : 'Active Pro'}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Preferred Foot</p>
                <p className="mt-0.5 text-sm font-bold text-white">{player.preferred_foot ?? 'Right'}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400">Secondary Roles</p>
                <p className="mt-0.5 text-sm font-bold text-white">
                  {player.secondary_positions.length ? player.secondary_positions.join(', ') : 'Specialist'}
                </p>
              </div>
            </div>

            {player.attributes.playstyle_tags && player.attributes.playstyle_tags.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">Verified Tactical Traits</p>
                <div className="flex flex-wrap gap-2">
                  {player.attributes.playstyle_tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Explainable Scouting Report</p>
                <div className="space-y-1 text-xs text-zinc-200">
                  <p className="font-semibold text-white">Key Strengths</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-zinc-300">
                    {strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                  <p className="font-semibold text-white pt-1.5">Tactical &amp; Auction Considerations</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-zinc-300">
                    {considerations.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Verified Career Timeline</p>
                <ol className="space-y-1.5 text-xs text-zinc-200 border-l border-amber-400/30 pl-3">
                  {player.birth_year && (
                    <li>
                      <span className="font-bold text-white">{player.birth_year}</span> — Born · Represents {player.nationality}
                    </li>
                  )}
                  <li>
                    <span className="font-bold text-white">{ERA_DISPLAY[player.era] ?? player.era}</span> —{' '}
                    {player.is_retired ? 'Verified Historical Career' : 'Active Professional Career'}
                  </li>
                  <li>
                    <span className="font-bold text-white">{player.club_name}</span> ({player.league_name})
                  </li>
                  {(player.career_info || player.attributes.honors_context) && (
                    <li className="text-zinc-300">{player.career_info || player.attributes.honors_context}</li>
                  )}
                </ol>
              </div>
            </div>

            {player.attributes.bio_summary && (
              <p className="text-xs leading-relaxed text-zinc-300">{player.attributes.bio_summary}</p>
            )}

            <PlayerProfileActions player={player} />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-zinc-400">
              <span>Source: {player.data_source} · No OVR rating assigned</span>
              {player.source_url && (
                <a
                  href={player.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-sky-300 hover:underline"
                >
                  Verify Source <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
