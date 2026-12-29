# Changelog — Football Universe

## [4.0.0] — 2026-12-29

### Football Universe 4.0 — Next-Generation Global Football Ecosystem
- **Advanced Player Auction Pool System (`src/lib/pool-engine.ts`, `/api/pools/preview`, `/auction`, `/api/rooms`):**
  - Added 4 selectable auction player pool modes (`Legends Only`, `Present Stars`, `Mixed Universe` with 50/50, 30/70, 70/30 blends, and `Classic Random`) plus the **Custom Player Pool Builder** (`GK/DEF/MID/FWD`, Young/Experienced, Era, Active/Legends, Specific Countries, Specific Leagues, Specific Clubs) and **Position-Based Auction Rounds** (`GK → DEF → MID → FWD`).
  - Added live eligible-player pool preview, duplicate-free sequence locking, and identical `player_queue` distribution across all 10 clubs in AI, Friends, and Matchmaking modes.
- **Player Discovery & Intelligence (`/discover`, `/api/discover`, `/players/[id]`):**
  - Built **Player Discovery Center** with **Present Stars**, **Legendary Archive** (era + position filters), **Young Talent Radar** (age band U20/U22/23–25, position, league filters), **Hidden Gems** (explainable low-base multi-role profiles), **Position-Specific Discovery** (GK/DEF/MID/Wingers/Strikers), **Player Comparison Studio** (up to 4 players side by side), **Availability Intelligence** (`On Block`, `Queued`, `Unsold`, `Signed`, `Ready`), **Career Timelines**, and **Scouting Reports**.
- **Advanced Live Auction Room (`/auction/[code]`, `/api/rooms/[code]`):**
  - Added **Auction Draft Room** with **Host Queue Manager** (reorder upcoming lots), **Featured Player Lots**, **Auction Strategy Dashboard**, **Bid Activity Heatmap**, **Auction Statistics Dashboard**, **Synchronized Pause/Resume**, **Room Chat Moderation (Mute)** + **Emoji Reactions**, **Spectator Mode**, and **Shareable Signing Card PNG Export**.
- **Club Management, Chemistry & Social Ecosystem (`/club`, `/squad`, `/vault`, `/community`, `/profile`, `/club/share/[id]`):**
  - Added explainable **Squad Chemistry Insights** (`src/lib/ai/chemistry-engine.ts`), **Bench Optimization**, **Squad Presentation Mode**, **Club Identity Studio** (`banner_style`, `typography_style`), **Public Club Showcases**, **Friends Club Comparison**, **Manager Following** (`manager_follows`), **Community Rankings**, **Tournament-Style Auction Events** (`auction_events`), **Club Announcement Feed** (`community_feed`), and **Profile Progression & Trophy Cabinet**.

## [3.0.0] — 2026-12-29

### Football Universe 3.0 Master Upgrade: Live Auction Engine Overhaul, Club Vault, Zero Universal XI, Real Kits & Currency System
- **Live Auction Engine Repair & Stuck Crest/SOLD Glitch Fix (`003_universe_3_upgrade.sql` + `src/app/auction/[code]/page.tsx`):**
  - Added atomic `last_settled_lot` snapshot & `unsold_queue` inside `settle_current_lot`, plus `start_reauction_round` RPC (`service_role` only).
  - Replaced racing toast effect with an explicit finite-state SOLD/UNSOLD overlay machine (`dismissedOverlaysRef` + isolated `2200ms` timer + click dismiss) so winning club crests disappear reliably before the next lot loads.
  - Added clear bid status badges (`BID_SUBMITTED`, `BID_ACCEPTED`, `HIGHEST_BIDDER`, `OUTBID`, `AUCTION_SOLD`, `AUCTION_UNSOLD`), server-clock countdown sync, Live Bid Activity (`Manager -> Club -> Amount -> Timestamp`) with searchable filter, Auction Replay, Fairness Monitor, Position Requirement Alerts, Budget Warnings, Auction Notifications, and Unsold Re-Auction rounds.
- **Removed Universal First XI & Built Exclusive Club Vault (`src/app/vault/page.tsx`, `/api/vault`, `/api/squads`):**
  - Removed unpurchased sandbox pool & `Universe First XI` from `/squad` and synthetic pool presets from `/ai-manager`.
  - Enforced server-side ownership validation (`PUT /api/squads` verifies every starter/bench/reserve player exists in confirmed `purchases` for that manager/club).
  - Built `/vault` with Individual Club Vault, Financial Dashboard (initial, remaining, total spent, avg/high/low price), 10-Club Room Squad Dashboard & Comparison, Transfer Ledger export, Smart Budget Planner, and Global Player Ownership Lookup.
- **Multi-Currency Conversion & Memory (`USD $`, `INR ₹`, `EUR €`) (`src/lib/currency.ts`, `/api/fx`, `ThemeArtProvider`):**
  - Added live ECB/Frankfurter FX API with 6-hour server cache, transparent baseline fallback, Indian comma formatting (`en-IN`) + Lakh/Crore notation for INR, Billion/Million notation for USD & EUR, and persisted `localStorage` + `profiles.preferences.currency` memory without altering underlying server EUR bids.
- **Real Club Kit Customization Studio (`src/components/KitCustomizer.tsx`, `/club`, `/club/share/[id]`):**
  - Added full visual editor for Home, Away, and Third kits (9 geometric patterns, 4 collar styles, 4 sleeve styles, 8 color channels, shorts, socks, squad number, back name, chest label, and Kit Preset Library) + Public Shareable Club Profiles.
- **Database Completion & Verification (`919` Clubs, `849` Verified Official Crests, `49` Divisions, `660` Verified Players):**
  - Added `0` duplicates verified across all `660` players (`205` active, `455` retired) and expanded clubs to `919` across `49` global divisions.
  - Added Global Search (`/api/search` + `Ctrl+K` modal in `AppShell`), Player Value Analysis verdicts, and PNG Tactical Squad Sheet export.

## [2.1.0] — 2026-12-29

### World Clubs, Real Crests & eFootball / EA FC Division Club Choice
- **Global Divisions & Clubs Expansion (`917` Clubs · `49` Divisions · `838` Verified Official Crests):**
  - Expanded competitions from `19` to **`49` divisions** across UEFA (25 Tier 1 leagues + 5 Tier 2 divisions including EFL Championship, LaLiga 2, Serie B, 2. Bundesliga, Ligue 2), CONMEBOL (Brazil, Argentina, Colombia, Chile, Uruguay), CONCACAF (MLS, Liga MX), AFC/OFC (Saudi Pro League, J1 League, K League 1, Indian Super League, Chinese Super League, Qatar Stars League, A-League Men), and CAF (Egypt, South Africa, Morocco).
  - Seeded and HTTP-verified **`838` real club crests** via `luukhopman/football-logos` (jsDelivr CDN) and Wikipedia/Wikimedia PageImages (`scripts/expand_world_clubs.py`, `scripts/fix_remaining_crests.py`), while retaining **`79`** clearly labeled Custom Alternative Identities where free crest thumbnails were unavailable.
- **eFootball / EA Sports FC Style Club Choice (`DivisionClubPicker`):**
  - Built hierarchical Confederation -> Country & Division (Tier 1 & Tier 2) -> Official Club Crest Grid browser (`src/components/DivisionClubPicker.tsx`) with global search, verified-crest toggle, and division tier filters.
  - Integrated into `/club` (`Club Choice & Identity Studio` with active club spotlight & 3 kits), `/auction` (`Browse by Division` modal + `<optgroup>` league grouping for both Your Club and Participating AI Clubs), and `/auction/[code]` pre-auction lobby club switcher.
  - Upgraded `/api/clubs` pagination (`range` loop up to 4,000 rows) and `ClubCrest` image-error reset on club switch.

## [2.0.1] — 2026-12-29

### QA Audit, Stability & Security Hardening
- **API Authorization & Privacy:** Enforced participant ownership check before persisting `ai_analysis` in `/api/ai/analyze-squad`, redacted `auto_bid_max` in `/api/rankings`, and blocked duplicate club claims (`select_club`) plus invalid room-state transitions (`toggle_ready`, `set_auto_bid`) in `/api/rooms/[code]`.
- **Rate Limiting & Query Sanitization:** Added sliding-window rate limiting (`src/lib/rate-limit.ts`) across `/api/auth/demo`, `/api/players/import`, `/api/rooms`, `/api/rooms/matchmake`, `/api/rooms/[code]/bid`, `/api/rooms/[code]/chat`, and `/api/ai/*`; sanitized PostgREST `.or()` search characters in `/api/players` & `/api/clubs`; scoped completed-auction player lookups in `/api/rooms/[code]/tick`.
- **UI & Auth UX Fixes:** Reset `PlayerCard` `imgError` state when lot/player changes (plus `key={currentPlayer.id}` in live auction stage), and added clear guidance when Supabase free-tier signup confirmation SMTP reaches rate limits.

## [2.0.0] — 2026-12-28

### Major Upgrades
- **Netlify Production Readiness:** Added `netlify.toml` configured for Next.js 15 SSR, App Router API routes, and `@netlify/plugin-nextjs`.
- **Database Expansion (`660` Verified Players, `50` Clubs, `19` Competitions):**
  - Applied Supabase migration `002_universe_2_upgrade.sql` adding club crest metadata (`logo_url`, `logo_license`, `logo_attribution`, `is_official_crest`), player career metadata (`career_info`, `stats_verified`), profile preferences/stats/achievements, `auction_rooms(mode, ai_difficulty, lot_starting_bid)`, and strict RLS-protected `player_watchlists`.
  - Seeded **660 verified active & retired players** (`660` with verified Wikimedia Commons portraits; `6` extra candidates skipped cleanly for missing thumbnails — see `scripts/seed_report.json`) across **50 clubs** (`18` verified free-licensed Wikimedia Commons crests + `32` clearly labeled Custom Alternative Club Identities) and **19 leagues/competitions**.
- **Theme & Artwork Studio (`Dark` / `Light` + `Anime` / `Realistic`):**
  - Added global persistent Dark & Light theme switcher (`ThemeArtProvider` + `@custom-variant dark`) with readable contrast across all 9 pages.
  - Added collectible Anime / Illustrated cel-shaded card filter (`#fu-anime-cel` SVG filter) as default with instant toggle to Realistic portrait mode, and head-safe framing (`object-[50%_15%]`).
  - Strictly preserved **Zero Player OVR** across every surface.
- **Three Auction Game Modes (`AI` / `Friends` / `Matchmaking`):**
  - **Mode A (Play with AI):** Select difficulty (`rookie`, `tactical`, `elite`), AI personalities, and participating clubs.
  - **Mode B (Play with Friends):** Private room codes, shareable invite URLs, host controls, ready toggles, AI slot filling, and Rematch flow.
  - **Mode C (Random Online Matchmaking):** Server-side matchmaking endpoint (`POST /api/rooms/matchmake`) with duplicate-participation prevention and seamless reconnect recovery.
- **Advanced Live Auction Experience:**
  - Quick bid buttons (`+1`, `+5`, `+10`, `+25`, `+50`), custom bid input, bid pulse & hammer `SOLD`/`UNSOLD` overlay animations, Web Audio API synthesized sound FX (autoplay-safe with mute + volume slider), expandable **Live Squad Purchase Tracker**, **Private Watchlist Drawer** (RLS-locked personal max bids), Smart Budget presets (`preset`, `custom`, `ai_recommended`, `random`), proportional `lot_starting_bid` scaling, AI strategic bidding explanations, post-auction Best Bargain / Most Expensive Signing summary, and mobile sticky quick-bid bar.
- **Profile, Settings & Rankings Upgrades:**
  - Added Manager Stats, Achievement Badges, Private Watchlist management, interactive Theme/Art/Audio controls, and verified club crests on Rankings.
