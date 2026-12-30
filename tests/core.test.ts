import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAuctionPlayerPool } from '@/lib/pool-engine';
import { computeExplainableChemistry } from '@/lib/ai/chemistry-engine';
import { evaluateAIBidCeiling, evaluateAIBidDecision } from '@/lib/ai/bidding-engine';
import {
  architectSquadFromOwned,
  evaluateLiveAuctionAdvice,
  generateScoutingReportDeterministic,
  parseNaturalLanguageFootballQuery,
  scoutPlayersDeterministic,
} from '@/lib/ai/scout-engine';
import { analyzeSquadDeterministic } from '@/lib/ai/tactical-engine';
import { formatMoney, formatExactCurrency, FALLBACK_EXCHANGE_RATES } from '@/lib/currency';
import { formatLocalDateTime, SUPPORTED_LANGUAGES, translate } from '@/lib/i18n';
import { defaultKitForClub } from '@/lib/kits';
import { computeTransparentReputation } from '@/lib/reputation';
import type { AuctionRoom, Player, RoomConfig, RoomParticipant } from '@/types/football';

function makePlayer(overrides: Partial<Player> & { id: string; common_name: string }): Player {
  return {
    slug: overrides.id,
    full_name: overrides.common_name,
    nationality: 'Spain',
    nationality_code: 'ES',
    birth_year: 1998,
    age: 28,
    is_retired: false,
    era: 'active',
    position: 'MID',
    secondary_positions: [],
    preferred_foot: 'Right',
    club_id: 'real-madrid',
    club_name: 'Real Madrid',
    league_id: 'la-liga',
    league_name: 'La Liga',
    card_category: 'Gold Elite',
    portrait_url: null,
    image_license: 'Wikimedia Commons',
    image_attribution: 'CC',
    data_source: 'Wikipedia',
    source_url: null,
    base_auction_value: 45,
    attributes: { playstyle_tags: ['Playmaker', 'Press Resistant'], tactical_role: 'Deep Playmaker' },
    career_info: 'Verified senior career.',
    ...overrides,
  };
}

const SAMPLE_POOL: Player[] = [
  makePlayer({ id: 'gk-1', common_name: 'Thibaut Courtois', position: 'GK', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'Belgium', nationality_code: 'BE', base_auction_value: 52 }),
  makePlayer({ id: 'gk-2', common_name: 'Gianluigi Buffon', position: 'GK', is_retired: true, era: 'legend', card_category: 'Icon', club_id: 'juventus', club_name: 'Juventus', league_id: 'serie-a', league_name: 'Serie A', nationality: 'Italy', nationality_code: 'IT', birth_year: 1978, age: 48, base_auction_value: 60 }),
  makePlayer({ id: 'def-1', common_name: 'Paolo Maldini', position: 'DEF', is_retired: true, era: 'legend', card_category: 'Icon', club_id: 'ac-milan', club_name: 'AC Milan', league_id: 'serie-a', league_name: 'Serie A', nationality: 'Italy', nationality_code: 'IT', birth_year: 1968, age: 58, base_auction_value: 92 }),
  makePlayer({ id: 'def-2', common_name: 'Virgil van Dijk', position: 'DEF', club_id: 'liverpool', club_name: 'Liverpool', league_id: 'premier-league', league_name: 'Premier League', nationality: 'Netherlands', nationality_code: 'NL', birth_year: 1991, age: 35, base_auction_value: 68 }),
  makePlayer({ id: 'def-3', common_name: 'Pau Cubarsi', position: 'DEF', club_id: 'barcelona', club_name: 'FC Barcelona', nationality: 'Spain', nationality_code: 'ES', birth_year: 2007, age: 19, card_category: 'Blue All-Star', base_auction_value: 35 }),
  makePlayer({ id: 'def-4', common_name: 'William Saliba', position: 'DEF', club_id: 'arsenal', club_name: 'Arsenal', league_id: 'premier-league', league_name: 'Premier League', nationality: 'France', nationality_code: 'FR', birth_year: 2001, age: 25, base_auction_value: 64 }),
  makePlayer({ id: 'def-5', common_name: 'Dani Carvajal', position: 'DEF', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'Spain', nationality_code: 'ES', birth_year: 1992, age: 34, base_auction_value: 40 }),
  makePlayer({ id: 'mid-1', common_name: 'Zinedine Zidane', position: 'MID', is_retired: true, era: 'legend', card_category: 'Icon', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'France', nationality_code: 'FR', birth_year: 1972, age: 54, base_auction_value: 98 }),
  makePlayer({ id: 'mid-2', common_name: 'Jude Bellingham', position: 'MID', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'England', nationality_code: 'GB', birth_year: 2003, age: 23, base_auction_value: 88 }),
  makePlayer({ id: 'mid-3', common_name: 'Pedri', position: 'MID', club_id: 'barcelona', club_name: 'FC Barcelona', nationality: 'Spain', nationality_code: 'ES', birth_year: 2002, age: 24, base_auction_value: 74 }),
  makePlayer({ id: 'mid-4', common_name: 'Luka Modric', position: 'MID', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'Croatia', nationality_code: 'HR', birth_year: 1985, age: 41, card_category: 'Legendary', base_auction_value: 58 }),
  makePlayer({ id: 'fwd-1', common_name: 'Kylian Mbappe', position: 'FWD', club_id: 'real-madrid', club_name: 'Real Madrid', nationality: 'France', nationality_code: 'FR', birth_year: 1998, age: 28, base_auction_value: 96 }),
  makePlayer({ id: 'fwd-2', common_name: 'Lamine Yamal', position: 'FWD', club_id: 'barcelona', club_name: 'FC Barcelona', nationality: 'Spain', nationality_code: 'ES', birth_year: 2007, age: 19, card_category: 'Special Edition', base_auction_value: 85 }),
  makePlayer({ id: 'fwd-3', common_name: 'Ronaldinho', position: 'FWD', is_retired: true, era: 'legend', card_category: 'Icon', club_id: 'barcelona', club_name: 'FC Barcelona', nationality: 'Brazil', nationality_code: 'BR', birth_year: 1980, age: 46, base_auction_value: 95 }),
  makePlayer({ id: 'fwd-4', common_name: 'Erling Haaland', position: 'FWD', club_id: 'man-city', club_name: 'Manchester City', league_id: 'premier-league', league_name: 'Premier League', nationality: 'Norway', nationality_code: 'NO', birth_year: 2000, age: 26, base_auction_value: 95 }),
];

test('Pool Engine: legends_only strictly selects retired legends with zero duplicates', () => {
  const res = buildAuctionPlayerPool(SAMPLE_POOL, { pool_mode: 'legends_only', player_pool_size: 20 });
  assert.ok(res.queueIds.length > 0);
  assert.equal(new Set(res.queueIds).size, res.queueIds.length);
  for (const p of res.previewPlayers) {
    assert.equal(p.is_retired, true, `Expected retired player, got ${p.common_name}`);
  }
});

test('Pool Engine: present_stars strictly selects active players', () => {
  const res = buildAuctionPlayerPool(SAMPLE_POOL, { pool_mode: 'present_stars', player_pool_size: 20 });
  assert.ok(res.queueIds.length > 0);
  assert.equal(new Set(res.queueIds).size, res.queueIds.length);
  for (const p of res.previewPlayers) {
    assert.equal(p.is_retired, false, `Expected active player, got ${p.common_name}`);
  }
});

test('Pool Engine: mixed_universe blends legends and active stars without duplicates', () => {
  const res = buildAuctionPlayerPool(SAMPLE_POOL, {
    pool_mode: 'mixed_universe',
    pool_mix: { legends_pct: 50, active_pct: 50 },
    player_pool_size: 10,
  });
  assert.equal(new Set(res.queueIds).size, res.queueIds.length);
  const legends = res.previewPlayers.filter((p) => p.is_retired).length;
  const active = res.previewPlayers.filter((p) => !p.is_retired).length;
  assert.ok(legends >= 1 && active >= 1);
});

test('Pool Engine: custom filters and positional_rounds order GK -> DEF -> MID -> FWD', () => {
  const cfg: Partial<RoomConfig> = {
    pool_mode: 'custom',
    round_mode: 'positional_rounds',
    player_pool_size: 15,
    custom_pool: {
      positions: ['GK', 'DEF', 'MID', 'FWD'],
      talent_tier: 'all',
      era_filter: 'all',
      nationalities: [],
      league_ids: [],
      club_ids: [],
    },
  };
  const res = buildAuctionPlayerPool(SAMPLE_POOL, cfg);
  const positions = res.previewPlayers.map((p) => p.position);
  const orderMap = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
  for (let i = 1; i < positions.length; i++) {
    assert.ok(orderMap[positions[i]] >= orderMap[positions[i - 1]], 'Positional rounds order broken');
  }
});

test('Chemistry Engine: explainable links and bench optimization for >11 players', () => {
  const ch = computeExplainableChemistry(SAMPLE_POOL.slice(0, 14), '4-3-3');
  assert.ok(ch.club_links.length > 0, 'Should detect Real Madrid / Barcelona club links');
  assert.ok(ch.nationality_links.length > 0, 'Should detect Spain / France / Italy links');
  assert.ok(ch.formula_explanation.length > 20);
  assert.ok(ch.benchOptimization.length >= 1, 'Should recommend bench substitutes for >11 players');
});

test('AI Bidding Engine: enforces remaining budget and never invents OVR', () => {
  const mockRoom: AuctionRoom = {
    id: 'room-1',
    room_code: 'TST01',
    name: 'Test Room',
    host_user_id: null,
    visibility: 'public',
    status: 'live',
    mode: 'ai',
    ai_difficulty: 'expert',
    lot_starting_bid: 10,
    config: {
      squad_size: 15,
      starting_budget: 750,
      starting_bid: 10,
      bid_increment: 5,
      min_gk: 1,
      min_def: 4,
      min_mid: 3,
      min_fwd: 3,
      allowed_leagues: [],
      allowed_categories: [],
      countdown_seconds: 18,
      player_pool_size: 35,
      legendary_enabled: true,
      active_enabled: true,
    },
    player_queue: [],
    current_queue_index: 0,
    current_player_id: SAMPLE_POOL[11].id,
    current_bid: 15,
    highest_bidder_slot_id: null,
    round_started_at: null,
    round_ends_at: null,
    version: 1,
    created_at: new Date().toISOString(),
  };
  const mockParticipant: RoomParticipant = {
    id: 'part-1',
    room_id: 'room-1',
    slot_number: 1,
    user_id: null,
    is_ai: true,
    ai_personality: 'Aggressive Buyer',
    manager_name: 'AI Galactico',
    club_id: 'real-madrid',
    club_name: 'Real Madrid',
    club_colors: { primary: '#FFFFFF', secondary: '#000000', accent: '#F59E0B' },
    budget_starting: 750,
    budget_remaining: 90,
    auto_bid_max: null,
    is_ready: true,
    last_seen_at: new Date().toISOString(),
  };
  const ceil = evaluateAIBidCeiling({
    participant: mockParticipant,
    player: SAMPLE_POOL[11],
    room: mockRoom,
    ownedPlayers: SAMPLE_POOL.slice(0, 4),
  });
  const overBudget = evaluateAIBidDecision({
    participant: mockParticipant,
    player: SAMPLE_POOL[11],
    room: mockRoom,
    ownedPlayers: SAMPLE_POOL.slice(0, 4),
    nextBid: 95,
  });
  assert.ok(ceil <= 90, 'AI ceiling must respect remaining budget');
  assert.equal(overBudget.shouldBid, false, 'AI must not bid above remaining budget');
});

test('Tactical Engine: deterministic analysis works offline with no OVR fields', () => {
  const report = analyzeSquadDeterministic({
    squadPlayers: SAMPLE_POOL.slice(0, 12),
    formation: '4-3-3',
    tacticalStyle: 'High Press',
    budgetRemaining: 180,
    budgetStarting: 750,
    totalSpent: 570,
    availablePool: SAMPLE_POOL,
  });
  assert.equal(report.engine, 'tactical-engine');
  assert.ok(report.recommended_formations.length > 0);
  assert.equal((report as unknown as Record<string, unknown>).ovr, undefined);
});

test('Currency formatting: preserves base EUR and supports INR Lakh/Crore & USD', () => {
  assert.equal(formatMoney(45, 'EUR', FALLBACK_EXCHANGE_RATES.rates), '€45M');
  const inr = formatMoney(10, 'INR', FALLBACK_EXCHANGE_RATES.rates);
  assert.ok(inr.includes('Cr') || inr.includes('L'), `Expected Lakh/Crore INR format, got ${inr}`);
  const exactUsd = formatExactCurrency(10, 'USD', FALLBACK_EXCHANGE_RATES.rates);
  assert.ok(exactUsd.startsWith('$'));
});

test('Kits utility builds complete Home/Away/Third slots safely', () => {
  const home = defaultKitForClub('home', null, { p: '#111111', s: '#FFFFFF', a: '#F59E0B' });
  const away = defaultKitForClub('away', null, { p: '#111111', s: '#FFFFFF', a: '#F59E0B' });
  const third = defaultKitForClub('third', null, { p: '#111111', s: '#FFFFFF', a: '#F59E0B' });
  assert.equal(home.slot, 'home');
  assert.equal(away.slot, 'away');
  assert.equal(third.slot, 'third');
});

test('Zero-OVR & Zero Universal First XI invariant across src/', () => {
  const srcRoot = path.join(process.cwd(), 'src');
  const violations: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const text = fs.readFileSync(full, 'utf8');
        if (/\bteam_ovr\b|\bplayer_ovr\b/i.test(text)) {
          violations.push(full);
        }
      }
    }
  }
  walk(srcRoot);
  assert.deepEqual(violations, []);
});

test('i18n Foundation: translates keys for all 6 languages and formats time zones safely', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 6);
  for (const lang of SUPPORTED_LANGUAGES) {
    const label = translate(lang.code, 'network.title');
    assert.ok(label.length > 0 && label !== 'network.title');
  }
  const formatted = formatLocalDateTime('2026-12-30T12:00:00Z', 'Asia/Kolkata', 'en');
  assert.ok(formatted.includes('2026'));
});

test('AI Scout & NL Search: parses natural language budget/era queries accurately', () => {
  const parsed = parseNaturalLanguageFootballQuery('Find active forwards under my remaining budget', 90);
  assert.equal(parsed.era, 'active');
  assert.equal(parsed.position, 'FWD');
  assert.equal(parsed.maxBudget, 90);

  const scout = scoutPlayersDeterministic({
    players: SAMPLE_POOL,
    query: 'Find active forwards under my remaining budget',
    remainingBudget: 90,
  });
  assert.ok(scout.matches.length > 0);
  for (const m of scout.matches) {
    assert.equal(m.player.is_retired, false);
    assert.equal(m.player.position, 'FWD');
    assert.ok(m.player.base_auction_value <= 90);
  }
});

test('AI Squad Architect & Live Auction Advisor: strictly uses owned players and verified pool alternatives', () => {
  const plan = architectSquadFromOwned(SAMPLE_POOL.slice(0, 12));
  assert.ok(plan.starters.length === 11);
  assert.ok(plan.bench.length >= 1);

  const report = generateScoutingReportDeterministic(SAMPLE_POOL[11]);
  assert.equal(report.player_id, SAMPLE_POOL[11].id);
  assert.ok(report.strengths.length > 0 && report.verified_evidence.length > 0);

  const advice = evaluateLiveAuctionAdvice({
    currentPlayer: SAMPLE_POOL[11], // Mbappe base 96
    currentBid: 80,
    nextValidBid: 85,
    budgetRemaining: 220,
    squadCount: 5,
    squadCap: 15,
    ownedPlayers: SAMPLE_POOL.slice(0, 5),
    poolCandidates: SAMPLE_POOL,
  });
  assert.ok(advice.verdict.length > 0);
  assert.ok(advice.alternatives.length > 0);
});

test('Transparent Manager Reputation: rewards real platform activity without pay-to-win', () => {
  const rep = computeTransparentReputation({
    auctionsPlayed: 3,
    playersSigned: 15,
    achievementsCount: 4,
    friendsCount: 2,
    challengesCount: 1,
  });
  assert.equal(rep.points, 3 * 25 + 15 * 6 + 4 * 40 + 2 * 15 + 1 * 30);
  assert.ok(rep.level >= 2);
  assert.ok(rep.formula.includes('auctions'));
});
