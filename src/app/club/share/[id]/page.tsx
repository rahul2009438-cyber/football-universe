import Link from 'next/link';
import { ArrowLeft, MapPin, Shield, Trophy } from 'lucide-react';
import { ClubCrest } from '@/components/ClubCrest';
import { FollowClubButton } from '@/components/FollowClubButton';
import { KitSvgPreview } from '@/components/KitCustomizer';
import { defaultKitForClub } from '@/lib/kits';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Club, ClubIdentity, Player, PurchaseRecord, SquadRecord } from '@/types/football';

export const dynamic = 'force-dynamic';

export default async function ShareableClubProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();

  const [{ data: profile }, { data: identityData }, { data: participants }, { data: squads }] = await Promise.all([
    admin.from('profiles').select('id, username, display_name, bio, preferred_club_id, is_public').eq('id', id).maybeSingle(),
    admin.from('club_identities').select('*').eq('user_id', id).maybeSingle(),
    admin.from('room_participants').select('id, club_name, club_id, budget_starting, budget_remaining').eq('user_id', id),
    admin.from('squads').select('*').eq('user_id', id).order('updated_at', { ascending: false }).limit(1),
  ]);

  const identity = (identityData as ClubIdentity | null) ?? null;
  if (!profile && !identity) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
        <p className="text-base font-bold text-slate-900 dark:text-white">Club profile not found.</p>
        <Link href="/club" className="mt-4 inline-block rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black">
          Explore Clubs
        </Link>
      </div>
    );
  }

  if ((identity && identity.is_public === false) || (!identity && profile?.is_public === false)) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-500/30 bg-amber-500/10 p-8 text-center">
        <Shield className="mx-auto mb-2 h-8 w-8 text-amber-400" />
        <p className="text-base font-bold text-slate-900 dark:text-white">Private Club Profile</p>
        <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
          This manager set their shareable club profile to private.
        </p>
      </div>
    );
  }

  const baseClubId = identity?.base_club_id ?? profile?.preferred_club_id ?? null;
  const { data: clubRow } = baseClubId
    ? await admin.from('clubs').select('*').eq('id', baseClubId).maybeSingle()
    : { data: null };
  const club = (clubRow as Club | null) ?? null;

  const partIds = (participants ?? []).map((p) => p.id);
  const { data: purchased } = partIds.length
    ? await admin.from('purchases').select('*, player:players(*)').in('participant_id', partIds).order('purchased_at', { ascending: false }).limit(24)
    : { data: [] };

  const squad = (squads?.[0] as SquadRecord | undefined) ?? null;
  const clubName = identity?.custom_name ?? club?.name ?? `${profile?.display_name ?? 'Manager'} FC`;
  const fb = {
    p: identity?.primary_color ?? club?.primary_color ?? '#1E293B',
    s: identity?.secondary_color ?? club?.secondary_color ?? '#D4AF37',
    a: identity?.accent_color ?? club?.accent_color ?? '#38BDF8',
  };
  const homeKit = { ...defaultKitForClub('home', club, fb), ...(identity?.home_kit_config ?? {}), slot: 'home' as const };
  const awayKit = { ...defaultKitForClub('away', club, fb), ...(identity?.away_kit_config ?? {}), slot: 'away' as const };
  const thirdKit = { ...defaultKitForClub('third', club, fb), ...(identity?.third_kit_config ?? {}), slot: 'third' as const };

  const purchasedByPlayerId = new Map(
    ((purchased ?? []) as (PurchaseRecord & { player?: Player })[])
      .filter((pur) => pur.player)
      .map((pur) => [pur.player_id, pur.player!]),
  );
  const starterEntries = squad
    ? Object.entries(squad.lineup?.starters ?? {})
        .filter(([, pid]) => Boolean(pid))
        .map(([slot, pid]) => ({ slot: slot.toUpperCase(), player: purchasedByPlayerId.get(pid!) }))
        .filter((x) => Boolean(x.player))
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/club" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-amber-500 dark:text-zinc-400">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Club Studio
      </Link>

      <div
        className={`rounded-3xl border border-amber-500/35 p-6 text-white shadow-2xl ${
          identity?.typography_style === 'classic-serif'
            ? 'font-serif'
            : identity?.typography_style === 'condensed-pro'
              ? 'tracking-tight uppercase'
              : ''
        }`}
        style={{
          background:
            identity?.banner_style === 'clean-carbon'
              ? 'linear-gradient(135deg, #09090b, #18181b, #000000)'
              : identity?.banner_style === 'gold-heritage'
                ? 'linear-gradient(135deg, rgba(180,83,9,0.45), #0f0d0a, rgba(202,138,4,0.2))'
                : identity?.banner_style === 'neon-pitch'
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.35), #071217, rgba(56,189,248,0.25))'
                  : 'linear-gradient(135deg, #0f172a, #0c111b, #000000)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <ClubCrest club={club} fallbackName={clubName} size="xl" />
            <div>
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                Read-Only Public Club Dossier
              </span>
              <h1 className="mt-2 text-2xl font-black sm:text-3xl">{clubName}</h1>
              <p className="mt-0.5 text-xs text-zinc-300">
                Manager: <strong>{profile?.display_name ?? 'Football Universe Manager'}</strong>
                {identity?.stadium_name && (
                  <>
                    {' '}
                    · <MapPin className="inline h-3 w-3 text-sky-400" /> {identity.stadium_name}
                  </>
                )}
              </p>
              {identity?.motto && <p className="mt-1 text-xs italic text-amber-200">&ldquo;{identity.motto}&rdquo;</p>}
            </div>
          </div>

          <div className="flex flex-col items-end gap-3">
            <FollowClubButton targetUserId={id} />
            <div className="grid grid-cols-3 gap-2">
              <KitSvgPreview kit={homeKit} club={club} clubName={clubName} size="sm" />
              <KitSvgPreview kit={awayKit} club={club} clubName={clubName} size="sm" />
              <KitSvgPreview kit={thirdKit} club={club} clubName={clubName} size="sm" />
            </div>
          </div>
        </div>
      </div>

      {/* Saved Tactical Starting XI (Owned Players Only) */}
      {squad && starterEntries.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-white/95 p-5 dark:border-emerald-400/25 dark:bg-[#0d111a]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Saved Formation XI · {squad.name} ({squad.formation})
            </h2>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">
              {squad.tactical_style} · {starterEntries.length} Starters
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-4">
            {starterEntries.map((st) => (
              <div
                key={st.slot}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-black/40"
              >
                <span className="font-mono text-[10px] font-black text-amber-600 dark:text-amber-300">{st.slot}</span>
                <span className="truncate font-bold text-slate-900 dark:text-white ml-2">{st.player!.common_name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Purchased Vault Signings (Only Owned Players) */}
      <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 dark:border-white/10 dark:bg-[#0d111a]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Trophy className="h-4 w-4 text-amber-500" />
            Verified Auction Signings ({(purchased ?? []).length})
          </h2>
          {squad && (
            <span className="rounded-full bg-amber-400/15 px-3 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
              {squad.name} · {squad.formation} ({squad.tactical_style})
            </span>
          )}
        </div>
        {(purchased ?? []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No auction purchases recorded yet for this club.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(purchased as (PurchaseRecord & { player?: Player })[]).map(
              (pur) =>
                pur.player && (
                  <Link
                    key={pur.id}
                    href={`/players/${pur.player.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs hover:border-amber-400 dark:border-white/10 dark:bg-black/40"
                  >
                    <div>
                      <p className="font-extrabold text-slate-900 dark:text-white">{pur.player.common_name}</p>
                      <p className="text-[10px] text-slate-500">
                        {pur.player.position} · {pur.player.club_name}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-300">€{pur.price}M</span>
                  </Link>
                ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
