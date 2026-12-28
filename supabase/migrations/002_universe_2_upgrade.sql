-- Football Universe 2.0 Migration: Official Club Logos, 500+ Player Metadata, Game Modes, Watchlists & Indexes
ALTER TABLE public.clubs
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS logo_license text DEFAULT 'Custom Alternative Identity',
  ADD COLUMN IF NOT EXISTS logo_attribution text DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_official_crest boolean NOT NULL DEFAULT false;

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS career_info text DEFAULT '',
  ADD COLUMN IF NOT EXISTS stats_verified jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferences jsonb NOT NULL DEFAULT '{"theme":"dark","art_style":"anime","sound_enabled":true,"sound_volume":0.5}'::jsonb,
  ADD COLUMN IF NOT EXISTS stats jsonb NOT NULL DEFAULT '{"auctions_played":0,"players_signed":0,"total_spent":0}'::jsonb,
  ADD COLUMN IF NOT EXISTS achievements text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.auction_rooms
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'ai' CHECK (mode IN ('ai', 'friends', 'matchmaking')),
  ADD COLUMN IF NOT EXISTS ai_difficulty text NOT NULL DEFAULT 'standard' CHECK (ai_difficulty IN ('casual', 'standard', 'expert')),
  ADD COLUMN IF NOT EXISTS lot_starting_bid int NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS public.player_watchlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  max_personal_bid int,
  preferred_position text,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, player_id)
);

ALTER TABLE public.player_watchlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own watchlist only" ON public.player_watchlists
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_players_position ON public.players(position);
CREATE INDEX IF NOT EXISTS idx_players_league ON public.players(league_id);
CREATE INDEX IF NOT EXISTS idx_players_category ON public.players(card_category);
CREATE INDEX IF NOT EXISTS idx_players_retired ON public.players(is_retired);
CREATE INDEX IF NOT EXISTS idx_rooms_mode_status ON public.auction_rooms(mode, status);
CREATE INDEX IF NOT EXISTS idx_watchlist_user ON public.player_watchlists(user_id);
