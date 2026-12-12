import type {
  LocalCharacterDef,
  PaintBrushId,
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
    title: "The Melancholy Tide-Skater",
    description:
      "A round, rain-slicked harbor kid who skips wet cobblestones, hoards sea glass in jacket pockets, and pretends not to care when it starts pouring.",
    sprite: "/creatures/assets/pebblin.png",
    accentColor: "#4ea8b8",
    favoriteFood: "iced-black-coffee",
    personality: "Dry-humored, coastal, quietly loyal",
    signatureQuote: "rain just makes the pavement look like a good album cover.",
  },
  mochibun: {
    id: "mochibun",
    name: "Mochibun",
    title: "The Riot-Grrrl Cloud-Hopper",
    description:
      "Looks like a bakery pastry, moshes like a basement-show regular. Keeps safety pins in its ears and bootleg cassette tapes under its pillow.",
    sprite: "/creatures/assets/mochibun.png",
    accentColor: "#d46a8c",
    favoriteFood: "midnight-cherry-pie",
    personality: "Sharp-tongued, pastel-bruised, fiercely soft",
    signatureQuote: "cute is a decoy. hand over the guitar.",
  },
  sproutling: {
    id: "sproutling",
    name: "Sproutling",
    title: "The Zine-Making Forest Kid",
    description:
      "Smells like wet pine needles and library photocopier toner. Staples twenty-page poetry zines at midnight and leaves them on cafe tables.",
    sprite: "/creatures/assets/sproutling.png",
    accentColor: "#6ea86b",
    favoriteFood: "clove-cider",
    personality: "Bookish, ink-smudged, quietly idealistic",
    signatureQuote: "if nobody reads my zine, at least the moss will.",
  },
  zappuff: {
    id: "zappuff",
    name: "Zappuff",
    title: "The Static-Fuzz Riff-Cat",
    description:
      "Crackles with bad-cable amplifier buzz and 3AM caffeine jitters. Can tune a thrift-store guitar by ear but refuses to play anything in a major key.",
    sprite: "/creatures/assets/zappuff.png",
    accentColor: "#d9a441",
    favoriteFood: "convenience-ramen",
    personality: "Wired, dramatic, permanently plugged into an amp",
    signatureQuote: "that's not feedback, that's emotional texture.",
  },
  mothling: {
    id: "mothling",
    name: "Mothling",
    title: "The 2AM Porch-Light Moth",
    description:
      "Velvet-winged night owl who hangs around neon diner signs and warm CRT monitors. Writes lyrics on paper napkins and forgets them by noon.",
    sprite: "/creatures/assets/mothling.svg",
    accentColor: "#9b8ec4",
    favoriteFood: "vinyl-licorice",
    personality: "Nocturnal, wistful, mesmerized by neon",
    signatureQuote: "the porch light is the only honest spotlight in town.",
  },
  scrawl: {
    id: "scrawl",
    name: "Scrawl",
    title: "The Ink-Stained Alley Crow",
    description:
      "Carries a chewed-up Micron pen everywhere and critiques every band poster on Record Row. Collects bent bottle caps and heartfelt grudges.",
    sprite: "/creatures/assets/scrawl.svg",
    accentColor: "#b84a5a",
    favoriteFood: "diner-fries",
    personality: "Sardonic, observant, secretly sentimental",
    signatureQuote: "i liked their demo tape before they even had a drummer.",
  },
  static: {
    id: "static",
    name: "Static",
    title: "The Dead-Channel Axolotl",
    description:
      "Raised by late-night UHF snow and flickering indie cinema marquees. Drifts through puddles humming basslines nobody else remembers.",
    sprite: "/creatures/assets/static.svg",
    accentColor: "#52b2bf",
    favoriteFood: "iced-black-coffee",
    personality: "Spaced-out, deadpan, tuned to channel 03",
    signatureQuote: "between two radio stations is where the real songs live.",
  },
  vesper: {
    id: "vesper",
    name: "Vesper",
    title: "The Rainy-Night Stray",
    description:
      "A bruised-velvet dusk hound who sits on the pier watching ferry lights smear across the bay. Acts aloof until you share your headphones.",
    sprite: "/creatures/assets/vesper.svg",
    accentColor: "#6c7da6",
    favoriteFood: "midnight-cherry-pie",
    personality: "Brooding, gentle, allergic to small talk",
    signatureQuote: "people always leave. sit down and listen to side B.",
  },
};

export const SPECIES_LIST: SpeciesInfo[] = [
  SPECIES.pebblin,
  SPECIES.mochibun,
  SPECIES.sproutling,
  SPECIES.zappuff,
  SPECIES.mothling,
  SPECIES.scrawl,
  SPECIES.static,
  SPECIES.vesper,
];

export const PAINT_BRUSHES: Record<
  PaintBrushId,
  {
    id: PaintBrushId;
    name: string;
    cssFilter: string;
    description: string;
    swatch: string;
  }
> = {
  classic: {
    id: "classic",
    name: "Original Coat",
    cssFilter: "none",
    description: "Unfiltered, straight out of the rain.",
    swatch: "#8c96a8",
  },
  sketch: {
    id: "sketch",
    name: "Sketchbook Ink",
    cssFilter: "grayscale(0.92) contrast(1.45) brightness(1.12)",
    description: "Ballpoint crosshatching on torn notebook paper.",
    swatch: "#d6d1c4",
  },
  grey: {
    id: "grey",
    name: "Rainy-Day Grey",
    cssFilter: "grayscale(0.84) brightness(0.92) contrast(1.06)",
    description: "Overcast coastal fog, straight out of a 2003 angst classic.",
    swatch: "#7b8494",
  },
  shadow: {
    id: "shadow",
    name: "Midnight Shadow",
    cssFilter: "brightness(0.68) contrast(1.34) saturate(0.74) hue-rotate(205deg)",
    description: "Back-alley velvet, eyeliner smudges, and streetlight glare.",
    swatch: "#2c2a3e",
  },
  zine: {
    id: "zine",
    name: "Risograph Zine",
    cssFilter: "sepia(0.32) contrast(1.36) saturate(1.35) hue-rotate(-22deg)",
    description: "Misregistered crimson-and-cream copy-shop print energy.",
    swatch: "#c74b5a",
  },
  twilight: {
    id: "twilight",
    name: "Twilight Static",
    cssFilter: "hue-rotate(192deg) saturate(1.18) brightness(0.88) contrast(1.14)",
    description: "Blue-hour dusk reflections off a wet windshield.",
    swatch: "#4b6a9b",
  },
};

export const SHOP_ITEMS: ShopItem[] = [
  // --- FOODS (6) ---
  {
    id: "iced-black-coffee",
    name: "Iced Black Coffee",
    category: "food",
    price: 16,
    icon: "☕",
    description:
      "Bitter, over-iced, and rattling in a plastic cup from the corner counter. Fuel for 2AM sketching.",
    hunger: 14,
    happiness: 14,
    energy: 32,
  },
  {
    id: "midnight-cherry-pie",
    name: "Midnight Cherry Pie",
    category: "food",
    price: 26,
    icon: "🥧",
    description:
      "Warm booth-table diner slice with a slightly burnt crust and tart cherry filling.",
    hunger: 32,
    happiness: 26,
    energy: 10,
  },
  {
    id: "convenience-ramen",
    name: "Convenience Cup Ramen",
    category: "food",
    price: 18,
    icon: "🍜",
    description:
      "Salty styrofoam noodles eaten on the attic floor while the tape deck rewinds.",
    hunger: 36,
    happiness: 12,
    energy: 12,
  },
  {
    id: "clove-cider",
    name: "Spiced Clove Cider",
    category: "food",
    price: 22,
    icon: "🫖",
    description:
      "Steaming autumn mug that smells like wet leaves, vinyl sleeves, and old wool coats.",
    hunger: 18,
    happiness: 24,
    energy: 20,
  },
  {
    id: "diner-fries",
    name: "2AM Diner Fries",
    category: "food",
    price: 20,
    icon: "🍟",
    description:
      "Crisp, aggressively salted basket fries split across a cracked vinyl booth.",
    hunger: 30,
    happiness: 20,
    energy: 8,
  },
  {
    id: "vinyl-licorice",
    name: "Black Vinyl Licorice",
    category: "food",
    price: 14,
    icon: "💿",
    description:
      "Coiled like a 7-inch single. Divisive flavor, immaculate aesthetic.",
    hunger: 16,
    happiness: 22,
    energy: 14,
  },

  // --- HEADWEAR (6) ---
  {
    id: "indie-beanie",
    name: "Slouchy Indie Beanie",
    category: "hat",
    price: 45,
    icon: "🧶",
    description:
      "Charcoal knit beanie pulled low enough to avoid eye contact on Record Row.",
    color: "#363b47",
    secondaryColor: "#b84a5a",
  },
  {
    id: "punk-spikes",
    name: "Liberty Spikes",
    category: "hat",
    price: 65,
    icon: "⚡",
    description:
      "Held upright by pure stubbornness and half a bottle of drugstore gel.",
    color: "#1e1e26",
    secondaryColor: "#d46a8c",
  },
  {
    id: "artist-beret",
    name: "Velvet Sketch Beret",
    category: "hat",
    price: 55,
    icon: "🎨",
    description:
      "Slightly dusted with charcoal smudges from leaning over the attic easel.",
    color: "#7f2d3e",
    secondaryColor: "#d9c7a3",
  },
  {
    id: "studio-headphones",
    name: "Retro Studio Cans",
    category: "hat",
    price: 75,
    icon: "🎧",
    description:
      "Chunky coiled-cord headphones that drown out small talk with shoegaze guitars.",
    color: "#2b2f3a",
    secondaryColor: "#c9a24b",
  },
  {
    id: "crooked-crown",
    name: "Crooked Paper Crown",
    category: "hat",
    price: 85,
    icon: "👑",
    description:
      "Tarnished brass-gold crown tilted at a defiant angle. Prom night, ruined on purpose.",
    color: "#c99b3b",
    secondaryColor: "#9c2f42",
  },
  {
    id: "cat-ear-beanie",
    name: "Striped Cat-Ear Knit",
    category: "hat",
    price: 60,
    icon: "🐱",
    description:
      "Hand-stitched black-and-berry knit with safety-pinned ears straight from a 2003 mall kiosk.",
    color: "#25222c",
    secondaryColor: "#c75d7d",
  },

  // --- EYEWEAR / FACE (4) ---
  {
    id: "horn-glasses",
    name: "Horn-Rimmed Frames",
    category: "eyewear",
    price: 50,
    icon: "👓",
    description:
      "Thick tortoiseshell frames for reading liner notes in dim coffeehouse lighting.",
    color: "#231f20",
    secondaryColor: "#96b8c4",
  },
  {
    id: "eyeliner-bandaid",
    name: "Smudged Liner & Band-Aid",
    category: "eyewear",
    price: 40,
    icon: "🩹",
    description:
      "One nose-bridge bandage and heavy kohl. Battle scars from a crowded basement gig.",
    color: "#d9b99b",
    secondaryColor: "#1b1821",
  },
  {
    id: "rose-shades",
    name: "Rose-Tinted Round Shades",
    category: "eyewear",
    price: 68,
    icon: "🕶️",
    description:
      "Wire-frame rose lenses that make overcast Tuesdays look faintly cinematic.",
    color: "#c85a73",
    secondaryColor: "#c8b288",
  },
  {
    id: "raincloud-aura",
    name: "Personal Raincloud",
    category: "eyewear",
    price: 95,
    icon: "🌧️",
    description:
      "A tiny loyal drizzle cloud that follows your mood everywhere, even indoors.",
    color: "#6b7d94",
    secondaryColor: "#a8c7dc",
  },

  // --- NECK / BACK (6) ---
  {
    id: "striped-scarf",
    name: "Striped Knit Scarf",
    category: "neck",
    price: 42,
    icon: "🧣",
    description:
      "Long burgundy-and-charcoal scarf borrowed from someone who never asked for it back.",
    color: "#8e3346",
    secondaryColor: "#2c2d36",
  },
  {
    id: "studded-collar",
    name: "Pyramid-Stud Choker",
    category: "neck",
    price: 52,
    icon: "⛓️",
    description:
      "Worn leather and dull silver studs. Standard uniform for TRIC open-mic nights.",
    color: "#1f1d24",
    secondaryColor: "#b8c0cc",
  },
  {
    id: "checkered-bandana",
    name: "Checkered Bandana",
    category: "neck",
    price: 38,
    icon: "🏁",
    description:
      "Faded black-and-bone ska checks knotted loose around the collar.",
    color: "#1e1e22",
    secondaryColor: "#e6dfd1",
  },
  {
    id: "electric-guitar",
    name: "Beat-Up Electric Guitar",
    category: "neck",
    price: 115,
    icon: "🎸",
    description:
      "Sticker-bombed offset hollowbody slung across the back. Out of tune in a cool way.",
    color: "#a8384b",
    secondaryColor: "#e5dcc8",
  },
  {
    id: "bat-wings",
    name: "Torn Velvet Bat Wings",
    category: "neck",
    price: 105,
    icon: "🦇",
    description:
      "Safety-pinned costume wings worn year-round because October is a state of mind.",
    color: "#2b2538",
    secondaryColor: "#70598a",
  },
  {
    id: "sketchbook-bag",
    name: "Canvas Messenger Bag",
    category: "neck",
    price: 64,
    icon: "🎒",
    description:
      "Covered in band patches and stuffed with charcoal sticks, zines, and burnt CD-Rs.",
    color: "#5b6252",
    secondaryColor: "#d6cab4",
  },

  // --- PAINT BRUSHES (5) ---
  {
    id: "brush-sketch",
    name: "Sketchbook Paint Brush",
    category: "brush",
    price: 110,
    icon: "✒️",
    description:
      "Turns your critter into a high-contrast ballpoint drawing torn right out of a margin.",
    brushId: "sketch",
    color: "#d6d1c4",
    secondaryColor: "#232329",
  },
  {
    id: "brush-grey",
    name: "Rainy-Day Grey Brush",
    category: "brush",
    price: 95,
    icon: "🌫️",
    description:
      "Desaturates your critter into classic overcast coastal melancholia.",
    brushId: "grey",
    color: "#7b8494",
    secondaryColor: "#464d59",
  },
  {
    id: "brush-shadow",
    name: "Midnight Shadow Brush",
    category: "brush",
    price: 145,
    icon: "🌑",
    description:
      "Dips your critter in deep indigo velvet and back-alley neon shadow.",
    brushId: "shadow",
    color: "#2c2a3e",
    secondaryColor: "#7e5d9e",
  },
  {
    id: "brush-zine",
    name: "Risograph Zine Brush",
    category: "brush",
    price: 130,
    icon: "📰",
    description:
      "Gives your critter that warm, punchy copy-shop crimson ink finish.",
    brushId: "zine",
    color: "#c74b5a",
    secondaryColor: "#f0e2c8",
  },
  {
    id: "brush-twilight",
    name: "Twilight Static Brush",
    category: "brush",
    price: 120,
    icon: "🌌",
    description:
      "Washes your critter in blue-hour dusk and late-night television glow.",
    brushId: "twilight",
    color: "#4b6a9b",
    secondaryColor: "#7ec4cf",
  },

  // --- ATTIC STUDIO FURNITURE (8) ---
  {
    id: "turntable",
    name: "Crate & Turntable",
    category: "furniture",
    price: 85,
    icon: "📻",
    description:
      "Direct-drive record player perched on a milk crate of scratched 7-inch singles.",
    color: "#4a382c",
    secondaryColor: "#1b1b22",
  },
  {
    id: "poster-wall",
    name: "Wheatpaste Band Posters",
    category: "furniture",
    price: 55,
    icon: "🖼️",
    description:
      "A crooked collage of torn gig flyers, zine covers, and polaroids taped with masking tape.",
    color: "#b84a5a",
    secondaryColor: "#e6dbc6",
  },
  {
    id: "lava-lamp",
    name: "Amber Wax Lava Lamp",
    category: "furniture",
    price: 62,
    icon: "🪔",
    description:
      "Slow crimson-amber globs floating through dusk. The only lamp you ever turn on.",
    color: "#c74b5a",
    secondaryColor: "#e8a44a",
  },
  {
    id: "persian-rug",
    name: "Faded Attic Rug",
    category: "furniture",
    price: 68,
    icon: "🧶",
    description:
      "Thrifted burgundy-and-ochre woven rug with frayed fringe and permanent coffee rings.",
    color: "#7c2e3e",
    secondaryColor: "#c8a363",
  },
  {
    id: "guitar-amp",
    name: "Scuffed Tube Amp",
    category: "furniture",
    price: 92,
    icon: "🔊",
    description:
      "Hums faintly even when switched off. Doubles as a nightstand for half-empty mugs.",
    color: "#26262e",
    secondaryColor: "#b89c68",
  },
  {
    id: "canopy-bed",
    name: "Attic Floor Mattress",
    category: "furniture",
    price: 80,
    icon: "🛏️",
    description:
      "Plaid comforter, string lights overhead, and three mismatched pillows for 4PM naps.",
    color: "#473b54",
    secondaryColor: "#c75d72",
  },
  {
    id: "crt-tv",
    name: "Thrift-Store CRT TV",
    category: "furniture",
    price: 88,
    icon: "📺",
    description:
      "13-inch boxy grey screen tuned to late-night static and grainy indie music videos.",
    color: "#3f4450",
    secondaryColor: "#75b6c4",
  },
  {
    id: "art-easel",
    name: "Charcoal Art Easel",
    category: "furniture",
    price: 76,
    icon: "🎨",
    description:
      "Splattered wooden A-frame holding whatever half-finished painting explains your week.",
    color: "#8c6543",
    secondaryColor: "#efe7d6",
  },
];

export const ITEMS_BY_ID: Record<string, ShopItem> = Object.fromEntries(
  SHOP_ITEMS.map((item) => [item.id, item])
);

export const ROOMS: Record<RoomId, RoomDef> = {
  plaza: {
    id: "plaza",
    name: "Rainy Record Row",
    subtitle: "Wet cobblestones, neon buzz & half-peeled gig flyers",
    bgImage: "/creatures/assets/room-plaza.png",
    fallbackGradient: ["#1e2436", "#3d2f45"],
    spawn: { x: 400, y: 385 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "plaza-shop",
        label: "Barnaby's Vinyl & Zine",
        x: 205,
        y: 205,
        radius: 44,
        icon: "💿",
        action: { type: "shop" },
      },
      {
        id: "plaza-to-arcade",
        label: "TRIC Club & Coffeehouse",
        x: 625,
        y: 195,
        radius: 44,
        icon: "🎸",
        action: { type: "room", target: "arcade" },
      },
      {
        id: "plaza-to-cove",
        label: "Midnight Pier",
        x: 715,
        y: 405,
        radius: 42,
        icon: "🌧️",
        action: { type: "room", target: "cove" },
      },
      {
        id: "plaza-to-den",
        label: "Attic Studio",
        x: 75,
        y: 365,
        radius: 42,
        icon: "🕯️",
        action: { type: "room", target: "den" },
      },
    ],
    ambientQuote:
      "Click the rain-slicked street to wander, or talk to Marrow by the flyer kiosk.",
    hasRain: true,
  },
  cove: {
    id: "cove",
    name: "Midnight Pier",
    subtitle: "Harbor fog, diner pie leftovers & washed-up cassettes",
    bgImage: "/creatures/assets/room-cove.png",
    fallbackGradient: ["#141e30", "#2d3b52"],
    spawn: { x: 350, y: 390 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "cove-jelly",
        label: "Diner Pie & Jelly Table",
        x: 68,
        y: 300,
        radius: 46,
        icon: "🥧",
        action: { type: "jelly" },
      },
      {
        id: "cove-dig",
        label: "Driftwood Cassette Dig",
        x: 455,
        y: 425,
        radius: 40,
        icon: "📼",
        action: { type: "dig" },
      },
      {
        id: "cove-snowball",
        label: "Wheatpaste Splat Wall",
        x: 722,
        y: 275,
        radius: 44,
        icon: "🖌️",
        action: { type: "minigame", game: "snowball-splat" },
      },
      {
        id: "cove-to-plaza",
        label: "Back to Record Row",
        x: 115,
        y: 460,
        radius: 40,
        icon: "🪧",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Grab a free daily slice at the pier table, dig for lost cassettes, or paste flyers.",
    hasRain: true,
  },
  den: {
    id: "den",
    name: "The Attic Studio",
    subtitle: "Your sketchbook sanctuary, vinyl stacks & late-night lamp glow",
    bgImage: "/creatures/assets/room-den.png",
    fallbackGradient: ["#2d222e", "#593b3e"],
    spawn: { x: 360, y: 390 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "den-sketch",
        label: "Zine Sketchpad Easel",
        x: 260,
        y: 235,
        radius: 42,
        icon: "✒️",
        action: { type: "sketch" },
      },
      {
        id: "den-decorate",
        label: "Decorate Studio",
        x: 400,
        y: 225,
        radius: 42,
        icon: "📻",
        action: { type: "decorate" },
      },
      {
        id: "den-nap",
        label: "Power Nap Corner",
        x: 645,
        y: 295,
        radius: 44,
        icon: "💤",
        action: { type: "nap" },
      },
      {
        id: "den-to-plaza",
        label: "Exit to Record Row",
        x: 55,
        y: 365,
        radius: 42,
        icon: "🚪",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Draw a page for your zine, rearrange the attic, or crash out to side B.",
    hasRain: false,
  },
  arcade: {
    id: "arcade",
    name: "TRIC Club & Coffeehouse",
    subtitle: "All-ages indie venue, espresso steam & glowing cabinets",
    bgImage: "/creatures/assets/room-arcade.png",
    fallbackGradient: ["#1c1528", "#3b1d36"],
    spawn: { x: 400, y: 405 },
    walkBounds: { minX: 70, maxX: 730, minY: 255, maxY: 485 },
    hotspots: [
      {
        id: "arcade-berry",
        label: "Vinyl Rescue",
        x: 198,
        y: 218,
        radius: 36,
        icon: "💿",
        action: { type: "minigame", game: "berry-catch" },
      },
      {
        id: "arcade-bubble",
        label: "Static Burst",
        x: 274,
        y: 218,
        radius: 36,
        icon: "📺",
        action: { type: "minigame", game: "bubble-pop" },
      },
      {
        id: "arcade-snowball",
        label: "Wheatpaste Splat",
        x: 352,
        y: 218,
        radius: 36,
        icon: "🖌️",
        action: { type: "minigame", game: "snowball-splat" },
      },
      {
        id: "arcade-shop",
        label: "Espresso & Vinyl Counter",
        x: 615,
        y: 245,
        radius: 44,
        icon: "☕",
        action: { type: "shop" },
      },
      {
        id: "arcade-to-plaza",
        label: "Exit",
        x: 52,
        y: 318,
        radius: 40,
        icon: "🚪",
        action: { type: "room", target: "plaza" },
      },
    ],
    ambientQuote:
      "Step up to the back-wall cabinets to earn GP before the opening band goes on.",
    hasRain: false,
  },
};

export const LOCAL_CHARACTERS: LocalCharacterDef[] = [
  {
    id: "marrow",
    name: "Marrow",
    role: "Zine Distributor",
    room: "plaza",
    species: "scrawl",
    x: 335,
    y: 310,
    hat: "indie-beanie",
    eyewear: "horn-glasses",
    neck: "sketchbook-bag",
    paintBrush: "sketch",
    lines: [
      "Issue #14 just jammed the copy machine. Somehow the ink smudge made the cover better.",
      "Barnaby's hoarding a crate of original pressings in the back. Don't tell him I told you.",
      "If you draw something in your attic studio, tape it up. This town needs less billboards and more honesty.",
      "Rain on Record Row is undefeated. Half the flyers peeled off and formed a better band name.",
      "People treat nostalgia like a sweater, you know? Cozy until you realize it's full of moth holes.",
    ],
  },
  {
    id: "orpheus",
    name: "Orpheus",
    role: "Midnight Pier Poet",
    room: "cove",
    species: "vesper",
    x: 320,
    y: 290,
    hat: null,
    eyewear: "raincloud-aura",
    neck: "striped-scarf",
    paintBrush: "twilight",
    lines: [
      "The harbor fog makes every ferry look like a ghost leaving town without saying goodbye.",
      "Someone left a warm cherry pie on the pier table again. Best tragedy I've tasted all week.",
      "Dig near the driftwood—half the heartbreak mixtapes from 2002 washed back ashore.",
      "I wrote six poems about the rain tonight. Five of them were actually about running out of coffee.",
      "Stay a minute. You don't have to say anything; the tide does enough talking.",
    ],
  },
  {
    id: "cass",
    name: "Cass",
    role: "TRIC Sound Tech",
    room: "arcade",
    species: "mothling",
    x: 485,
    y: 325,
    hat: "studio-headphones",
    eyewear: "rose-shades",
    neck: "studded-collar",
    paintBrush: "shadow",
    lines: [
      "Doors at eight, existential dread at nine, encore if the bass amp stops smoking.",
      "The Vinyl Rescue cabinet eats quarters faster than a touring van eats gas, so play sharp.",
      "I wired the jukebox into the espresso machine. Don't ask why—just listen to track two.",
      "Every kid in this town swears they're starting a shoegaze band. Only three of them own a pedal.",
      "Grab a coffee at the counter before you hit Static Burst. Your reflexes will thank me.",
    ],
  },
];

export interface MixTrack {
  id: number;
  title: string;
  artist: string;
  bpm: number;
  mood: string;
}

export const MIX_TRACKS: MixTrack[] = [
  {
    id: 0,
    title: "01. Rain on the Windshield",
    artist: "The Pier Signals",
    bpm: 84,
    mood: "melancholic",
  },
  {
    id: 1,
    title: "02. Basement Show '03",
    artist: "Static & Velvet",
    bpm: 126,
    mood: "punk-rock",
  },
  {
    id: 2,
    title: "03. 2AM Sketchbook",
    artist: "Attic Tape Loop",
    bpm: 72,
    mood: "nostalgic",
  },
];

export const MOOD_OPTIONS: string[] = [
  "melancholic",
  "brooding",
  "caffeinated",
  "sketching",
  "nostalgic",
  "wired",
  "rainy",
  "unbothered",
  "heartbroken",
  "punk-rock",
];

export const STAMPS: StampInfo[] = [
  {
    id: "first-waddle",
    name: "Pavement Drifter",
    icon: "🐾",
    description: "Take your first 15 steps along Rainy Record Row and beyond.",
    rewardGp: 25,
  },
  {
    id: "foodie",
    name: "Diner Booth Regular",
    icon: "☕",
    description: "Share 5 late-night snacks or coffees with your critter.",
    rewardGp: 40,
  },
  {
    id: "big-spender",
    name: "Crate Digger",
    icon: "💿",
    description: "Pick up 5 items from Barnaby's Vinyl & Zine.",
    rewardGp: 50,
  },
  {
    id: "zine-artist",
    name: "Zine Artist",
    icon: "✒️",
    description: "Save your first original drawing on the Attic Zine Sketchpad.",
    rewardGp: 55,
  },
  {
    id: "paint-brush",
    name: "New Coat of Ink",
    icon: "🎨",
    description: "Transform a critter's look with a special Paint Brush.",
    rewardGp: 65,
  },
  {
    id: "local-regular",
    name: "Local Scene Regular",
    icon: "🗣️",
    description: "Chat with Marrow, Orpheus, or Cass 3 times around town.",
    rewardGp: 45,
  },
  {
    id: "vinyl-hero",
    name: "Vinyl Rescuer",
    icon: "🎸",
    description: "Score 150 or more in Vinyl Rescue at TRIC Club.",
    rewardGp: 60,
  },
  {
    id: "static-wizard",
    name: "Dead-Channel Ace",
    icon: "📺",
    description: "Score 150 or more in Static Burst at TRIC Club.",
    rewardGp: 60,
  },
  {
    id: "attic-curator",
    name: "Attic Curator",
    icon: "📻",
    description: "Place 3 or more furniture pieces inside The Attic Studio.",
    rewardGp: 55,
  },
  {
    id: "midnight-regular",
    name: "Side-B Soulmate",
    icon: "🖤",
    description: "Claim a slice at Midnight Pier or raise a critter to Level 3.",
    rewardGp: 75,
  },
];

export const STAMPS_BY_ID: Record<string, StampInfo> = Object.fromEntries(
  STAMPS.map((stamp) => [stamp.id, stamp])
);

export const SAFE_CHAT_PHRASES: string[] = [
  "people always leave. at least the vinyl stays.",
  "art matters. it's what got me here.",
  "it's raining again. good.",
  "put on side B and don't talk for ten minutes.",
  "i drew this instead of saying what i meant.",
  "two iced coffees and a bad decision.",
  "meet me at TRIC before the doors open.",
  "my sketchbook knows too much.",
  "does this beanie hide my whole personality?",
  "midnight pier hits different in november.",
];

export const EMOTES: { id: string; icon: string; label: string }[] = [
  { id: "raincloud", icon: "🌧️", label: "Raincloud" },
  { id: "heartbreak", icon: "💔", label: "Heartbreak" },
  { id: "headphones", icon: "🎧", label: "Headphones" },
  { id: "vinyl", icon: "💿", label: "Vinyl" },
  { id: "sketch", icon: "✒️", label: "Sketch" },
  { id: "eyeroll", icon: "🙄", label: "Eye Roll" },
  { id: "coffee", icon: "☕", label: "Coffee" },
  { id: "star", icon: "✦", label: "Star" },
];

export const COVE_TICKER_NEWS: string[] = [
  "CRITTERCOVE '03 ZINE: Rain forecast 100% on Record Row — umbrellas optional, eyeliner waterproof.",
  "TRIC CLUB TONIGHT: All-ages shoegaze showcase. Espresso counter open until the last chord fades.",
  "BARNABY'S VINYL & ZINE: Rare Sketchbook & Risograph Paint Brushes restocked behind the register.",
  "MIDNIGHT PIER DISPATCH: Free daily diner pie spotted on the bench. Driftwood cassette digging is booming.",
  "ATTIC STUDIO TIP: Pin your own drawings from the Zine Sketchpad right onto your attic wall.",
  "LOCAL SCENE: Marrow, Orpheus, and Cass always have new stories if you stop to listen.",
];
