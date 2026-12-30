export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';

export type CardCategory =
  | 'Gold Elite'
  | 'Legendary'
  | 'Icon'
  | 'Blue All-Star'
  | 'Common'
  | 'Special Edition';

export type AIPersonality =
  | 'Conservative Buyer'
  | 'Aggressive Buyer'
  | 'Tactical Planner'
  | 'Budget Controller'
  | 'Star Collector'
  | 'Balanced Manager'
  | 'Budget Strategist'
  | 'Defensive Specialist'
  | 'Attacking Specialist'
  | 'Youth Development Manager'
  | 'Legendary Squad Builder';

export type PoolMode = 'legends_only' | 'present_stars' | 'mixed_universe' | 'classic_random' | 'custom';
export type PoolRoundMode = 'mixed' | 'positional_rounds';

export interface CustomPoolFilters {
  positions?: Position[];
  talent_tier?: 'all' | 'young' | 'experienced';
  era_filter?: 'all' | 'classic-icon' | 'modern-legend' | 'active';
  nationalities?: string[];
  league_ids?: string[];
  club_ids?: string[];
  include_legends?: boolean;
  include_active?: boolean;
}

export type AuctionMode = 'ai' | 'friends' | 'matchmaking';
export type AIDifficulty = 'casual' | 'standard' | 'expert';
export type ThemeMode = 'dark' | 'light';
export type ArtStyle = 'anime' | 'realistic';

export interface League {
  id: string;
  name: string;
  country: string;
  confederation: string;
  tier: number;
  logo_code: string | null;
}

export interface Club {
  id: string;
  name: string;
  short_name: string;
  league_id: string;
  country: string;
  founded_year: number | null;
  stadium: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  badge_code: string | null;
  tactical_identity: string | null;
  logo_url?: string | null;
  logo_license?: string;
  logo_attribution?: string;
  is_official_crest?: boolean;
}

export interface PlayerAttributes {
  tactical_role?: string;
  playstyle_tags?: string[];
  honors_context?: string;
  wiki_description?: string;
  bio_summary?: string;
  season_context?: string;
  appearances?: number;
  goals?: number;
  assists?: number;
  clean_sheets?: number;
}

export interface Player {
  id: string;
  slug: string;
  full_name: string;
  common_name: string;
  nationality: string;
  nationality_code: string;
  birth_year: number | null;
  age: number | null;
  is_retired: boolean;
  era: string;
  position: Position;
  secondary_positions: string[];
  preferred_foot: string | null;
  club_id: string | null;
  club_name: string;
  league_id: string | null;
  league_name: string;
  card_category: CardCategory;
  portrait_url: string | null;
  image_license: string;
  image_attribution: string;
  data_source: string;
  source_url: string | null;
  base_auction_value: number;
  career_info?: string;
  stats_verified?: Record<string, string | number>;
  attributes: PlayerAttributes;
}

export interface RoomConfig {
  starting_budget: number;
  squad_size: number;
  starting_bid: number;
  bid_increment: number;
  countdown_seconds: number;
  min_gk: number;
  min_def: number;
  min_mid: number;
  min_fwd: number;
  allowed_leagues: string[];
  allowed_categories: CardCategory[];
  player_pool_size: number;
  legendary_enabled?: boolean;
  active_enabled?: boolean;
  pool_mode?: PoolMode;
  pool_mix?: { legends_pct: number; active_pct: number };
  round_mode?: PoolRoundMode;
  custom_pool?: CustomPoolFilters;
  budget_mode?: 'preset' | 'custom' | 'ai_recommended' | 'random';
  random_budget_min?: number;
  random_budget_max?: number;
  participating_clubs?: string[];
  ai_personalities?: AIPersonality[];
}

export interface SettledLotSnapshot {
  player_id: string;
  player_name: string;
  position: Position;
  outcome: 'sold' | 'unsold';
  winner_slot_id: string | null;
  winner_club_id: string | null;
  winner_club_name: string | null;
  winner_manager_name: string | null;
  price: number;
  lot_number: number;
  settled_at: string;
}

export interface AuctionRoom {
  id: string;
  room_code: string;
  name: string;
  host_user_id: string | null;
  visibility: 'public' | 'private';
  status: 'lobby' | 'live' | 'paused' | 'completed';
  mode: AuctionMode;
  ai_difficulty: AIDifficulty;
  lot_starting_bid: number;
  config: RoomConfig;
  player_queue: string[];
  unsold_queue?: string[];
  featured_player_ids?: string[];
  muted_participant_ids?: string[];
  paused_remaining_seconds?: number | null;
  event_id?: string | null;
  last_settled_lot?: SettledLotSnapshot | null;
  fairness_flags?: { user_id?: string; reason: string; at: string }[];
  current_queue_index: number;
  current_player_id: string | null;
  current_bid: number;
  highest_bidder_slot_id: string | null;
  round_started_at: string | null;
  round_ends_at: string | null;
  version: number;
  created_at: string;
}

export interface RoomParticipant {
  id: string;
  room_id: string;
  slot_number: number;
  is_ai: boolean;
  user_id: string | null;
  manager_name: string;
  ai_personality: AIPersonality | null;
  club_id: string | null;
  club_name: string;
  club_colors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  budget_starting: number;
  budget_remaining: number;
  auto_bid_max: number | null;
  is_ready: boolean;
  last_seen_at: string;
}

export interface BidRecord {
  id: string;
  room_id: string;
  player_id: string;
  participant_id: string;
  amount: number;
  is_auto_bid: boolean;
  created_at: string;
}

export interface PurchaseRecord {
  id: string;
  room_id: string;
  player_id: string;
  participant_id: string;
  price: number;
  lot_number: number;
  purchased_at: string;
  player?: Player;
}

export interface RoomMessage {
  id: string;
  room_id: string;
  participant_id: string | null;
  sender_name: string;
  message_type: 'chat' | 'bid' | 'sold' | 'unsold' | 'system';
  content: string;
  reactions?: Record<string, string[]>;
  created_at: string;
}

export interface WatchlistItem {
  id: string;
  user_id: string;
  player_id: string;
  priority: 'high' | 'medium' | 'low';
  max_personal_bid: number | null;
  preferred_position: string | null;
  notes: string;
  created_at: string;
  player?: Player;
}

export interface SquadLineup {
  starters: Record<string, string | null>;
  bench: string[];
  reserves?: string[];
}

export interface TacticalPreset {
  id: string;
  name: string;
  formation: string;
  tactical_style: string;
  lineup: SquadLineup;
  updated_at: string;
}

export interface SquadChemistrySummary {
  nationality_links: { label: string; count: number; players: string[] }[];
  league_links: { label: string; count: number; players: string[] }[];
  club_links: { label: string; count: number; players: string[] }[];
  positional_fit_summary: string;
  formula_explanation: string;
}

export interface SquadAnalysisReport {
  generated_at: string;
  engine: 'gemini' | 'tactical-engine';
  model_used?: string;
  assessments: {
    attack: { grade: 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak'; reason: string };
    midfield: { grade: 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak'; reason: string };
    defence: { grade: 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak'; reason: string };
    goalkeeper: { grade: 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak'; reason: string };
    bench_depth: { grade: 'Excellent' | 'Strong' | 'Balanced' | 'Average' | 'Weak'; reason: string };
  };
  position_coverage: {
    GK: { count: number; status: string };
    DEF: { count: number; status: string };
    MID: { count: number; status: string };
    FWD: { count: number; status: string };
  };
  chemistry?: SquadChemistrySummary;
  formation_suitability: string;
  tactical_balance: string;
  squad_flexibility: string;
  budget_efficiency: string;
  player_combinations: string[];
  weak_positions: string[];
  missing_positions: string[];
  recommended_formations: string[];
  tactical_improvements: string[];
  recommended_targets: { id: string; name: string; position: Position; reason: string; base_value: number }[];
  executive_summary: string;
}

export interface SquadRecord {
  id: string;
  room_id: string | null;
  participant_id: string | null;
  user_id: string | null;
  name: string;
  formation: string;
  tactical_style: string;
  lineup: SquadLineup;
  tactical_presets?: TacticalPreset[];
  ai_analysis: SquadAnalysisReport | null;
  updated_at: string;
}

export type KitPattern =
  | 'solid'
  | 'vertical_stripes'
  | 'hoops'
  | 'sash'
  | 'halves'
  | 'pinstripes'
  | 'chevron'
  | 'gradient'
  | 'checkered'
  | 'stripes';

export type CollarStyle = 'crew' | 'v_neck' | 'polo' | 'mandarin';
export type SleeveStyle = 'solid' | 'raglan' | 'cuffed' | 'striped';

export interface KitSlotConfig {
  slot: 'home' | 'away' | 'third';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  collarColor: string;
  cuffColor: string;
  pattern: KitPattern;
  collarStyle: CollarStyle;
  sleeveStyle: SleeveStyle;
  shortsColor: string;
  socksColor: string;
  squadNumber: number;
  numberColor: string;
  backName?: string;
  sponsorText?: string;
  showCrest: boolean;
}

export type SupportedLanguage = 'en' | 'bn' | 'hi' | 'es' | 'fr' | 'pt';
export type GlobalRegion = 'Global' | 'Europe' | 'South America' | 'Asia' | 'North America' | 'Africa' | 'Oceania';

export interface ClubIdentityPreset {
  id: string;
  name: string;
  custom_name: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  banner_style?: string;
  typography_style?: string;
  stadium_name?: string;
  stadium_theme?: string;
  motto?: string;
  updated_at: string;
}

export interface KitPreset {
  id: string;
  name: string;
  slot: 'home' | 'away' | 'third';
  config: KitSlotConfig;
  updated_at: string;
}

export interface ClubIdentity {
  id: string;
  user_id: string;
  base_club_id: string | null;
  custom_name: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  home_kit_pattern: 'stripes' | 'sash' | 'solid' | 'halves' | 'gradient';
  away_kit_pattern: 'stripes' | 'sash' | 'solid' | 'halves' | 'gradient';
  third_kit_pattern: 'stripes' | 'sash' | 'solid' | 'halves' | 'gradient';
  home_kit_config?: Partial<KitSlotConfig>;
  away_kit_config?: Partial<KitSlotConfig>;
  third_kit_config?: Partial<KitSlotConfig>;
  kit_presets?: KitPreset[];
  identity_presets?: ClubIdentityPreset[];
  is_public?: boolean;
  banner_style?: string;
  typography_style?: string;
  stadium_name: string;
  stadium_theme: string;
  stadium_capacity?: number;
  pitch_pattern?: string;
  floodlight_color?: string;
  atmosphere_level?: string;
  motto: string;
}

export interface RankingEntry {
  id: string;
  room_id: string;
  participant_id: string;
  overall_rank: number;
  category_awards: string[];
  metrics: {
    balance_score: number;
    positional_coverage_score: number;
    tactical_suitability_score: number;
    bench_depth_score: number;
    budget_efficiency_score: number;
    total_spent: number;
    squad_count: number;
    composite_index: number;
  };
  explanation: string;
}

export interface AuctionEventRecord {
  id: string;
  title: string;
  description: string;
  theme_pool_mode: PoolMode;
  host_user_id: string | null;
  room_codes: string[];
  status: 'open' | 'active' | 'completed';
  max_rounds: number;
  starts_at: string | null;
  ends_at?: string | null;
  region?: string;
  language?: string;
  theme_tag?: string;
  rules?: Record<string, unknown>;
  featured?: boolean;
  created_at: string;
}

export interface CommunityFeedItem {
  id: string;
  user_id: string | null;
  event_type: 'purchase' | 'squad' | 'kit' | 'milestone' | 'event';
  club_name: string;
  title: string;
  detail: string;
  metadata?: Record<string, unknown>;
  reactions?: Record<string, number>;
  created_at: string;
}

export interface FriendshipRecord {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  updated_at: string;
}

export interface ClubChallengeRecord {
  id: string;
  creator_id: string;
  opponent_id: string | null;
  title: string;
  description: string;
  challenge_type: 'budget_efficiency' | 'chem_synergy' | 'legends_build' | 'u23_showcase' | 'balanced_xi';
  rules: Record<string, unknown>;
  creator_room_code: string | null;
  opponent_room_code: string | null;
  status: 'open' | 'accepted' | 'completed';
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
}
