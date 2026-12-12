export type SpeciesId =
  | "pebblin"
  | "mochibun"
  | "sproutling"
  | "zappuff"
  | "mothling"
  | "scrawl"
  | "static"
  | "vesper";

export type RoomId = "plaza" | "cove" | "den" | "arcade";

export type ItemCategory = "food" | "hat" | "eyewear" | "neck" | "brush" | "furniture";

export type PaintBrushId =
  | "classic"
  | "sketch"
  | "grey"
  | "shadow"
  | "zine"
  | "twilight";

export type MinigameId = "berry-catch" | "bubble-pop" | "snowball-splat";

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
  price: number;
  icon: string; // semantic icon key or short glyph
  description: string;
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
  neck: string | null;
  paintBrush: PaintBrushId;
  lines: string[];
}

export interface Hotspot {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  icon: string;
  action:
    | { type: "room"; target: RoomId }
    | { type: "shop" }
    | { type: "minigame"; game: MinigameId }
    | { type: "jelly" }
    | { type: "dig" }
    | { type: "nap" }
    | { type: "decorate" }
    | { type: "sketch" };
}

export interface RoomDef {
  id: RoomId;
  name: string;
  subtitle: string;
  bgImage: string;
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
  unlockedStamps: string[];
  lastJellyDate: string | null;
  lastTickAt: number;
  muted: boolean;
  bgmEnabled: boolean;
  rainEnabled: boolean;
  currentTrack: number; // 0 | 1 | 2
  stats: GameStats;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  icon: string;
  kind: "info" | "stamp" | "reward" | "warn";
}
