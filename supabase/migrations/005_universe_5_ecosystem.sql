-- Football Universe 5.0 Migration: Global Football Network, i18n, Personalization, Social Ecosystem, Notifications & Data Quality
-- Non-destructive & idempotent: preserves all existing players, clubs, rooms, bids, purchases, squads, kits & watchlists.

-- 1. Fill verified missing birth years for existing players (100% metadata completeness)
UPDATE public.players SET birth_year = 2007, age = 19 WHERE id = 'est-v-o-willian' AND birth_year IS NULL;
UPDATE public.players SET birth_year = 1997, age = 29 WHERE id = 'luis-d-az' AND birth_year IS NULL;
UPDATE public.players SET birth_year = 1980, age = 46 WHERE id = 'xavi-hern-ndez' AND birth_year IS NULL;

-- 2. Profiles: Country, Public Visibility, Manager Level & Transparent Reputation (Zero Pay-to-Win)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'Global',
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reputation_points int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS manager_level int NOT NULL DEFAULT 1;

-- 3. Auction Rooms: Global Discovery (Region, Language, Featured, Scheduling)
ALTER TABLE public.auction_rooms
  ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'Global',
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

-- 4. Auction Events: Global Themed Events & Time-Zone-Aware Scheduling
ALTER TABLE public.auction_events
  ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'Global',
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS theme_tag text NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS featured boolean NOT NULL DEFAULT false;

-- 5. Club Identities: Stadium Identity 2.0 & Saved Identity Presets
ALTER TABLE public.club_identities
  ADD COLUMN IF NOT EXISTS identity_presets jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS stadium_capacity int NOT NULL DEFAULT 65000,
  ADD COLUMN IF NOT EXISTS pitch_pattern text NOT NULL DEFAULT 'classic_stripes',
  ADD COLUMN IF NOT EXISTS floodlight_color text NOT NULL DEFAULT '#F59E0B',
  ADD COLUMN IF NOT EXISTS atmosphere_level text NOT NULL DEFAULT 'Electric';

-- 6. Community Feed Reactions
ALTER TABLE public.community_feed
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 7. Friends Network (Strictly RLS protected)
CREATE TABLE IF NOT EXISTS public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(requester_id, addressee_id),
  CHECK (requester_id <> addressee_id)
);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'friendships' AND policyname = 'Manage own friendships') THEN
    CREATE POLICY "Manage own friendships" ON public.friendships
      FOR ALL USING (auth.uid() = requester_id OR auth.uid() = addressee_id)
      WITH CHECK (auth.uid() = requester_id OR auth.uid() = addressee_id);
  END IF;
END $$;

-- 8. Private Club Challenges (Non-gameplay squad building & auction efficiency challenges)
CREATE TABLE IF NOT EXISTS public.club_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opponent_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  challenge_type text NOT NULL DEFAULT 'balanced_xi' CHECK (challenge_type IN ('budget_efficiency', 'chem_synergy', 'legends_build', 'u23_showcase', 'balanced_xi')),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  creator_room_code text,
  opponent_room_code text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.club_challenges ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'club_challenges' AND policyname = 'Public read challenges') THEN
    CREATE POLICY "Public read challenges" ON public.club_challenges FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'club_challenges' AND policyname = 'Creator insert challenge') THEN
    CREATE POLICY "Creator insert challenge" ON public.club_challenges FOR INSERT WITH CHECK (auth.uid() = creator_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'club_challenges' AND policyname = 'Participant update challenge') THEN
    CREATE POLICY "Participant update challenge" ON public.club_challenges
      FOR UPDATE USING (auth.uid() = creator_id OR auth.uid() = opponent_id OR (opponent_id IS NULL AND status = 'open'));
  END IF;
END $$;

-- 9. Notification Center (Private per-user alerts)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link_url text,
  is_read boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notifications' AND policyname = 'Own notifications only') THEN
    CREATE POLICY "Own notifications only" ON public.notifications
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 10. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_rooms_visibility_region_status ON public.auction_rooms(visibility, region, status);
CREATE INDEX IF NOT EXISTS idx_events_starts_at ON public.auction_events(starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_player_time ON public.purchases(player_id, purchased_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_friendships_users ON public.friendships(requester_id, addressee_id, status);
CREATE INDEX IF NOT EXISTS idx_players_club_name ON public.players(club_name);
CREATE INDEX IF NOT EXISTS idx_players_nationality ON public.players(nationality);
CREATE INDEX IF NOT EXISTS idx_profiles_public_country ON public.profiles(is_public, country);

-- 11. Seed Global Themed Auction Events (Idempotent: only inserts themes missing by title)
INSERT INTO public.auction_events (title, description, theme_pool_mode, region, language, theme_tag, status, max_rounds, starts_at, ends_at, featured, rules)
SELECT v.title, v.description, v.theme_pool_mode, v.region, v.language, v.theme_tag, v.status, v.max_rounds, v.starts_at, v.ends_at, v.featured, v.rules
FROM (
  VALUES
    (
      'World Legends Auction',
      'Global showcase featuring verified retired Icons and Golden Era greats across world football history.',
      'legends_only',
      'Global',
      'en',
      'world_legends',
      'open',
      3,
      now() + interval '2 hours',
      now() + interval '5 days',
      true,
      '{"starting_budget":800,"squad_size":15,"pool_mode":"legends_only"}'::jsonb
    ),
    (
      'Modern Superstars',
      'High-tempo transfer battle featuring verified active professionals from top global leagues.',
      'present_stars',
      'Global',
      'en',
      'modern_superstars',
      'active',
      3,
      now() - interval '1 hour',
      now() + interval '4 days',
      true,
      '{"starting_budget":750,"squad_size":15,"pool_mode":"present_stars"}'::jsonb
    ),
    (
      'European Football Special',
      'Premier League, La Liga, Serie A, Bundesliga & Ligue 1 standouts with strict positional rounds.',
      'custom',
      'Europe',
      'en',
      'european_special',
      'open',
      2,
      now() + interval '6 hours',
      now() + interval '6 days',
      true,
      '{"starting_budget":750,"round_mode":"positional_rounds","pool_mode":"custom","leagues":["premier-league","la-liga","serie-a","bundesliga","ligue-1"]}'::jsonb
    ),
    (
      'South American Legends',
      'Celebrating Brazilian, Argentine, Uruguayan & Colombian icons and flair creators.',
      'custom',
      'South America',
      'es',
      'south_america_legends',
      'open',
      2,
      now() + interval '12 hours',
      now() + interval '7 days',
      false,
      '{"starting_budget":720,"era":"legend","countries":["Brazil","Argentina","Uruguay","Colombia"]}'::jsonb
    ),
    (
      'Young Talent Showcase',
      'Spotlight on U23 verified prospects ready to anchor long-term tactical squads.',
      'custom',
      'Global',
      'en',
      'young_talent',
      'open',
      2,
      now() + interval '18 hours',
      now() + interval '7 days',
      true,
      '{"starting_budget":650,"ageBand":"u23","era":"active"}'::jsonb
    ),
    (
      'Ultimate Mixed Universe',
      'Balanced 50% Legends / 50% Active Stars clash combining historical greats with modern elites.',
      'mixed_universe',
      'Global',
      'en',
      'ultimate_mixed',
      'active',
      4,
      now() - interval '30 minutes',
      now() + interval '10 days',
      true,
      '{"starting_budget":850,"legend_ratio":50,"pool_mode":"mixed_universe"}'::jsonb
    )
) AS v(title, description, theme_pool_mode, region, language, theme_tag, status, max_rounds, starts_at, ends_at, featured, rules)
WHERE NOT EXISTS (
  SELECT 1 FROM public.auction_events ae WHERE ae.title = v.title
);
