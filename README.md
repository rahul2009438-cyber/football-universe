# Football Universe

**Football Universe** is a full-stack football club auction, squad-building, and explainable AI tactical analysis platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **Supabase** (PostgreSQL + Auth + Realtime + PL/pgSQL row-level locking), and **Google Gemini** (with deterministic tactical fallback).

## Core Principles

- **Zero Player OVR Policy:** Individual player cards, profiles, AI reports, and room rankings **never** display or compute an Overall Rating (`OVR`).
- **No Match Gameplay / Match Simulation:** Strictly focused on **Club Selection + Live 10-Manager Auction + Squad Building + Explainable AI Analysis**.
- **Server-Authoritative Concurrency:** Bids (`place_auction_bid`) and lot settlements (`settle_current_lot`) execute inside PostgreSQL `FOR UPDATE` row-locked transactions with `UNIQUE(room_id, player_id)` constraints.
