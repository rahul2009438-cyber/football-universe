'use client';

import React, { useEffect, useState } from 'react';
import { UserCheck, UserPlus } from 'lucide-react';

export function FollowClubButton({ targetUserId }: { targetUserId: string }) {
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/community')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.myFollows)) {
          setFollowing(d.myFollows.includes(targetUserId));
        }
      })
      .catch(() => {});
  }, [targetUserId]);

  const toggle = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/community', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: following ? 'unfollow' : 'follow',
          following_user_id: targetUserId,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error ?? 'Sign in first to follow');
        return;
      }
      setFollowing(Boolean(d.following));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={toggle}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
          following
            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
        }`}
      >
        {following ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
        {following ? 'Following Manager' : 'Follow Manager'}
      </button>
      {msg && <span className="text-[10px] text-amber-300">{msg}</span>}
    </div>
  );
}
