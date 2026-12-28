# Football Universe

**Football Universe** is a full-stack football club auction, squad-building, and explainable AI tactical analysis platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **Supabase** (PostgreSQL + Auth + Realtime + PL/pgSQL row-level locking), and **Google Gemini** (with deterministic tactical fallback).

## Core Principles

- **Zero Player OVR Policy:** Individual player cards, profiles, AI reports, and room rankings **never** display or compute an Overall Rating (`OVR`). Players are evaluated through verified tactical roles, playstyle tags, positional coverage, and squad synergy.
- **No Match Gameplay / Match Simulation:** Strictly focused on **Club Selection + Live 10-Manager Auction + Squad Building + Explainable AI Analysis**.
- **Server-Authoritative Concurrency:** Bids (`place_auction_bid`) and lot settlements (`settle_current_lot`) execute inside PostgreSQL `FOR UPDATE` row-locked transactions restricted exclusively to `service_role`, with `UNIQUE(room_id, player_id)` constraints to guarantee zero duplicate purchases or overspent budgets.

## Features & Verified Dataset Scope

1. **9-Section Navigation:** Home, My Club, Player Collection, Live Auction, Squad Builder, AI Manager, Rankings, Profile, Settings.
2. **Verified Player Database (116-Player Scope):** Currently seeded with **116 verified players** (active pros & retired legends) across **31 clubs** and **13 competitions** using Wikipedia/Wikimedia Commons attribution. This is a curated verified catalog—not claimed as an exhaustive worldwide directory—and includes an **Authorized JSON Dataset Importer** (`/api/players/import`) with duplicate prevention.
3. **10-Slot Multiplayer Auction Rooms:** Always 10 occupied club-manager slots (`1..10` humans, with 7 AI manager personalities filling remaining slots), configurable budgets, squad sizes, increments, countdowns, anti-snipe extension, private auto-bid limits, live room chat, and reconnection recovery.
4. **Interactive Squad Builder:** `4-3-3`, `4-4-2`, `4-2-3-1`, `3-5-2`, `4-1-2-1-2` formations with drag-and-drop or click assignment, natural vs out-of-position indicators, and persistent saving.
5. **Explainable AI Tactical Director & Rankings:** Department grades with reasoning, player combination insights, missing-role alerts, smart auction targets, multi-squad comparison (connected to live/completed rooms & saved squads), conversational assistant, and post-auction room leaderboards.

## Environment Variables (Server vs Client Separation)

See `.env.example` (never commit `.env.local` or secrets):

- `NEXT_PUBLIC_SUPABASE_URL` (client + server)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (client + server, RLS-scoped)
- `SUPABASE_SERVICE_ROLE_KEY` (**server-only**, never `NEXT_PUBLIC_`)
- `GEMINI_API_KEY` (**server-only**, optional for LLM narrative enrichment)
- `GEMINI_MODEL` (**server-only**, optional, defaults to `gemini-2.5-flash-lite`)
