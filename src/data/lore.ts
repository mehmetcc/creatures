import type { StampInfo } from "../types";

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
    description: "Take 15 steps around town.",
    rewardGp: 25,
  },
  {
    id: "foodie",
    name: "Booth Regular",
    icon: "☕",
    description: "Share 5 snacks or coffees.",
    rewardGp: 40,
  },
  {
    id: "big-spender",
    name: "Crate Digger",
    icon: "💿",
    description: "Pick up 5 items from local shops.",
    rewardGp: 50,
  },
  {
    id: "zine-artist",
    name: "Zine Artist",
    icon: "✒️",
    description: "Save a drawing on the Sketchpad.",
    rewardGp: 55,
  },
  {
    id: "paint-brush",
    name: "New Coat of Ink",
    icon: "🎨",
    description: "Style a creature with a Paint Brush.",
    rewardGp: 65,
  },
  {
    id: "local-regular",
    name: "Local Scene",
    icon: "🗣️",
    description: "Chat with townsfolk 3 times.",
    rewardGp: 45,
  },
  {
    id: "vinyl-hero",
    name: "Vinyl Rescuer",
    icon: "🎸",
    description: "Score 150+ in Vinyl Rescue at TRIC.",
    rewardGp: 60,
  },
  {
    id: "static-wizard",
    name: "Dead-Channel Ace",
    icon: "📺",
    description: "Score 150+ in Static Burst at TRIC.",
    rewardGp: 60,
  },
  {
    id: "attic-curator",
    name: "Attic Curator",
    icon: "📻",
    description: "Place 3 furniture pieces in your Attic.",
    rewardGp: 55,
  },
  {
    id: "midnight-regular",
    name: "Side-B Soulmate",
    icon: "🖤",
    description: "Claim pier pie or reach Level 3.",
    rewardGp: 75,
  },
  {
    id: "street-patron",
    name: "Street Patron",
    icon: "♪",
    description: "Tip the Record Row busker five times.",
    rewardGp: 45,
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
  "meet me at TRIC before doors.",
  "my sketchbook knows too much.",
  "does this beanie hide my whole personality?",
  "water tower hits different after midnight.",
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
  "creatures zine: 100% chance of rain on Record Row. Waterproof liner advised.",
  "TRIC Club tonight: all-ages shoegaze set. Espresso bar stays open late.",
  "Barnaby's Vinyl: fresh attic furniture & warm pastries behind the counter.",
  "Velvet & Ink Thrift: Sable restocked rare Paint Brushes on the back shelf.",
  "Midnight Pier: Nora left a free daily cherry pie on the bench.",
  "Water Tower: climb up past Record Row to wish on the town lights.",
];
