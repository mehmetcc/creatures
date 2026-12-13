export type SpeciesId =
  | "pebblin"
  | "mochibun"
  | "sproutling"
  | "zappuff"
  | "mothling"
  | "scrawl"
  | "static"
  | "vesper";

export type RoomId =
  | "den"
  | "plaza"
  | "shop"
  | "thrift"
  | "cove"
  | "arcade"
  | "overlook"
  | "laundromat"
  | "greenhouse"
  | "drivein";

export type ShopId =
  | "vinyl"
  | "thrift"
  | "tric"
  | "pier"
  | "laundromat"
  | "greenhouse"
  | "drivein"
  | "overlook";

export type ItemCategory =
  | "food"
  | "hat"
  | "eyewear"
  | "top"
  | "neck"
  | "brush"
  | "furniture"
  | "poster";

export type PaintBrushId =
  | "classic"
  | "sketch"
  | "grey"
  | "shadow"
  | "zine"
  | "twilight";

export type MinigameId =
  | "berry-catch"
  | "bubble-pop"
  | "snowball-splat"
  | "pier-cast"
  | "spin-cycle"
  | "constellation-trace"
  | "reel-focus";

export type WeatherKind =
  | "rain"
  | "sunny"
  | "clear"
  | "overcast"
  | "snow"
  | "storm";

export interface WeatherState {
  kind: WeatherKind;
  source: "random" | "manual" | "geo";
  tempC?: number;
  label?: string;
}

export interface SpeciesInfo {
  id: SpeciesId;
  name: string;
  title: string;
  description: string;
  sprite: string;
  accentColor: string;
  favoriteFood: string;
  personality: string;
  signatureQuote: string;
}

export interface ShopItem {
  id: string;
  name: string;
  category: ItemCategory;
  shop: ShopId;
  price: number;
  icon: string;
  description: string;
  /** Optional SVG sprite path for furniture props */
  sprite?: string;
  /** Food stat effects */
  hunger?: number;
  happiness?: number;
  energy?: number;
  /** Paint brush target */
  brushId?: PaintBrushId;
  /** Optional colors for canvas rendering */
  color?: string;
  secondaryColor?: string;
}

export interface PlacedFurniture {
  uid: string;
  itemId: string;
  x: number; // 0..800 canvas coords
  y: number; // 0..520 canvas coords
}

export interface ZineSketch {
  id: string;
  title: string;
  dataUrl: string;
  createdAt: number;
}

export type FieldNoteKind =
  | "milestone"
  | "local"
  | "critter"
  | "zine"
  | "town";

export interface FieldNote {
  id: string;
  at: number;
  kind: FieldNoteKind;
  /** Key into the inline SVG icon library (`ui/icons.ts`). Never an emoji. */
  icon: string;
  text: string;
  place?: RoomId;
  critterId?: string;
}

export interface WorldPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  createdAt: number;
  room: RoomId;
}

export interface PlayerProfile {
  handle: string;
  mood: string;
  bio: string;
  favoriteBand: string;
}

export interface Critter {
  id: string;
  name: string;
  species: SpeciesId;
  adoptedAt: number;
  hunger: number; // 0..100
  happiness: number; // 0..100
  energy: number; // 0..100
  xp: number;
  level: number;
  paintBrush: PaintBrushId;
  equippedHat: string | null;
  equippedEyewear: string | null;
  equippedTop: string | null;
  equippedNeck: string | null;
  badgeColor: string;
}

export interface StampInfo {
  id: string;
  name: string;
  icon: string;
  description: string;
  rewardGp: number;
}

export interface LocalAvailability {
  /** Local-hour window, start inclusive, end exclusive. Wraps when start > end. */
  hours?: [number, number];
  /** Only appear while one of these weather kinds is active. */
  weather?: WeatherKind[];
  /** 0 = Sunday .. 6 = Saturday. Omit for every day. */
  weekdays?: number[];
  /** 0..1, resolved once per calendar day so locals never flicker mid-session. */
  chance?: number;
}

export interface LocalCharacterDef {
  id: string;
  name: string;
  role: string;
  room: RoomId;
  species: SpeciesId;
  x: number;
  y: number;
  hat: string | null;
  eyewear: string | null;
  top?: string | null;
  neck: string | null;
  paintBrush: PaintBrushId;
  /** If set, talking to this NPC also offers to open their shop */
  shopId?: ShopId;
  /** Presence rules; omitted means always available. */
  when?: LocalAvailability;
  /** Shared across multiple placements of the same person (dialogue and notes). */
  identity?: string;
  /** Optional sound when the player talks to them. */
  talkSfx?: "guitar";
  lines: string[];
}

export interface Hotspot {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  icon: string;
  /** Hide this hotspot unless the current time/weather matches. */
  when?: LocalAvailability;
  action:
    | { type: "room"; target: RoomId }
    | { type: "shop"; shopId: ShopId }
    | { type: "minigame"; game: MinigameId }
    | { type: "jelly" }
    | { type: "dig" }
    | { type: "nap" }
    | { type: "decorate" }
    | { type: "sketch" }
    | { type: "wish" }
    | { type: "tea" }
    | { type: "movie" }
    | { type: "tip"; musicianName: string; amount: number };
}

export interface RoomDef {
  id: RoomId;
  name: string;
  subtitle: string;
  bgImage: string;
  worldWidth: number;
  fallbackGradient: [string, string];
  spawn: { x: number; y: number };
  walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  hotspots: Hotspot[];
  ambientQuote: string;
  hasRain?: boolean;
}

export interface GameStats {
  totalSteps: number;
  foodsFed: number;
  chatsSent: number;
  emotesUsed: number;
  itemsBought: number;
  jellyClaims: number;
  digsCount: number;
  sketchesSaved: number;
  localsSpokenTo: number;
  tipsGiven: number;
  highScores: Record<MinigameId, number>;
}

export interface GameState {
  version: number;
  gp: number;
  profile: PlayerProfile;
  critters: Critter[];
  activeCritterId: string | null;
  currentRoom: RoomId;
  inventory: Record<string, number>;
  ownedWearables: string[];
  ownedBrushes: PaintBrushId[];
  denFurniture: PlacedFurniture[];
  sketches: ZineSketch[];
  activeSketchId: string | null;
  worldPhotos: WorldPhoto[];
  fieldNotes: FieldNote[];
  unlockedStamps: string[];
  lastJellyDate: string | null;
  lastTickAt: number;
  muted: boolean;
  bgmEnabled: boolean;
  rainEnabled: boolean;
  currentTrack: number; // 0 | 1 | 2
  weather: WeatherState;
  stats: GameStats;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  icon: string;
  kind: "info" | "stamp" | "reward" | "warn";
}
