'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, BrainCircuit, MessageSquare, Send, Sparkles, Target } from 'lucide-react';
import type { Player, SquadAnalysisReport } from '@/types/football';

export default function AIManagerPage() {
  const [tab, setTab] = useState<'analysis' | 'compare' | 'assistant'>('analysis');
  const [players, setPlayers] = useState<Player[]>([]);
  const [squadAIds, setSquadAIds] = useState<string[]>([]);
  const [squadBIds, setSquadBIds] = useState<string[]>([]);
  const [formationA, setFormationA] = useState('4-3-3');
  const [formationB, setFormationB] = useState('4-2-3-1');
  const [reportA, setReportA] = useState<SquadAnalysisReport | null>(null);
  const [reportB, setReportB] = useState<SquadAnalysisReport | null>(null);
  const [loading, setLoading] = useState(false);

  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'ai'; text: string }[]>([
    {
      role: 'ai',
      text: 'Welcome to the Football Universe Tactical Briefing Room. Ask about auction bidding discipline, formation suitability, or squad balance — zero synthetic OVR scores, pure tactical analysis.',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    fetch('/api/players?limit=40')
      .then((r) => r.json())
      .then((d) => {
        const list: Player[] = d.players ?? [];
        setPlayers(list);
        const gks = list.filter((p) => p.position === 'GK');
        const defs = list.filter((p) => p.position === 'DEF');
        const mids = list.filter((p) => p.position === 'MID');
        const fwds = list.filter((p) => p.position === 'FWD');

        const a = [gks[0], defs[0], defs[1], defs[2], defs[3], mids[0], mids[1], mids[2], fwds[0], fwds[1], fwds[2], defs[4], mids[3]]
          .filter(Boolean)
          .map((p) => p.id);
        const b = [gks[1], defs[4], defs[5], defs[6], defs[7], mids[3], mids[4], mids[5], mids[6], fwds[3], fwds[4], fwds[5]]
          .filter(Boolean)
          .map((p) => p.id);
        setSquadAIds(a);
        setSquadBIds(b);
      });
  }, []);

  async function runAnalysis() {
    setLoading(true);
    try {
      const [resA, resB] = await Promise.all([
        fetch('/api/ai/analyze-squad', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            player_ids: squadAIds,
            formation: formationA,
            tactical_style: 'High Gegenpress',
            budget_remaining: 140,
            budget_starting: 750,
            total_spent: 610,
          }),
        }),
        fetch('/api/ai/analyze-squad', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            player_ids: squadBIds,
            formation: formationB,
            tactical_style: 'Balanced Possession',
            budget_remaining: 230,
            budget_starting: 750,
            total_spent: 520,
          }),
        }),
      ]);
      const [dA, dB] = await Promise.all([resA.json(), resB.json()]);
      setReportA(dA.report ?? null);
      setReportB(dB.report ?? null);
    } finally {
      setLoading(false);
    }
  }

  async function askAssistant(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || asking) return;
    const q = question.trim();
    setQuestion('');
    setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);
    try {
      const names = squadAIds.map((id) => players.find((p) => p.id === id)?.common_name).filter(Boolean);
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, formation: formationA, squad_names: names }),
      });
      const d = await res.json();
      setChatHistory((prev) => [...prev, { role: 'ai', text: d.reply || 'No response.' }]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-300">
            <BrainCircuit className="h-3.5 w-3.5" />
            Explainable AI Squad Intelligence · Zero Player OVR
          </div>
          <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">AI Manager &amp; Tactical Diagnostics</h1>
        </div>

        <div className="flex gap-1.5 rounded-xl border border-white/10 bg-black/40 p-1">
          {[
            { id: 'analysis', label: 'Squad Analysis', icon: Sparkles },
            { id: 'compare', label: 'Compare Squads', icon: ArrowRightLeft },
            { id: 'assistant', label: 'AI Football Assistant', icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === t.id ? 'bg-amber-400/20 text-amber-300' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab !== 'assistant' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-white">Squad A ({squadAIds.length} players):</span>
            <select value={formationA} onChange={(e) => setFormationA(e.target.value)} className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 text-amber-300">
              <option>4-3-3</option>
              <option>4-2-3-1</option>
              <option>4-4-2</option>
              <option>3-5-2</option>
              <option>4-1-2-1-2</option>
            </select>
            <span className="font-bold text-white">Squad B ({squadBIds.length} players):</span>
            <select value={formationB} onChange={(e) => setFormationB(e.target.value)} className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 text-sky-300">
              <option>4-2-3-1</option>
              <option>4-3-3</option>
              <option>4-4-2</option>
              <option>3-5-2</option>
              <option>4-1-2-1-2</option>
            </select>
          </div>

          <button
            type="button"
            onClick={runAnalysis}
            disabled={loading || squadAIds.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-extrabold text-black hover:brightness-110 disabled:opacity-50"
          >
            <BrainCircuit className="h-4 w-4" />
            {loading ? 'Running AI Tactical Engine...' : 'Run Explainable AI Analysis'}
          </button>
        </div>
      )}

      {tab === 'analysis' && (
        <div className="space-y-5">
          {!reportA ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-12 text-center text-xs text-zinc-400">
              Click <strong className="text-amber-300">Run Explainable AI Analysis</strong> above to evaluate Attack, Midfield,
              Defence, Goalkeeper, Bench Depth, Combinations, Missing Roles &amp; Auction Targets.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl border border-amber-400/30 bg-[#0d111a]/95 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Executive Summary · Engine: {reportA.engine} {reportA.model_used ? `(${reportA.model_used})` : ''}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-zinc-200">{reportA.executive_summary}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {Object.entries(reportA.assessments).map(([k, v]) => (
                  <div key={k} className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{k.replace('_', ' ')}</p>
                    <p className="mt-1 text-lg font-black text-amber-300">{v.grade}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{v.reason}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-5 space-y-2">
                  <h3 className="text-sm font-extrabold text-white">Formation &amp; Balance</h3>
                  <p className="text-xs text-zinc-300">{reportA.formation_suitability}</p>
                  <p className="text-xs text-zinc-400">{reportA.tactical_balance}</p>
                  <p className="text-xs text-emerald-300">{reportA.budget_efficiency}</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-5 space-y-2">
                  <h3 className="text-sm font-extrabold text-white">Player Combinations &amp; Synergy</h3>
                  <ul className="list-disc space-y-1.5 pl-4 text-xs text-zinc-300">
                    {reportA.player_combinations.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0d111a]/90 p-5 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                    <Target className="h-4 w-4 text-sky-300" />
                    Smart Auction Targets
                  </h3>
                  {reportA.recommended_targets.map((t) => (
                    <div key={t.id} className="rounded-lg bg-black/40 p-2.5 text-xs">
                      <div className="flex justify-between font-bold text-white">
                        <span>
                          {t.name} ({t.position})
                        </span>
                        <span className="text-amber-300">€{t.base_value}M</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{t.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'compare' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            { label: `Squad A (${formationA})`, report: reportA, border: 'border-amber-400/35' },
            { label: `Squad B (${formationB})`, report: reportB, border: 'border-sky-400/35' },
          ].map((side) => (
            <div key={side.label} className={`rounded-2xl border ${side.border} bg-[#0d111a]/95 p-5 space-y-4`}>
              <h2 className="text-lg font-black text-white">{side.label}</h2>
              {!side.report ? (
                <p className="text-xs text-zinc-400">Run AI Analysis above to compare Squad A and Squad B side-by-side.</p>
              ) : (
                <>
                  <p className="text-xs leading-relaxed text-zinc-300">{side.report.executive_summary}</p>
                  <div className="space-y-2">
                    {Object.entries(side.report.assessments).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between rounded-lg bg-black/40 px-3 py-2 text-xs">
                        <span className="capitalize text-zinc-300">{k.replace('_', ' ')}</span>
                        <span className="font-extrabold text-amber-300">{v.grade}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-emerald-300">{side.report.budget_efficiency}</p>
                  <p className="text-xs text-zinc-400">Recommended formations: {side.report.recommended_formations.join(', ')}</p>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'assistant' && (
        <div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#0d111a]/95 p-5">
          <div className="h-[380px] space-y-3 overflow-y-auto pr-2">
            {chatHistory.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-12 border border-amber-400/30 bg-amber-400/10 text-amber-100'
                    : 'mr-12 border border-white/10 bg-black/45 text-zinc-200'
                }`}
              >
                <span className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  {m.role === 'user' ? 'You' : 'AI Tactical Director'}
                </span>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={askAssistant} className="mt-4 flex gap-2 border-t border-white/10 pt-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about formations, auction bidding strategy, or squad weaknesses..."
              className="flex-1 rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={asking}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-black disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {asking ? 'Thinking...' : 'Ask'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}