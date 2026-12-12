import type {
  RoomDef,
  RoomId,
  ShopItem,
  SpeciesId,
  SpeciesInfo,
  StampInfo,
} from "./types";

export const SPECIES: Record<SpeciesId, SpeciesInfo> = {
  pebblin: {
    id: "pebblin",
    name: "Pebblin",
    title: "The Plump Tide-Waddler",
    description:
      "A round, glossy harbor flipper-pal who collects shiny sea glass and belly-slides down every wet cobblestone in sight.",
    sprite: "/creatures/assets/pebblin.png",
    accentColor: "#1fa8c9",
    favoriteFood: "golden-fishcake",
    personality: "Cheerful, waddly, and always snack-ready",
  },
  mochibun: {
    id: "mochibun",
    name: "Mochibun",
    title: "The Starry Cloud-Hopper",
    description:
      "Soft as a bakery bun and twice as bouncy. Mochibuns nap on sunlit pillows and leave faint sparkles on den carpets.",
    sprite: "/creatures/assets/mochibun.png",
    accentColor: "#f472b6",
    favoriteFood: "starberry-tart",
    personality: "Dreamy, giggly, and hopelessly sweet-toothed",
  },
  sproutling: {
    id: "sproutling",
    name: "Sproutling",
    title: "The Sunny Leaf-Leaper",
    description:
      "A curious garden critter whose head-leaf perks up whenever someone says 'picnic' or shakes a bag of berry treats.",
    sprite: "/creatures/assets/sproutling.png",
    accentColor: "#4ade80",
    favoriteFood: "rainbow-omelette",
    personality: "Curious, outdoorsy, and full of springy pep",
  },
  zappuff: {
    id: "zappuff",
    name: "Zappuff",
    title: "The Fizzy Spark-Kitten",
    description:
      "Crackling with friendly static and arcade hype! Rumor says a Zappuff once powered the Fizzpop jukebox for three whole days.",
    sprite: "/creatures/assets/zappuff.png",
    accentColor: "#facc15",
    favoriteFood: "cosmic-donut",
    personality: "Zesty, playful, and undefeated at button-mashing",
  },
};

export const SPECIES_LIST: SpeciesInfo[] = [
  SPECIES.pebblin,
  SPECIES.mochibun,
  SPECIES.sproutling,
  SPECIES.zappuff,
];

export const SHOP_ITEMS: ShopItem[] = [
  // --- FOODS (6) ---
  {
    id: "starberry-tart",
    name: "Starberry Tart",
    category: "food",
    price: 20,
    icon: "🥧",
    description:
      "Flaky crust topped with sparkling cove starberries. Guaranteed 100% crumb-worthy.",
    hunger: 28,
    happiness: 16,
    energy: 6,
  },
  {
    id: "kelp-soda",
    name: "Fizzy Kelp Soda",
    category: "food",
    price: 15,
    icon: "🫧",
    description:
      "Tickles your nose with salty-sweet bubbles! A classic Tidepool Cove refreshment.",
    hunger: 12,
    happiness: 12,
    energy: 24,
  },
  {
    id: "rainbow-omelette",
    name: "Rainbow Omelette",
    category: "food",
    price: 35,
    icon: "🍳",
    description:
      "Fluffy seven-color omelette rumored to be cooked on a giant sun-warmed beach stone.",
    hunger: 46,
    happiness: 18,
    energy: 14,
  },
  {
    id: "cosmic-donut",
    name: "Cosmic Glaze Donut",
    category: "food",
    price: 30,
    icon: "🍩",
    description:
      "Swirled with nebula frosting and pop-rocks that crackle like an arcade high score.",
    hunger: 24,
    happiness: 32,
    energy: 18,
  },
  {
    id: "jelly-cube",
    name: "Wobbly Rainbow Jelly",
    category: "food",
    price: 18,
    icon: "🍮",
    description:
      "Freshly jiggled off the legendary Giant Jelly. Makes a tiny 'boing' when poked.",
    hunger: 26,
    happiness: 20,
    energy: 8,
  },
  {
    id: "golden-fishcake",
    name: "Golden Fishcake",
    category: "food",
    price: 45,
    icon: "🍥",
    description:
      "Barnaby's prized gourmet swirl cake. Critics call it 'the ultimate waddle fuel.'",
    hunger: 55,
    happiness: 28,
    energy: 22,
  },

  // --- HATS (6) ---
  {
    id: "propeller-cap",
    name: "Whirly Propeller Cap",
    category: "hat",
    price: 65,
    icon: "🧢",
    description:
      "Spins wildly in a sea breeze! Does not actually achieve liftoff (we checked).",
    color: "#ef4444",
    secondaryColor: "#facc15",
  },
  {
    id: "royal-crown",
    name: "Cove Monarch Crown",
    category: "hat",
    price: 160,
    icon: "👑",
    description:
      "Gleaming gold filigree set with genuine faux-rubies. Fit for the ruler of the Plaza.",
    color: "#f59e0b",
    secondaryColor: "#e11d48",
  },
  {
    id: "wizard-hat",
    name: "Starlight Wizard Hat",
    category: "hat",
    price: 110,
    icon: "🧙",
    description:
      "Pointy velvet hat stitched with glowing moons. Adds +100% mysterious waddling.",
    color: "#6366f1",
    secondaryColor: "#fde047",
  },
  {
    id: "cool-shades",
    name: "Radical Cool Shades",
    category: "hat",
    price: 85,
    icon: "🕶️",
    description:
      "Certified 2004 cool-kid eyewear. Instantly turns any stroll into a music video.",
    color: "#1e293b",
    secondaryColor: "#38bdf8",
  },
  {
    id: "party-bow",
    name: "Polka Party Bow",
    category: "hat",
    price: 55,
    icon: "🎀",
    description:
      "Oversized ribbon bow that bounces enthusiastically whenever your critter hops.",
    color: "#ec4899",
    secondaryColor: "#fbcfe8",
  },
  {
    id: "pirate-hat",
    name: "Cap'n Barnacle Tricorn",
    category: "hat",
    price: 130,
    icon: "🏴‍☠️",
    description:
      "Ahoy, matey! Comes with a jaunty feather and an urge to dig for buried shells.",
    color: "#334155",
    secondaryColor: "#fbbf24",
  },

  // --- DEN FURNITURE (8) ---
  {
    id: "cozy-rug",
    name: "Cozy Starburst Rug",
    category: "furniture",
    price: 50,
    icon: "🧶",
    description:
      "A plush woven oval rug that ties any critter den together with cozy cottage vibes.",
    color: "#f97316",
    secondaryColor: "#fed7aa",
  },
  {
    id: "lava-lamp",
    name: "Groovy Lava Lamp",
    category: "furniture",
    price: 75,
    icon: "🫧",
    description:
      "Hypnotic glowing blobs straight from the year 2003. Peak den ambiance.",
    color: "#a855f7",
    secondaryColor: "#22d3ee",
  },
  {
    id: "potted-palm",
    name: "Tidepool Potted Palm",
    category: "furniture",
    price: 60,
    icon: "🪴",
    description:
      "A breezy little palm in a terracotta pot. Never wilts, even if you forget to water it.",
    color: "#22c55e",
    secondaryColor: "#c2410c",
  },
  {
    id: "beanbag",
    name: "Squishy Cloud Beanbag",
    category: "furniture",
    price: 70,
    icon: "🛋️",
    description:
      "Warning: once a critter flops onto this beanbag, they may not get up for hours.",
    color: "#3b82f6",
    secondaryColor: "#bfdbfe",
  },
  {
    id: "disco-ball",
    name: "Sparkle Disco Stand",
    category: "furniture",
    price: 120,
    icon: "🪩",
    description:
      "Turns your den into an instant dance floor! Party hats strongly encouraged.",
    color: "#94a3b8",
    secondaryColor: "#f472b6",
  },
  {
    id: "mini-arcade",
    name: "Mini Fizzpop Cabinet",
    category: "furniture",
    price: 185,
    icon: "🕹️",
    description:
      "A home-sized CRT arcade machine that plays endless cheerful 8-bit attract music.",
    color: "#7c3aed",
    secondaryColor: "#38bdf8",
  },
  {
    id: "plush-bed",
    name: "Snuggle Plush Bed",
    category: "furniture",
    price: 90,
    icon: "🛏️",
    description:
      "Overstuffed with cloud-fluff pillows for maximum restorative critter snoozes.",
    color: "#f43f5e",
    secondaryColor: "#fef08a",
  },
  {
    id: "fishbowl",
    name: "Bubbling Fishbowl",
    category: "furniture",
    price: 95,
    icon: "🐠",
    description:
      "Home to Sir Blub, a tiny goldfish who watches your critter waddle all day.",
    color: "#0ea5e9",
    secondaryColor: "#fb923c",
  },
];

export const ITEMS_BY_ID: Record<string, ShopItem> = Object.fromEntries(
  SHOP_ITEMS.map((item) => [item.id, item])
);

export const ROOMS: Record<RoomId, RoomDef> = {
  plaza: {
    id: "plaza",
    name: "Critter Plaza",
    subtitle: "The bustling heart of Critter Cove",
    bgImage: "/creatures/assets/room-plaza.png",
    fallbackGradient: ["#7dd3fc", "#fde68a"],
    spawn: { x: 400, y: 385 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "plaza-shop",
        label: "Barnaby's Shop",
        x: 205,
        y: 205,
        radius: 44,
        icon: "🏪",
        action: { type: "shop" },
      },
      {
        id: "plaza-to-cove",
        label: "Tidepool Cove",
        x: 715,
        y: 405,
        radius: 42,
        icon: "🌊",
        action: { type: "room", target: "cove" },
      },
      {
        id: "plaza-to-den",
        label: "Critter Den",
        x: 75,
        y: 365,
        radius: 42,
        icon: "🏡",
        action: { type: "room", target: "den" },
      },
      {
        id: "plaza-to-arcade",
        label: "Fizzpop Arcade",
        x: 625,
        y: 195,
        radius: 44,
        icon: "🕹️",
        action: { type: "room", target: "arcade" },
      },
    ],
    ambientQuote:
      "Click anywhere on the cobblestones to waddle around and chat with neighbors!",
  },
  cove: {
    id: "cove",
    name: "Tidepool Cove",
    subtitle: "Sparkling shores, free daily jelly & buried shells",
    bgImage: "/creatures/assets/room-cove.png",
    fallbackGradient: ["#38bdf8", "#fef08a"],
    spawn: { x: 350, y: 390 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "cove-jelly",
        label: "Giant Rainbow Jelly",
        x: 68,
        y: 300,
        radius: 46,
        icon: "🍮",
        action: { type: "jelly" },
      },
      {
        id: "cove-dig",
        label: "Shell Digging Spot",
        x: 455,
        y: 425,
        radius: 40,
        icon: "🐚",
        action: { type: "dig" },
      },
      {
        id: "cove-snowball",
        label: "Snowball Splat Booth",
        x: 722,
        y: 275,
        radius: 44,
        icon: "❄️",
        action: { type: "minigame", game: "snowball-splat" },
      },
      {
        id: "cove-to-plaza",
        label: "Back to Plaza",
        x: 115,
        y: 460,
        radius: 40,
        icon: "🪧",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Grab a free daily slice from the Giant Jelly or dig in the sand for GP!",
  },
  den: {
    id: "den",
    name: "Critter Den",
    subtitle: "Your cozy customizable home & nap sanctuary",
    bgImage: "/creatures/assets/room-den.png",
    fallbackGradient: ["#fed7aa", "#fca5a5"],
    spawn: { x: 360, y: 390 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "den-nap",
        label: "Nap Rug / Bed Zone",
        x: 645,
        y: 295,
        radius: 44,
        icon: "💤",
        action: { type: "nap" },
      },
      {
        id: "den-decorate",
        label: "Decorate Mode",
        x: 400,
        y: 225,
        radius: 42,
        icon: "🪑",
        action: { type: "decorate" },
      },
      {
        id: "den-to-plaza",
        label: "Exit to Plaza",
        x: 55,
        y: 365,
        radius: 42,
        icon: "🚪",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Arrange your favorite furniture or curl up for a full-energy power nap!",
  },
  arcade: {
    id: "arcade",
    name: "Fizzpop Arcade",
    subtitle: "Neon lights, high scores & big GP payouts",
    bgImage: "/creatures/assets/room-arcade.png",
    fallbackGradient: ["#4c1d95", "#0f172a"],
    spawn: { x: 400, y: 405 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "arcade-berry",
        label: "Berry Catch",
        x: 198,
        y: 218,
        radius: 36,
        icon: "🍓",
        action: { type: "minigame", game: "berry-catch" },
      },
      {
        id: "arcade-bubble",
        label: "Bubble Pop",
        x: 274,
        y: 218,
        radius: 36,
        icon: "🫧",
        action: { type: "minigame", game: "bubble-pop" },
      },
      {
        id: "arcade-snowball",
        label: "Snowball Splat",
        x: 352,
        y: 218,
        radius: 36,
        icon: "🎯",
        action: { type: "minigame", game: "snowball-splat" },
      },
      {
        id: "arcade-bakery",
        label: "Bakery Treats",
        x: 615,
        y: 245,
        radius: 44,
        icon: "🧁",
        action: { type: "shop" },
      },
      {
        id: "arcade-to-plaza",
        label: "Exit to Plaza",
        x: 52,
        y: 318,
        radius: 40,
        icon: "🚪",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Step up to any glowing cabinet to play minigames and earn shiny GP!",
  },
};

export const STAMPS: StampInfo[] = [
  {
    id: "first-waddle",
    name: "First Waddle",
    icon: "🐾",
    description: "Take your first 15 steps around Critter Cove.",
    rewardGp: 25,
  },
  {
    id: "foodie",
    name: "Cove Foodie",
    icon: "🍽️",
    description: "Feed your critter 5 tasty snacks.",
    rewardGp: 40,
  },
  {
    id: "big-spender",
    name: "Big Spender",
    icon: "🛍️",
    description: "Buy 5 items from Barnaby's Shop.",
    rewardGp: 50,
  },
  {
    id: "social-butterfly",
    name: "Social Butterfly",
    icon: "💬",
    description: "Send 5 safe-chats or emotes to say hi around town.",
    rewardGp: 35,
  },
  {
    id: "berry-pro",
    name: "Berry Pro",
    icon: "🍓",
    description: "Score 150 or more in Berry Catch.",
    rewardGp: 60,
  },
  {
    id: "bubble-wiz",
    name: "Bubble Wiz",
    icon: "🫧",
    description: "Score 150 or more in Bubble Pop.",
    rewardGp: 60,
  },
  {
    id: "sharpshooter",
    name: "Snowball Sharpshooter",
    icon: "🎯",
    description: "Score 150 or more in Snowball Splat.",
    rewardGp: 60,
  },
  {
    id: "interior-designer",
    name: "Interior Designer",
    icon: "🪑",
    description: "Place 3 or more furniture items in your Critter Den.",
    rewardGp: 55,
  },
  {
    id: "jelly-taster",
    name: "Jelly Taster",
    icon: "🍮",
    description: "Claim a wobbly slice from the Giant Rainbow Jelly.",
    rewardGp: 30,
  },
  {
    id: "best-friend",
    name: "Best Friend Forever",
    icon: "💖",
    description: "Raise a critter to Level 3 or keep them super happy & full!",
    rewardGp: 75,
  },
];

export const STAMPS_BY_ID: Record<string, StampInfo> = Object.fromEntries(
  STAMPS.map((stamp) => [stamp.id, stamp])
);

export const SAFE_CHAT_PHRASES: string[] = [
  "Waddle on, pals!",
  "Anyone up for Berry Catch?",
  "Love your hat!!",
  "Meet me at the Giant Jelly!",
  "Just decorated my Den!",
  "Who wants a Kelp Soda?",
  "Party at the Plaza!",
  "Whoa, shiny shells today!",
  "Best critter day ever!",
  "GG! Nice high score!",
];

export const EMOTES: { id: string; icon: string; label: string }[] = [
  { id: "happy", icon: "😄", label: "Happy" },
  { id: "heart", icon: "💖", label: "Heart" },
  { id: "sparkle", icon: "✨", label: "Sparkle" },
  { id: "music", icon: "🎵", label: "Dance" },
  { id: "snack", icon: "🍩", label: "Hungry" },
  { id: "cool", icon: "😎", label: "Cool" },
  { id: "star", icon: "⭐", label: "Star" },
  { id: "wave", icon: "👋", label: "Wave" },
];

export const NPC_NAMES: string[] = [
  "Pip",
  "Bramble",
  "MochiJr",
  "CaptFizz",
  "Noodle",
  "SunnyBop",
  "Waddles",
  "Sparky99",
  "Kelpie",
  "Truffle",
  "Zippy",
  "PebblePop",
];

export const NPC_CHATTER: string[] = [
  "Did you grab your free Giant Jelly today?",
  "Barnaby just restocked Propeller Caps!",
  "I almost beat 200 in Bubble Pop!!",
  "My den has THREE lava lamps now.",
  "Waddle on!!",
  "Tip: Golden Fishcakes are mega filling!",
  "Who keeps throwing snowballs at the Cove?!",
  "Checking my Stamp Book... only 2 left!",
  "Press the jukebox! I love this tune!",
  "Found a shiny pearl digging at Tidepool Cove!",
  "Party at my Critter Den later!",
  "Cool shades = instant Plaza celebrity.",
];

export const COVE_TICKER_NEWS: string[] = [
  "BREAKING: Giant Rainbow Jelly reported 14% wobblier than yesterday!",
  "BARNABY'S SHOP: Fresh Starberry Tarts & Radical Cool Shades now in stock!",
  "FIZZPOP ARCADE: Earn shiny GP & unlock Stamps in Berry Catch, Bubble Pop, and Snowball Splat!",
  "TIDEPOOL COVE FORECAST: Sunny skies, high tide, and excellent shell-digging conditions.",
  "CRITTER TIP: Feeding a critter their favorite snack grants bonus Happiness & XP!",
  "DEN DIGEST: Cozy rugs and lava lamps voted #1 combo of 2004 by Critter Weekly!",
];
