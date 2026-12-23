export interface Profile {
  id: string;
  display_name: string;
  avatar_key: string;
  bio: string;
  birthday: string | null;
  theme_pref?: 'system' | 'light' | 'dark';
}

export interface Couple {
  id: string;
  name: string;
  love_start_date: string;
  coins: number;
  hearts: number;
  level: number;
  xp: number;
  streak_count: number;
  last_streak_date: string | null;
  house_theme: string;
  fishing_rod_uses?: number;
  bath_sponge_uses?: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CoupleMember {
  id: string;
  couple_id: string;
  user_id: string;
  role: 'owner' | 'partner';
  status: 'pending_confirm' | 'active' | 'left';
  nickname: string;
  owner_confirmed: boolean;
  partner_confirmed: boolean;
  joined_at: string;
  profile?: Profile;
}

export type PetSpecies = 'dog' | 'cat' | 'bunny' | 'panda' | 'fox' | 'shiba';
export type PetActionType = 'feed' | 'bathe' | 'play' | 'pet' | 'sleep';

export interface Pet {
  id: string;
  couple_id: string;
  species: PetSpecies;
  name: string;
  color_variant: string;
  active_accessory: string | null;
  unlocked_accessories: string[];
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  xp: number;
  level: number;
  is_sleeping: boolean;
  last_stat_sync_at: string;
  last_interacted_by: string | null;
  last_interacted_at: string | null;
  world_scene?: 'yard' | 'house';
  world_x?: number | null;
  world_y?: number | null;
  facing?: 'left' | 'right' | 'up' | 'down';
  current_action?: string | null;
  alert_state?: {
    hunger_alerted?: boolean;
    hygiene_alerted?: boolean;
    energy_alerted?: boolean;
  };
}

export interface Farm {
  id: string;
  couple_id: string;
  name: string;
  level: number;
  unlocked_plots: number;
  barn_capacity: number;
  silo_level?: number;
  storage_barn_level?: number;
  total_harvests: number;
}

export interface FarmPlot {
  id: string;
  couple_id: string;
  farm_id: string;
  plot_index: number;
  is_unlocked: boolean;
  crop_id: string | null;
  planted_by: string | null;
  planted_at: string | null;
  watered_at: string | null;
  fertilized_at: string | null;
  ready_at: string | null;
  updated_at: string;
}

export type AnimalSpecies = 'chicken' | 'duck' | 'cow' | 'pig' | 'sheep' | 'goat';

export interface FarmAnimal {
  id: string;
  couple_id: string;
  farm_id: string;
  species: AnimalSpecies;
  name: string;
  product_item_id: string;
  production_seconds: number;
  fed_at: string | null;
  product_ready_at: string | null;
  happiness: number;
  total_collected: number;
}

export interface ItemCatalog {
  id: string;
  name_vi: string;
  category:
    | 'seed'
    | 'crop'
    | 'animal_product'
    | 'crafted'
    | 'pet_food'
    | 'pet_toy'
    | 'pet_care'
    | 'accessory'
    | 'furniture'
    | 'decoration'
    | 'fertilizer';
  buy_price: number;
  sell_price: number;
  unlock_level: number;
  description_vi: string;
  sort_order: number;
}

export interface CropCatalog {
  id: string;
  name_vi: string;
  seed_item_id: string;
  harvest_item_id: string;
  growth_seconds: number;
  water_boost_seconds: number;
  fertilize_boost_seconds: number;
  yield_min: number;
  yield_max: number;
  xp_reward: number;
  unlock_level: number;
  color_hex: string;
  sort_order: number;
}

export interface RecipeCatalog {
  id: string;
  name_vi: string;
  output_item_id: string;
  output_qty: number;
  ingredients: { item_id: string; qty: number }[];
  coin_cost: number;
  xp_reward: number;
  unlock_level: number;
  category: 'kitchen' | 'workshop' | 'pet';
  sort_order: number;
}

export interface CoupleQuestion {
  id: string;
  question_vi: string;
  category: string;
  sort_order: number;
}

export interface InventoryItem {
  id?: string;
  couple_id: string;
  item_id: string;
  quantity: number;
  updated_at?: string;
}

export interface OrderItem {
  id: string;
  couple_id: string;
  customer_name: string;
  requirements: { item_id: string; qty: number }[];
  reward_coins: number;
  reward_xp: number;
  reward_hearts: number;
  status: 'open' | 'completed' | 'expired';
  expires_at: string;
}

export interface Building {
  id: string;
  couple_id: string;
  building_type: 'house' | 'pet_room' | 'barn' | 'greenhouse' | 'kitchen';
  level: number;
  upgraded_at: string | null;
}

export interface Decoration {
  id: string;
  couple_id: string;
  item_id: string;
  room: 'living_room' | 'pet_room' | 'garden';
  slot_index: number;
  placed_by: string | null;
  pos_x?: number | null;
  pos_y?: number | null;
  rotation?: number | null;
  flipped?: boolean | null;
}

export interface DailyMission {
  id: string;
  couple_id: string;
  mission_key: string;
  scope: 'daily' | 'weekly' | 'shared' | 'event';
  period_key: string;
  title_vi: string;
  target: number;
  progress: number;
  reward_coins: number;
  reward_hearts: number;
  reward_xp: number;
  claimed: boolean;
}

export interface Achievement {
  id: string;
  couple_id: string;
  achievement_key: string;
  title_vi: string;
  description_vi: string;
  unlocked_at: string;
}

export type MoodKey = 'happy' | 'love' | 'sleepy' | 'miss_you' | 'hungry' | 'excited' | 'calm' | 'sad';

export interface MoodEntry {
  couple_id: string;
  user_id: string;
  mood_key: MoodKey;
  note: string;
  updated_at: string;
}

export interface LoveMessage {
  id: string;
  couple_id: string;
  sender_id: string;
  body: string;
  stamp: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface DiaryEntry {
  id: string;
  couple_id: string;
  author_id: string;
  title: string;
  content: string;
  mood_key: string;
  memory_date: string;
  photo_path: string | null;
  created_at: string;
}

export interface QuestionAnswer {
  id: string;
  couple_id: string;
  question_id: string;
  user_id: string;
  answer: string;
  created_at: string;
}

export type NotificationRoute =
  | 'mailbox'
  | 'pet'
  | 'farm_plot'
  | 'animal_pen'
  | 'factory'
  | 'orders'
  | 'coop'
  | 'world';

export interface NotificationMetadata {
  route?: NotificationRoute;
  tag?: string;
  pet_id?: string;
  pet_name?: string;
  care_action?: 'feed' | 'bathe' | 'sleep';
  plot_id?: string;
  plot_index?: number;
  crop_id?: string;
  crop_name?: string;
  animal_id?: string;
  pen_id?: string;
  species?: string;
  product_item_id?: string;
  factory_id?: 'feed_mill' | 'bakery' | 'dairy' | 'jam';
  job_id?: string;
  output_item_id?: string;
  message_id?: string;
  sender_id?: string;
  ready_at?: string;
  test?: boolean;
  [key: string]: unknown;
}

export interface NotificationNavigationRequest {
  ts: number;
  route: NotificationRoute;
  tab: AppTab;
  subTab?: 'mailbox' | 'diary' | 'questions' | 'minigame';
  petId?: string;
  careAction?: 'feed' | 'bathe' | 'sleep';
  plotId?: string;
  plotIndex?: number;
  penId?: string;
  animalId?: string;
  factoryId?: 'feed_mill' | 'bakery' | 'dairy' | 'jam';
  jobId?: string;
  messageId?: string;
  openOrders?: boolean;
}

export interface AppNotification {
  id: string;
  couple_id: string;
  recipient_id: string;
  kind: string;
  title_vi: string;
  body_vi: string;
  dedupe_key?: string;
  is_read: boolean;
  metadata?: NotificationMetadata;
  created_at: string;
}

export interface FarmFactoryRow {
  id: string;
  couple_id: string;
  factory_id: 'feed_mill' | 'bakery' | 'dairy' | 'jam';
  is_built: boolean;
  level: number;
  slot_count: number;
  total_produced: number;
  built_at: string | null;
}

export interface FactoryJobRow {
  id: string;
  couple_id: string;
  factory_id: 'feed_mill' | 'bakery' | 'dairy' | 'jam';
  recipe_id: string;
  output_item_id: string;
  output_qty: number;
  coin_bonus: number;
  xp_reward: number;
  status: 'queued' | 'collected';
  started_by: string | null;
  started_at: string;
  ready_at: string;
  collected_by: string | null;
  collected_at: string | null;
}

export interface FishCollectionRow {
  id: string;
  couple_id: string;
  fish_id: string;
  catch_count: number;
  best_cm: number;
  last_caught_by: string | null;
  last_caught_at: string;
}

export interface SharedMemoryRow {
  id: string;
  couple_id: string;
  memory_key: string;
  title_vi: string;
  description_vi: string;
  icon_emoji: string;
  actor_id: string | null;
  unlocked_at: string;
}

export interface GameEventRow {
  id: string;
  couple_id: string;
  actor_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface WorldBuildingRow {
  id: string;
  couple_id: string;
  building_key: string;
  category: 'factory' | 'pen' | 'decor';
  status: 'placed' | 'inventory';
  world_x: number;
  world_y: number;
  footprint_w: number;
  footprint_h: number;
  rotation: number;
  flipped: boolean;
  level: number;
  essential: boolean;
  placed_by: string | null;
  updated_at: string;
}

export interface BootstrapPayload {
  server_time: string;
  couple: Couple;
  members: CoupleMember[];
  pets: Pet[];
  farm: Farm;
  farm_plots: FarmPlot[];
  farm_animals: FarmAnimal[];
  farm_factories?: FarmFactoryRow[];
  factory_jobs?: FactoryJobRow[];
  fish_collection?: FishCollectionRow[];
  shared_memories?: SharedMemoryRow[];
  recent_events?: GameEventRow[];
  world_buildings?: WorldBuildingRow[];
  inventories: InventoryItem[];
  orders: OrderItem[];
  buildings: Building[];
  decorations: Decoration[];
  missions: DailyMission[];
  achievements: Achievement[];
  moods: MoodEntry[];
  messages: LoveMessage[];
  diaries: DiaryEntry[];
  question_answers: QuestionAnswer[];
  notifications: AppNotification[];
  catalog: {
    items: ItemCatalog[];
    crops: CropCatalog[];
    recipes: RecipeCatalog[];
    questions: CoupleQuestion[];
  };
}

export type AppTab = 'world' | 'home' | 'pet' | 'farm' | 'couple' | 'house';

export interface OfflineMutation {
  id: string; // idempotency key
  rpcName: string;
  args: Record<string, unknown>;
  labelVi: string;
  createdAt: number;
  retries: number;
  lastError?: string;
  ownerUserId?: string;
  coupleId?: string;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}
