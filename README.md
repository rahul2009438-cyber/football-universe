# Football Universe 2.0

**Football Universe 2.0** is a full-stack football club auction, squad-building, and explainable AI tactical analysis platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS v4**, **Supabase** (PostgreSQL + Auth + Realtime + PL/pgSQL row-level locking), and **Google Gemini** (with deterministic tactical fallback).

## Core Principles

- **Zero Player OVR Policy:** Individual player cards, profiles, AI reports, and room rankings **never** display or compute an Overall Rating (`OVR`). Players are evaluated through verified tactical roles, career context, positional coverage, and squad synergy.
- **No Match Gameplay / Match Simulation:** Focused strictly on **Club Selection + Live 10-Manager Auction + Squad Building + Explainable AI Analysis**.
- **Server-Authoritative Concurrency:** Bids (`place_auction_bid`) and lot settlements (`settle_current_lot`) execute inside PostgreSQL `FOR UPDATE` row-locked transactions restricted exclusively to `service_role`, with `UNIQUE(room_id, player_id)` constraints preventing duplicate purchases or overspent budgets.

## 2.0 Features & Verified Dataset Scope

1. **9-Section Navigation + Dark/Light Theme:** Home, My Club, Player Collection, Live Auction, Squad Builder, AI Manager, Rankings, Profile, Settings — complete with persistent Dark & Light mode.
2. **Verified Player & Club Database (`660` Players · `50` Clubs · `19` Competitions):**
   - Seeded with **660 verified unique players** (`660` with verified Wikimedia Commons portraits; `6` extra candidates skipped due to missing thumbnails, logged in `scripts/seed_report.json`).
   - Covers **50 global clubs** (`18` verified free-licensed Wikimedia Commons crests + `32` clearly labeled Custom Alternative Club Identities) across **19 competitions**, plus an **Authorized JSON Dataset Importer** (`/api/players/import`).
3. **Collectible Card Art Studio (Anime Default + Realistic Mode):** Consistent head-safe portrait framing (`object-[50%_15%]`), rarity tiers (`Legendary`, `Icon`, `Gold Elite`, `Blue All-Star`, `Special Edition`, `Common`), and toggleable Anime / Realistic rendering.
4. **Three Auction Game Modes (`10` Occupied Slots Always):**
   - **Mode A (`ai`):** Play against configurable AI difficulties & personalities across chosen clubs.
   - **Mode B (`friends`):** Private rooms, invite URLs, Ready status checks, AI fill, and Rematch.
   - **Mode C (`matchmaking`):** Server-side public matchmaking (`POST /api/rooms/matchmake`) with reconnect recovery.
5. **Live Auction Arena:** Quick bids (`+1/+5/+10/+25/+50`), custom bid input, bid animations & hammer `SOLD`/`UNSOLD` overlays, Web Audio sound FX with volume control, Live Squad Purchase Tracker, Private RLS-locked Watchlist, Smart Budgets (`ai_recommended`, `random`, `preset`, `custom`), proportional `lot_starting_bid`, AI strategic commentary, and mobile bottom bid dock.

## Environment Variables (Server vs Client Separation)

See `.env.example` (never commit `.env.local` or secrets):

- `NEXT_PUBLIC_SUPABASE_URL` (client + server)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (client + server, RLS-scoped)
- `SUPABASE_SERVICE_ROLE_KEY` (**server-only**, never `NEXT_PUBLIC_`)
- `GEMINI_API_KEY` (**server-only**, optional for LLM narrative enrichment)
- `GEMINI_MODEL` (**server-only**, optional, defaults to `gemini-2.5-flash-lite`)
