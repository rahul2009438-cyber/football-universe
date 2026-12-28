'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Save, User } from 'lucide-react';
import { PlayerCard } from '@/components/PlayerCard';
import type { Club, Player } from '@/types/football';

export default function ProfilePage() {
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [preferredClubId, setPreferredClubId] = useState('');
  const [clubs, setClubs] = useState<Club[]>([]);
  const [collection, setCollection] = useState<{ id: string; player: Player }[]>([]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/clubs')
      .then((r) => r.json())
      .then((d) => setClubs(d.clubs ?? []));

    fetch('/api/profile')
      .then((r) => r.json())
      .then((d) => {
        if (!d.profile && (!d.collection || d.collection.length === 0)) {
          setSignedIn(false);
        } else {
          setSignedIn(true);
        }
        if (d.profile) {
          setDisplayName(d.profile.display_name ?? '');
          setBio(d.profile.bio ?? '');
          setPreferredClubId(d.profile.preferred_club_id ?? '');
        }
        setCollection(d.collection ?? []);
      });
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: displayName || 'Club Manager',
        preferred_club_id: preferredClubId || null,
        bio,
      }),
    });
    const d = await res.json();
    setMsg(res.ok ? 'Manager profile updated!' : d.error || 'Please sign in first.');
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
          <User className="h-3.5 w-3.5" />
          Manager Dossier &amp; Scouted Collection
        </div>
        <h1 className="mt-1 text-2xl font-black text-white sm:text-3xl">Manager Profile</h1>
      </div>

      {signedIn === false && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-amber-200">
          You are browsing as a guest.{' '}
          <Link href="/auth" className="font-extrabold underline">
            Sign in or create a 1-click manager account
          </Link>{' '}
          to save your profile and scouted cards.
        </div>
      )}

      <form onSubmit={saveProfile} className="max-w-2xl space-y-4 rounded-2xl border border-white/10 bg-[#0d111a]/95 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Manager Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Rahul Dutta"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">Favorite Real-World Club</label>
            <select
              value={preferredClubId}
              onChange={(e) => setPreferredClubId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-white"
            >
              <option value="">Select Club</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-300">Tactical Philosophy / Bio</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Positional football, disciplined auction budgets, and balanced spine..."
            className="w-full rounded-xl border border-white/10 bg-black/50 p-3 text-xs text-white"
          />
        </div>
        {msg && <p className="text-xs text-emerald-300">{msg}</p>}
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-black"
        >
          <Save className="h-4 w-4" />
          Save Manager Profile
        </button>
      </form>

      <div className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <Bookmark className="h-4 w-4 text-amber-300" />
          Scouted Player Collection ({collection.length})
        </h2>
        {collection.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No cards saved yet. Visit{' '}
            <Link href="/players" className="text-amber-300 underline">
              Player Collection
            </Link>{' '}
            to scout players.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {collection.map((c) => c.player && <PlayerCard key={c.id} player={c.player} />)}
          </div>
        )}
      </div>
    </div>
  );
}