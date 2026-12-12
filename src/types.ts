export type SpeciesId = "pebblin" | "mochibun" | "sproutling" | "zappuff";

export type RoomId = "plaza" | "cove" | "den" | "arcade";

export type ItemCategory = "food" | "hat" | "furniture";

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
}

export interface ShopItem {
  id: string;
  name: string;
  category: ItemCategory;
  price: number;
  icon: string;
  description: string;
  /** Food stat effects */
  hunger?: number;
  happiness?: number;
  energy?: number;
  /** Optional color for canvas rendering of hats/furniture */
  color?: string;
  secondaryColor?: string;
}

export interface PlacedFurniture {
  uid: string;
  itemId: string;
  x: number; // 0..800 canvas coords
  y: number; // 0..520 canvas coords
}

export interface Critter {
  id: string;
  name: string;
  species: SpeciesId;
  adoptedAt: number;
  hunger: number;     // 0..100 (100 = full)
  happiness: number;  // 0..100
  energy: number;     // 0..100
  xp: number;
  level: number;
  equippedHat: string | null;
  badgeColor: string;
}

export interface StampInfo {
  id: string;
  name: string;
  icon: string;
  description: string;
  rewardGp: number;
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
    | { type: "decorate" };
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
}

export interface GameStats {
  totalSteps: number;
  foodsFed: number;
  chatsSent: number;
  emotesUsed: number;
  itemsBought: number;
  jellyClaims: number;
  digsCount: number;
  highScores: Record<MinigameId, number>;
}

export interface GameState {
  version: number;
  gp: number;
  critters: Critter[];
  activeCritterId: string | null;
  currentRoom: RoomId;
  inventory: Record<string, number>; // itemId -> count
  ownedHats: string[];
  denFurniture: PlacedFurniture[];
  unlockedStamps: string[];
  lastJellyDate: string | null; // YYYY-MM-DD
  lastTickAt: number;
  muted: boolean;
  bgmEnabled: boolean;
  stats: GameStats;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  icon: string;
  kind: "info" | "stamp" | "reward" | "warn";
}
