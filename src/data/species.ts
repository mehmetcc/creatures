import type { PaintBrushId, SpeciesId, SpeciesInfo } from "../types";

export const SPECIES: Record<SpeciesId, SpeciesInfo> = {
  pebblin: {
    id: "pebblin",
    name: "Pebblin",
    title: "Harbor Skater",
    description:
      "Rain-slicked harbor kid who skips wet stones and pockets sea glass.",
    sprite: "/creatures/assets/pebblin.png",
    accentColor: "#4ea8b8",
    favoriteFood: "iced-black-coffee",
    personality: "Dry, coastal, quietly loyal",
    signatureQuote: "rain makes the pavement look like a good album cover.",
  },
  mochibun: {
    id: "mochibun",
    name: "Mochibun",
    title: "Basement-Show Hopper",
    description:
      "Looks like a bakery pastry, moshes like a front-row regular.",
    sprite: "/creatures/assets/mochibun.png",
    accentColor: "#d46a8c",
    favoriteFood: "midnight-cherry-pie",
    personality: "Sharp-tongued, pastel-bruised, soft",
    signatureQuote: "cute is a decoy. hand over the guitar.",
  },
  sproutling: {
    id: "sproutling",
    name: "Sproutling",
    title: "Zine Kid",
    description:
      "Smells like wet pine and library toner. Staples poetry zines at midnight.",
    sprite: "/creatures/assets/sproutling.png",
    accentColor: "#6ea86b",
    favoriteFood: "clove-cider",
    personality: "Bookish, ink-smudged, idealistic",
    signatureQuote: "if nobody reads it, at least the moss will.",
  },
  zappuff: {
    id: "zappuff",
    name: "Zappuff",
    title: "Static Riff-Cat",
    description:
      "Crackles with bad-cable amp buzz and 3AM caffeine jitters.",
    sprite: "/creatures/assets/zappuff.png",
    accentColor: "#d9a441",
    favoriteFood: "convenience-ramen",
    personality: "Wired, dramatic, perpetually plugged in",
    signatureQuote: "that's not feedback, that's emotional texture.",
  },
  mothling: {
    id: "mothling",
    name: "Mothling",
    title: "Porch-Light Moth",
    description:
      "Hangs around neon diner signs and writes lyrics on paper napkins.",
    sprite: "/creatures/assets/mothling.svg",
    accentColor: "#9b8ec4",
    favoriteFood: "vinyl-licorice",
    personality: "Nocturnal, wistful, neon-drawn",
    signatureQuote: "the porch light is the only honest spotlight.",
  },
  scrawl: {
    id: "scrawl",
    name: "Scrawl",
    title: "Alley Crow",
    description:
      "Carries a chewed-up Micron pen and critiques every flyer on Record Row.",
    sprite: "/creatures/assets/scrawl.svg",
    accentColor: "#b84a5a",
    favoriteFood: "diner-fries",
    personality: "Sardonic, observant, secretly soft",
    signatureQuote: "i liked their demo before they had a drummer.",
  },
  static: {
    id: "static",
    name: "Static",
    title: "Dead-Channel Axolotl",
    description:
      "Raised by late-night UHF snow. Hums basslines nobody else remembers.",
    sprite: "/creatures/assets/static.svg",
    accentColor: "#52b2bf",
    favoriteFood: "iced-black-coffee",
    personality: "Spaced-out, deadpan, channel 03",
    signatureQuote: "between two radio stations is where the real songs live.",
  },
  vesper: {
    id: "vesper",
    name: "Vesper",
    title: "Pier Stray",
    description:
      "Watches ferry lights smear across the bay. Softens if you share headphones.",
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
    description: "Overcast coastal fog, circa 2003.",
    swatch: "#7b8494",
  },
  shadow: {
    id: "shadow",
    name: "Midnight Shadow",
    cssFilter: "brightness(0.68) contrast(1.34) saturate(0.74) hue-rotate(205deg)",
    description: "Back-alley velvet and streetlight glare.",
    swatch: "#2c2a3e",
  },
  zine: {
    id: "zine",
    name: "Risograph Zine",
    cssFilter: "sepia(0.32) contrast(1.36) saturate(1.35) hue-rotate(-22deg)",
    description: "Misregistered crimson copy-shop ink.",
    swatch: "#c74b5a",
  },
  twilight: {
    id: "twilight",
    name: "Twilight Static",
    cssFilter: "hue-rotate(192deg) saturate(1.18) brightness(0.88) contrast(1.14)",
    description: "Blue-hour dusk off a wet windshield.",
    swatch: "#4b6a9b",
  },
};
