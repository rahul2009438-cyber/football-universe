-- Football Universe Complete Production Schema, RLS, Realtime & Locked RPCs
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.leagues (
  id text PRIMARY KEY,
  name text NOT NULL,
  country text NOT NULL,
  confederation text NOT NULL,
  tier int NOT NULL DEFAULT 1,
  logo_code text
);

CREATE TABLE IF NOT EXISTS public.clubs (
  id text PRIMARY KEY,
  name text NOT NULL,
  short_name text NOT NULL,
  league_id text REFERENCES public.leagues(id),
  country text NOT NULL,
  founded_year int,
  stadium text,
  primary_color text NOT NULL,
  secondary_color text NOT NULL,
  accent_color text NOT NULL DEFAULT '#D4AF37',
  badge_code text,
  tactical_identity text
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  preferred_club_id text REFERENCES public.clubs(id),
  bio text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.players (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  full_name text NOT NULL,
  common_name text NOT NULL,
  nationality text NOT NULL,
  nationality_code text NOT NULL,
  birth_year int,
  age int,
  is_retired boolean NOT NULL DEFAULT false,
  era text NOT NULL DEFAULT 'active',
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  secondary_positions text[] NOT NULL DEFAULT '{}',
  preferred_foot text DEFAULT 'Right',
  club_id text REFERENCES public.clubs(id),
  club_name text NOT NULL,
  league_id text REFERENCES public.leagues(id),
  league_name text NOT NULL,
  card_category text NOT NULL CHECK (card_category IN ('Gold Elite', 'Legendary', 'Icon', 'Blue All-Star', 'Common', 'Special Edition')),
  portrait_url text,
  image_license text NOT NULL DEFAULT 'Wikimedia Commons',
  image_attribution text DEFAULT '',
  data_source text NOT NULL DEFAULT 'Wikipedia REST/Action API',
  source_url text,
  base_auction_value int NOT NULL DEFAULT 10,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.player_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  acquired_via text NOT NULL DEFAULT 'scouted',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.club_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  base_club_id text REFERENCES public.clubs(id),
  custom_name text NOT NULL,
  primary_color text NOT NULL,
  secondary_color text NOT NULL,
  accent_color text NOT NULL,
  home_kit_pattern text NOT NULL DEFAULT 'stripes',
  away_kit_pattern text NOT NULL DEFAULT 'sash',
  third_kit_pattern text NOT NULL DEFAULT 'gradient',
  stadium_name text NOT NULL DEFAULT 'Universe Arena',
  stadium_theme text NOT NULL DEFAULT 'floodlight-arena',
  motto text DEFAULT 'Built for Glory',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.auction_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  name text NOT NULL,
  host_user_id uuid REFERENCES auth.users(id),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  status text NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'live', 'paused', 'completed')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  player_queue text[] NOT NULL DEFAULT '{}',
  current_queue_index int NOT NULL DEFAULT 0,
  current_player_id text REFERENCES public.players(id),
  current_bid int NOT NULL DEFAULT 0,
  highest_bidder_slot_id uuid,
  round_started_at timestamptz,
  round_ends_at timestamptz,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.room_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  slot_number int NOT NULL CHECK (slot_number BETWEEN 1 AND 10),
  is_ai boolean NOT NULL DEFAULT false,
  user_id uuid REFERENCES auth.users(id),
  manager_name text NOT NULL,
  ai_personality text,
  club_id text REFERENCES public.clubs(id),
  club_name text NOT NULL,
  club_colors jsonb NOT NULL DEFAULT '{}'::jsonb,
  budget_starting int NOT NULL,
  budget_remaining int NOT NULL,
  auto_bid_max int,
  is_ready boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, slot_number)
);

CREATE TABLE IF NOT EXISTS public.bids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES public.players(id),
  participant_id uuid NOT NULL REFERENCES public.room_participants(id) ON DELETE CASCADE,
  amount int NOT NULL,
  is_auto_bid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES public.players(id),
  participant_id uuid NOT NULL REFERENCES public.room_participants(id) ON DELETE CASCADE,
  price int NOT NULL,
  lot_number int NOT NULL,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  participant_id uuid REFERENCES public.room_participants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  formation text NOT NULL DEFAULT '4-3-3',
  tactical_style text NOT NULL DEFAULT 'Balanced Possession',
  lineup jsonb NOT NULL DEFAULT '{"starters":{},"bench":[]}'::jsonb,
  ai_analysis jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, participant_id)
);

CREATE TABLE IF NOT EXISTS public.room_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  participant_id uuid REFERENCES public.room_participants(id) ON DELETE SET NULL,
  sender_name text NOT NULL,
  message_type text NOT NULL DEFAULT 'chat' CHECK (message_type IN ('chat', 'bid', 'sold', 'unsold', 'system')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rankings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.auction_rooms(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.room_participants(id) ON DELETE CASCADE,
  overall_rank int NOT NULL,
  category_awards text[] NOT NULL DEFAULT '{}',
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  explanation text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(room_id, participant_id)
);

-- Enable RLS across all 13 tables
ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rankings ENABLE ROW LEVEL SECURITY;

-- Realtime Publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;
ALTER PUBLICATION supabase_realtime ADD TABLE public.purchases;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_messages;

-- Server-Authoritative Auction RPCs (service_role only)
REVOKE ALL ON FUNCTION public.place_auction_bid(uuid, uuid, text, int, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_auction_bid(uuid, uuid, text, int, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.settle_current_lot(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_current_lot(uuid, boolean) TO service_role;
