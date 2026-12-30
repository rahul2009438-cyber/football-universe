'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Swords, UserPlus, Users } from 'lucide-react';
import type { ClubChallengeRecord } from '@/types/football';

export interface FriendItem {
  friendship_id?: string;
  user_id?: string;
  other_user_id?: string;
  display_name: string;
  username: string;
  country: string;
  club_name: string;
  manager_level: number;
}

export interface FriendsState {
  friends: FriendItem[];
  incoming: FriendItem[];
  outgoing: FriendItem[];
  suggestions: FriendItem[];
}

export type ChallengeWithMeta = ClubChallengeRecord & {
  creator_name?: string;
  creator_club?: string;
  opponent_name?: string | null;
};

const CARD_SURFACE =
  'rounded-2xl border border-slate-200 bg-white/95 shadow-sm dark:border-white/10 dark:bg-zinc-900/65';

export function FriendsPanel({
  friendsData,
  setStatusMsg,
  onReload,
}: {
  friendsData: FriendsState;
  setStatusMsg: (msg: string | null) => void;
  onReload: () => Promise<void>;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className={`${CARD_SURFACE} p-5 space-y-4`}>
        <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-500" /> Connected Friends ({friendsData.friends.length})
        </h2>
        {friendsData.incoming.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
            <p className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300">Incoming Requests</p>
            {friendsData.incoming.map((req) => (
              <div key={req.friendship_id} className="flex items-center justify-between gap-2 text-xs">
                <span>
                  <strong>{req.display_name}</strong> ({req.club_name})
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/friends', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'respond', friendship_id: req.friendship_id, decision: 'accepted' }),
                      });
                      setStatusMsg(`Accepted friend request from ${req.display_name}!`);
                      void onReload();
                    }}
                    className="rounded-lg bg-emerald-500 px-2.5 py-1 font-bold text-black"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/friends', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'respond', friendship_id: req.friendship_id, decision: 'declined' }),
                      });
                      void onReload();
                    }}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs dark:border-white/15"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {friendsData.friends.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No accepted friends yet — send a friend request on the right to view their public clubs!
          </p>
        ) : (
          <div className="space-y-2">
            {friendsData.friends.map((fr) => (
              <div key={fr.friendship_id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-white/10">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{fr.display_name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {fr.club_name} · {fr.country} · Lv.{fr.manager_level}
                  </p>
                </div>
                {fr.other_user_id && (
                  <Link href={`/club/share/${fr.other_user_id}`} className="font-bold text-amber-600 hover:underline dark:text-amber-300">
                    View Club →
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`${CARD_SURFACE} p-5 space-y-3`}>
        <h2 className="text-base font-black text-slate-900 dark:text-white">Discover Public Managers</h2>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {friendsData.suggestions.map((sg) => (
            <div key={sg.user_id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-white/10">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{sg.display_name}</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {sg.club_name} · {sg.country} · Lv.{sg.manager_level}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch('/api/friends', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'request', target_user_id: sg.user_id }),
                  });
                  const j = await r.json();
                  setStatusMsg(r.ok ? `Friend request sent to ${sg.display_name}!` : j.error ?? 'Sign in first');
                  void onReload();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-black"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add Friend
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChallengesPanel({
  challenges,
  setStatusMsg,
  onReload,
}: {
  challenges: ChallengeWithMeta[];
  setStatusMsg: (msg: string | null) => void;
  onReload: () => Promise<void>;
}) {
  const [chTitle, setChTitle] = useState('');
  const [chType, setChType] = useState<ClubChallengeRecord['challenge_type']>('balanced_xi');
  const [chDesc, setChDesc] = useState('');

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await fetch('/api/challenges', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: chTitle, challenge_type: chType, description: chDesc }),
          });
          const j = await r.json();
          if (!r.ok) {
            setStatusMsg(j.error ?? 'Sign in required to create challenges.');
            return;
          }
          setChTitle('');
          setChDesc('');
          setStatusMsg(`Created squad-building challenge "${j.challenge?.title}"!`);
          void onReload();
        }}
        className={`${CARD_SURFACE} lg:col-span-4 p-5 space-y-3`}
      >
        <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Swords className="w-4 h-4 text-amber-500" /> Create Club Challenge
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          Friendly squad-building &amp; budget challenges — zero match simulation or pay-to-win.
        </p>
        <input
          required
          value={chTitle}
          onChange={(e) => setChTitle(e.target.value)}
          placeholder="Challenge title (e.g. U23 Chemistry Clash)"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-black/40 dark:text-white"
        />
        <select
          value={chType}
          onChange={(e) => setChType(e.target.value as ClubChallengeRecord['challenge_type'])}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-black/40 dark:text-white"
        >
          <option value="balanced_xi">Balanced XI Coverage</option>
          <option value="budget_efficiency">Budget Efficiency Master</option>
          <option value="chem_synergy">Explainable Chemistry Links</option>
          <option value="legends_build">Legends Collection Build</option>
          <option value="u23_showcase">U23 Young Talent Build</option>
        </select>
        <textarea
          rows={2}
          value={chDesc}
          onChange={(e) => setChDesc(e.target.value)}
          placeholder="Rules or budget target..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-black/40 dark:text-white"
        />
        <button type="submit" className="w-full rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-black">
          Launch Open Challenge
        </button>
      </form>

      <div className="lg:col-span-8 space-y-3">
        {challenges.length === 0 ? (
          <div className={`${CARD_SURFACE} p-8 text-center text-xs text-slate-500 dark:text-zinc-400`}>
            No challenges posted yet. Create the first friendly squad-building challenge!
          </div>
        ) : (
          challenges.map((ch) => (
            <div key={ch.id} className={`${CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3 text-xs`}>
              <div>
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-black uppercase text-amber-700 dark:text-amber-300">
                  {ch.challenge_type.replace('_', ' ')} · {ch.status}
                </span>
                <h3 className="mt-1 text-sm font-black text-slate-900 dark:text-white">{ch.title}</h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Host: <strong>{ch.creator_name}</strong> ({ch.creator_club})
                  {ch.opponent_name ? ` vs ${ch.opponent_name}` : ''}
                </p>
                {ch.description && <p className="mt-1 text-slate-600 dark:text-zinc-300">{ch.description}</p>}
              </div>
              {ch.status === 'open' && (
                <button
                  type="button"
                  onClick={async () => {
                    const r = await fetch('/api/challenges', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ challenge_id: ch.id }),
                    });
                    const j = await r.json();
                    setStatusMsg(r.ok ? `Accepted "${ch.title}"!` : j.error ?? 'Could not accept challenge');
                    void onReload();
                  }}
                  className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-black"
                >
                  Accept Challenge
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
