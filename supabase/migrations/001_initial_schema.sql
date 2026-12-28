-- Football Universe Initial Schema & Server-Authoritative Auction RPCs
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