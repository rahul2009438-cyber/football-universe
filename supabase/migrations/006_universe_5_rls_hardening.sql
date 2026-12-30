-- Football Universe 5.0 Security Migration: Strict Per-Operation RLS Hardening
-- Fixes friendships, club_challenges, notifications, and club_identities RLS policies safely and idempotently.

-- 1. FRIENDSHIPS: Granular RLS (Requester can only create pending; ONLY Addressee can accept/decline pending; Participants can read/delete)
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manage own friendships" ON public.friendships;
DROP POLICY IF EXISTS "Read own friendships" ON public.friendships;
DROP POLICY IF EXISTS "Requester insert pending friendship" ON public.friendships;
DROP POLICY IF EXISTS "Addressee respond pending friendship" ON public.friendships;
DROP POLICY IF EXISTS "Participant delete friendship" ON public.friendships;

CREATE POLICY "Read own friendships" ON public.friendships
  FOR SELECT
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

CREATE POLICY "Requester insert pending friendship" ON public.friendships
  FOR INSERT
  WITH CHECK (
    auth.uid() = requester_id
    AND requester_id <> addressee_id
    AND status = 'pending'
  );

CREATE POLICY "Addressee respond pending friendship" ON public.friendships
  FOR UPDATE
  USING (auth.uid() = addressee_id AND status = 'pending')
  WITH CHECK (auth.uid() = addressee_id AND status IN ('accepted', 'declined'));

CREATE POLICY "Participant delete friendship" ON public.friendships
  FOR DELETE
  USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- 2. CLUB CHALLENGES: Enforce strict creator/opponent integrity & WITH CHECK guards
ALTER TABLE public.club_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read challenges" ON public.club_challenges;
DROP POLICY IF EXISTS "Creator insert challenge" ON public.club_challenges;
DROP POLICY IF EXISTS "Participant update challenge" ON public.club_challenges;
DROP POLICY IF EXISTS "Read visible challenges" ON public.club_challenges;
DROP POLICY IF EXISTS "Creator delete open challenge" ON public.club_challenges;
DROP POLICY IF EXISTS "Opponent accept open challenge" ON public.club_challenges;

CREATE POLICY "Read visible challenges" ON public.club_challenges
  FOR SELECT
  USING (status = 'open' OR auth.uid() = creator_id OR auth.uid() = opponent_id);

CREATE POLICY "Creator insert challenge" ON public.club_challenges
  FOR INSERT
  WITH CHECK (
    auth.uid() = creator_id
    AND opponent_id IS NULL
    AND status = 'open'
  );

CREATE POLICY "Opponent accept open challenge" ON public.club_challenges
  FOR UPDATE
  USING (
    (status = 'open' AND opponent_id IS NULL AND auth.uid() IS NOT NULL AND auth.uid() <> creator_id)
    OR (auth.uid() = creator_id)
    OR (auth.uid() = opponent_id)
  )
  WITH CHECK (
    (auth.uid() = opponent_id AND status IN ('accepted', 'completed') AND creator_id <> opponent_id)
    OR (auth.uid() = creator_id AND status IN ('open', 'accepted', 'completed'))
  );

CREATE POLICY "Creator delete open challenge" ON public.club_challenges
  FOR DELETE
  USING (auth.uid() = creator_id AND status = 'open');

-- 3. NOTIFICATIONS: Strictly owner-only SELECT / UPDATE / DELETE; inserts restricted to service_role
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own notifications only" ON public.notifications;
DROP POLICY IF EXISTS "Read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Delete own notifications" ON public.notifications;

CREATE POLICY "Read own notifications" ON public.notifications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Update own notifications" ON public.notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Delete own notifications" ON public.notifications
  FOR DELETE
  USING (auth.uid() = user_id);

-- 4. CLUB IDENTITIES: Respect is_public flag for public reads
ALTER TABLE public.club_identities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read club identities" ON public.club_identities;
CREATE POLICY "Public read club identities" ON public.club_identities
  FOR SELECT
  USING (is_public = true OR auth.uid() = user_id);
