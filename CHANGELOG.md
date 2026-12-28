# Changelog — Football Universe

## [2.0.0] — 2026-12-28

### Major Upgrades
- **Netlify Production Readiness:** Added `netlify.toml` configured for Next.js 15 SSR, App Router API routes, and `@netlify/plugin-nextjs`.
- **Database Expansion (`660` Verified Players, `50` Clubs, `19` Competitions):**
  - Applied Supabase migration `002_universe_2_upgrade.sql` adding club crest metadata (`logo_url`, `logo_license`, `logo_attribution`, `is_official_crest`), player career metadata (`career_info`, `stats_verified`), profile preferences/stats/achievements, `auction_rooms(mode, ai_difficulty, lot_starting_bid)`, and strict RLS-protected `player_watchlists`.
  - Seeded **660 verified active & retired players** (`656` with verified Wikimedia Commons portraits; `6` candidates skipped cleanly for missing thumbnails — see `scripts/seed_report.json`) across **50 clubs** (`18` verified free-licensed Wikimedia Commons crests + `32` clearly labeled Custom Alternative Club Identities) and **19 leagues/competitions**.
- **Theme & Artwork Studio (`Dark` / `Light` + `Anime` / `Realistic`):**
  - Added global persistent Dark & Light theme switcher (`ThemeArtProvider` + `@custom-variant dark`) with readable contrast across all 9 pages.
  - Added collectible Anime / Illustrated cel-shaded card filter (`#fu-anime-cel` SVG filter) as default with instant toggle to Realistic portrait mode, and head-safe framing (`object-[50%_15%]`).
  - Strictly preserved **Zero Player OVR** across every surface.
- **Three Auction Game Modes (`AI` / `Friends` / `Matchmaking`):**
  - **Mode A (Play with AI):** Select difficulty (`casual`, `standard`, `expert`), AI personalities, and participating clubs.
  - **Mode B (Play with Friends):** Private room codes, shareable invite URLs, host controls, ready toggles, AI slot filling, and Rematch flow.
  - **Mode C (Random Online Matchmaking):** Server-side matchmaking endpoint (`POST /api/rooms/matchmake`) with duplicate-participation prevention and seamless reconnect recovery.
- **Advanced Live Auction Experience:**
  - Quick bid buttons (`+1`, `+5`, `+10`, `+25`, `+50`), custom bid input, bid pulse & hammer `SOLD`/`UNSOLD` overlay animations, Web Audio API synthesized sound FX (autoplay-safe with mute + volume slider), expandable **Live Squad Purchase Tracker**, **Private Watchlist Drawer** (RLS-locked personal max bids), Smart Budget presets (`preset`, `custom`, `ai_recommended`, `random`), proportional `lot_starting_bid` scaling, AI strategic bidding explanations, post-auction Best Bargain / Most Expensive Signing summary, and mobile sticky quick-bid bar.
- **Profile, Settings & Rankings Upgrades:**
  - Added Manager Stats, Achievement Badges, Private Watchlist management, interactive Theme/Art/Audio controls, and verified club crests on Rankings.
