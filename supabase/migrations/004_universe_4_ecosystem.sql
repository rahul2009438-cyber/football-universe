-- Football Universe 4.0 Migration (Non-destructive, Idempotent)

-- 1. Ensure Beckham (explicit Mode 1 Legend example) & align active era consistency
INSERT INTO public.players (
  id, slug, full_name, common_name, nationality, nationality_code,
  birth_year, age, is_retired, era, position, secondary_positions,
  preferred_foot, club_id, club_name, league_id, league_name,
  card_category, portrait_url, image_license, image_attribution,
  data_source, source_url, base_auction_value, career_info, attributes
)
VALUES (
  'david-beckham',
  'david-beckham',
  'David Beckham',
  'David Beckham',
  'England',
  'GB',
  1975,
  NULL,
  true,
  'modern-legend',
  'MID',
  ARRAY['RM', 'RW', 'CM'],
  'Right',
  'man-united',
  'Manchester United',
  'premier-league',
  'Premier League',
  'Icon',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/David_Beckham_UNICEF_%28cropped2%29.jpg/330px-David_Beckham_UNICEF_%28cropped2%29.jpg',
  'Wikimedia Commons / Wikipedia PageImages',
  'Wikimedia Commons contributors via Wikipedia API',
  'Wikipedia REST/Action API (Verified)',
  'https://en.wikipedia.org/wiki/David_Beckham',
  88,
  'UEFA Champions League & Premier League Treble Winner (Man Utd, Real Madrid, LA Galaxy, PSG)',
  jsonb_build_object(
    'tactical_role', 'Set-Piece & Crossing Maestro',
    'playstyle_tags', ARRAY['Whipped Crossing', 'Dead-Ball Precision', 'Long Switching'],
    'honors_context', '1999 Treble Winner · 6x Premier League · La Liga Champion',
    'wiki_description', 'English former professional footballer (born 1975)',
    'bio_summary', 'David Beckham — Set-Piece & Crossing Maestro (England). Renowned for dead-ball precision, right-flank delivery, and diagonal switches.'
  )
)
ON CONFLICT (id) DO NOTHING;

UPDATE public.players
SET era = 'active'
WHERE is_retired = false AND era = 'modern-legend';

-- 2. Social Community Tables (Manager Following, Auction Events, Club Announcement Feed)
CREATE TABLE IF NOT EXISTS public.manager_follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  following_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(follower_user_id, following_user_id),
  CHECK (follower_user_id <> following_user_id)
);

ALTER TABLE public.manager_follows ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'manager_follows' AND policyname = 'Public read follows') THEN
    CREATE POLICY "Public read follows" ON public.manager_follows FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'manager_follows' AND policyname = 'Own follows write') THEN
    CREATE POLICY "Own follows write" ON public.manager_follows
      FOR ALL USING (auth.uid() = follower_user_id) WITH CHECK (auth.uid() = follower_user_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.auction_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  theme_pool_mode text NOT NULL DEFAULT 'mixed_universe',
  host_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  room_codes text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'active', 'completed')),
  max_rounds int NOT NULL DEFAULT 3,
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.auction_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'auction_events' AND policyname = 'Public read events') THEN
    CREATE POLICY "Public read events" ON public.auction_events FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'auction_events' AND policyname = 'Host manage events') THEN
    CREATE POLICY "Host manage events" ON public.auction_events
      FOR ALL USING (auth.uid() = host_user_id) WITH CHECK (auth.uid() = host_user_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.community_feed (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('purchase', 'squad', 'kit', 'milestone', 'event')),
  club_name text NOT NULL DEFAULT 'Football Universe Club',
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.community_feed ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'community_feed' AND policyname = 'Public read feed') THEN
    CREATE POLICY "Public read feed" ON public.community_feed FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'community_feed' AND policyname = 'Owner write feed') THEN
    CREATE POLICY "Owner write feed" ON public.community_feed
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 3. Auction Rooms 4.0 Columns (Pause/Resume, Featured Lots, Chat Mute, Events)
ALTER TABLE public.auction_rooms
  ADD COLUMN IF NOT EXISTS paused_remaining_seconds int,
  ADD COLUMN IF NOT EXISTS featured_player_ids text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS muted_participant_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.auction_events(id) ON DELETE SET NULL;

-- 4. Room Messages Emoji Reactions
ALTER TABLE public.room_messages
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 5. Club Identity Studio Banner & Typography Theme
ALTER TABLE public.club_identities
  ADD COLUMN IF NOT EXISTS banner_style text NOT NULL DEFAULT 'floodlight',
  ADD COLUMN IF NOT EXISTS typography_style text NOT NULL DEFAULT 'editorial';

-- 6. Performance Indexes for Discovery, Events & Social
CREATE INDEX IF NOT EXISTS idx_players_era ON public.players(era);
CREATE INDEX IF NOT EXISTS idx_players_birth_year ON public.players(birth_year);
CREATE INDEX IF NOT EXISTS idx_follows_follower ON public.manager_follows(follower_user_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON public.manager_follows(following_user_id);
CREATE INDEX IF NOT EXISTS idx_community_feed_created ON public.community_feed(created_at DESC);
