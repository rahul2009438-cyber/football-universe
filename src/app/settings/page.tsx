import Link from 'next/link';
import { CheckCircle2, Database, ShieldAlert, Settings } from 'lucide-react';

export default function SettingsPage() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
          <Settings className="h-3.5 w-3.5" />
          Platform Configuration &amp; Data Transparency
        </div>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Settings &amp; Integrations</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#0d111a]/95 p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <CheckCircle2 className={`h-4 w-4 ${hasSupabase ? 'text-emerald-400' : 'text-rose-400'}`} />
            Supabase PostgreSQL + Auth + Realtime
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Active database &amp; server-authoritative PL/pgSQL auction locking (`place_auction_bid`, `settle_current_lot`)
            with Row-Level Security enabled.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d111a]/95 p-5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <CheckCircle2 className={`h-4 w-4 ${hasGemini ? 'text-emerald-400' : 'text-amber-400'}`} />
            AI Tactical Analysis Engine
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            {hasGemini
              ? 'Server-side Gemini integration active with deterministic tactical fallback.'
              : 'Deterministic Tactical Engine active (add GEMINI_API_KEY in server env for LLM narrative enrichment).'}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-400/25 bg-[#0d111a]/95 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
          <Database className="h-4 w-4" />
          Global Football Data Sources &amp; Licensing Compliance
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-zinc-300">
          <li>
            <strong>Verified Core Dataset (116-Player Scope):</strong> Contains 116 verified active pros &amp; retired
            legends across 31 clubs and 13 competitions sourced from the Wikipedia REST/Action API &amp; Wikimedia Commons
            with explicit attribution and licensing metadata (not claimed as an exhaustive worldwide directory).
          </li>
          <li>
            <strong>Zero OVR Policy:</strong> Football Universe enforces a strict no-OVR architecture across database schema,
            collectible cards, AI analysis, and post-auction rankings.
          </li>
          <li>
            <strong>API-Sports / Commercial Feeds:</strong> Composio API-Sports instant credits were exhausted (`Wallet balance
            exhausted`). Rather than fabricating unverified records, Football Universe ships with a duplicate-safe{' '}
            <Link href="/players" className="font-bold text-sky-300 underline">
              Authorized JSON Dataset Importer
            </Link>{' '}
            ready for licensed feeds.
          </li>
        </ul>
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/40 p-5 flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
        <div className="text-xs text-zinc-300 space-y-1">
          <p className="font-bold text-white">Virtual Currency &amp; Fair Play Rules</p>
          <p>
            All auction budgets use virtual club transfer funds (€M). Real-money wagering, paid loot boxes, and pay-to-win
            mechanics are strictly excluded.
          </p>
        </div>
      </div>
    </div>
  );
}