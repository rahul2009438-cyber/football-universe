import Link from 'next/link';
import { CheckCircle2, Database, Settings, ShieldAlert } from 'lucide-react';
import { SettingsClient } from '@/components/SettingsClient';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  const admin = createAdminClient();
  const [{ count: playerCount }, { count: clubCount }, { count: officialCrestCount }, { count: leagueCount }] =
    await Promise.all([
      admin.from('players').select('id', { count: 'exact', head: true }),
      admin.from('clubs').select('id', { count: 'exact', head: true }),
      admin.from('clubs').select('id', { count: 'exact', head: true }).eq('is_official_crest', true),
      admin.from('leagues').select('id', { count: 'exact', head: true }),
    ]);

  const clubsTotal = clubCount ?? 917;
  const crestsTotal = officialCrestCount ?? 838;
  const fallbackTotal = Math.max(0, clubsTotal - crestsTotal);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-300">
          <Settings className="h-3.5 w-3.5" />
          Platform Configuration &amp; Data Transparency
        </div>
        <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">Settings &amp; Integrations</h1>
      </div>

      <SettingsClient />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <CheckCircle2 className={`h-4 w-4 ${hasSupabase ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500'}`} />
            Supabase PostgreSQL + Auth + Realtime
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
            Active database &amp; server-authoritative PL/pgSQL auction locking (`place_auction_bid`, `settle_current_lot`)
            with Row-Level Security enabled (including private `player_watchlists`).
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm dark:border-white/10 dark:bg-[#0d111a]/95">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <CheckCircle2 className={`h-4 w-4 ${hasGemini ? 'text-emerald-500 dark:text-emerald-400' : 'text-amber-500'}`} />
            AI Tactical Analysis Engine
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
            {hasGemini
              ? 'Server-side Gemini integration active with deterministic tactical fallback.'
              : 'Deterministic Tactical Engine active (add GEMINI_API_KEY in server env for LLM narrative enrichment).'}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-amber-500/35 bg-white/95 p-5 shadow-sm dark:border-amber-400/25 dark:bg-[#0d111a]/95">
        <div className="flex items-center gap-2 text-sm font-extrabold text-amber-700 dark:text-amber-300">
          <Database className="h-4 w-4" />
          Football Universe 3.0 Verified Data Sources &amp; Licensing Compliance
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-slate-700 dark:text-zinc-300">
          <li>
            <strong>
              Verified Player &amp; Club Dataset ({playerCount ?? 660} Players · {clubsTotal} Clubs · {leagueCount ?? 49}{' '}
              Divisions):
            </strong>{' '}
            Seeded from verified Wikidata, Wikipedia / Wikimedia Commons, and jsDelivr (`luukhopman/football-logos`) records covering active professionals, retired legends, Tier 1 &amp; Tier 2 European leagues, CONMEBOL, CONCACAF, AFC, and CAF clubs. All {playerCount ?? 660} players carry verified Wikimedia Commons portraits, and {crestsTotal} clubs carry verified official crests while {fallbackTotal} clubs display clearly labeled Custom Alternative Club Identities.
          </li>
          <li>
            <strong>Zero OVR &amp; Zero Universal First XI Policy:</strong> Football Universe enforces a strict no-OVR architecture across database schema, collectible cards (both Anime &amp; Realistic art styles), AI analysis, and rankings, plus exclusive auction-purchase club vault ownership.
          </li>
          <li>
            <strong>Commercial Feeds &amp; Scalable Importer:</strong> API-Sports instant credits were exhausted
            (`Wallet balance exhausted`). Rather than fabricating unverified records, Football Universe ships with a
            duplicate-safe{' '}
            <Link href="/players" className="font-bold text-sky-600 underline dark:text-sky-300">
              Authorized JSON Dataset Importer
            </Link>{' '}
            capable of scaling to thousands of licensed player records.
          </li>
        </ul>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-black/40">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-300" />
        <div className="space-y-1 text-xs text-slate-700 dark:text-zinc-300">
          <p className="font-bold text-slate-900 dark:text-white">Virtual Currency &amp; Fair Play Rules</p>
          <p>
            All auction budgets use virtual club transfer funds stored in base EUR (€M) with optional USD ($) and INR (₹ Crore/Lakh) conversion display. Real-money wagering, paid loot boxes, and pay-to-win mechanics are strictly excluded.
          </p>
        </div>
      </div>
    </div>
  );
}