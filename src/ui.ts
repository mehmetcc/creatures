import type {
  Critter,
  GameState,
  ItemCategory,
  MinigameId,
  PaintBrushId,
  RoomId,
  ShopId,
  SpeciesId,
  ToastMessage,
  WeatherKind,
} from "./types";
import {
  EMOTES,
  ITEMS_BY_ID,
  MIX_TRACKS,
  MOOD_OPTIONS,
  PAINT_BRUSHES,
  ROOMS,
  SAFE_CHAT_PHRASES,
  SHOP_ITEMS,
  SPECIES,
  SPECIES_LIST,
  STAMPS,
} from "./data";
import { store } from "./store";
import { sfx } from "./audio";
import { WorldEngine } from "./world";
import { MinigameHost, type MinigameResult } from "./minigames";
import { ZineSketchpad, type SketchTool } from "./sketchpad";
import { renderCritterPreview } from "./critterRenderer";
import {
  WEATHER_OPTIONS,
  fetchLocalWeather,
  applyWeatherTheme,
} from "./weather";

type ModalKind =
  | "adopt"
  | "sketch"
  | "bag"
  | "shop"
  | "profile"
  | "map"
  | "stamps"
  | "arcade"
  | null;

interface OpenModalOptions {
  shopId?: ShopId;
  shopTab?: ItemCategory;
}

type BagTab = "wearables" | "brushes" | "food" | "furniture";
type WearableSlot = "hat" | "eyewear" | "neck";

const RANDOM_NAMES = [
  "Salem",
  "Juno",
  "Bowie",
  "Clementine",
  "Riot",
  "Vesper",
  "Nyx",
  "Pixel",
  "Peyton",
  "Milo",
];

const BADGE_COLORS = [
  "#b8324a",
  "#3c8c99",
  "#d4a23e",
  "#7b68a6",
  "#6ea86b",
  "#c45d78",
  "#5a78a8",
  "#8c7a6b",
];

const SKETCH_SWATCHES = [
  "#1c1822",
  "#b8324a",
  "#3c8c99",
  "#d4a23e",
  "#5c4d7d",
  "#4c7c52",
  "#f4eedf",
];

const BARNABY_QUOTES = [
  "no major labels. crates by the radiator.",
  "lukewarm coffee, fresh pressings, attic gear.",
  "need GP? play the cabinets at TRIC or dig at the pier.",
];

const SABLE_QUOTES = [
  "thrift rack's in the back. no refunds on angst.",
  "fresh paint brushes just dried. pick a coat.",
  "everything's slightly haunted. wear it anyway.",
];

const SHOP_CONFIG: Record<
  ShopId,
  {
    title: string;
    clerk: string;
    avatar: string;
    quotes: string[];
    tabs: { id: ItemCategory; label: string }[];
  }
> = {
  vinyl: {
    title: "Barnaby's Vinyl & Snacks",
    clerk: "Barnaby",
    avatar: "/creatures/assets/barnaby.png",
    quotes: BARNABY_QUOTES,
    tabs: [
      { id: "food", label: "Snacks" },
      { id: "furniture", label: "Studio" },
    ],
  },
  thrift: {
    title: "Velvet & Ink Thrift",
    clerk: "Sable",
    avatar: "/creatures/assets/mothling.svg",
    quotes: SABLE_QUOTES,
    tabs: [
      { id: "hat", label: "Head" },
      { id: "eyewear", label: "Face" },
      { id: "neck", label: "Neck/Back" },
      { id: "brush", label: "Paint Brushes" },
    ],
  },
};

const MAP_PINS: {
  room: RoomId;
  label: string;
  icon: IconName;
  left: string;
  top: string;
}[] = [
  { room: "den", label: "Attic Studio", icon: "sketchbook", left: "21%", top: "46%" },
  { room: "plaza", label: "Record Row", icon: "vinyl", left: "49%", top: "49%" },
  { room: "shop", label: "Barnaby's Vinyl", icon: "shop", left: "40%", top: "36%" },
  { room: "thrift", label: "Velvet & Ink", icon: "brush", left: "33%", top: "55%" },
  { room: "cove", label: "Midnight Pier", icon: "moon", left: "72%", top: "76%" },
  { room: "arcade", label: "TRIC Club", icon: "arcade", left: "71%", top: "24%" },
  { room: "overlook", label: "Water Tower", icon: "star", left: "44%", top: "18%" },
];

const MINIGAME_META: {
  id: MinigameId;
  label: string;
  subtitle: string;
  icon: IconName;
}[] = [
  {
    id: "berry-catch",
    label: "Vinyl Rescue",
    subtitle: "Catch falling 7-inch pressings, dodge static.",
    icon: "vinyl",
  },
  {
    id: "bubble-pop",
    label: "Static Burst",
    subtitle: "Pop floating CRT orbs before the signal drops.",
    icon: "star",
  },
  {
    id: "snowball-splat",
    label: "Wheatpaste Splat",
    subtitle: "Slap gig flyers onto moving alley posters.",
    icon: "brush",
  },
];

type IconName =
  | "vinyl"
  | "map"
  | "shop"
  | "bag"
  | "brush"
  | "sketchbook"
  | "stamp"
  | "arcade"
  | "headphones"
  | "rain"
  | "volume"
  | "volumeOff"
  | "heart"
  | "coffee"
  | "moon"
  | "star"
  | "profile"
  | "skull"
  | "play"
  | "stop"
  | "prev"
  | "next"
  | "pen"
  | "trash"
  | "pin"
  | "coin"
  | "eye"
  | "fog"
  | "snow"
  | "storm"
  | "locate"
  | "shuffle";

const ICON_PATHS: Record<IconName, string> = {
  vinyl:
    '<circle cx="7.5" cy="7.5" r="6.2"/><circle cx="7.5" cy="7.5" r="2.2"/><path d="M4.2 5.2a4.2 4.2 0 0 1 2.2-1.7"/>',
  map:
    '<path d="M1.5 3.2 5.5 1.8l4 1.6 4-1.6v9.8l-4 1.6-4-1.6-4 1.4z"/><path d="M5.5 1.8v9.8M9.5 3.4v9.8"/>',
  shop:
    '<path d="M2 5.5 3.2 2h8.6L13 5.5"/><path d="M2 5.5h11v7.5H2z"/><path d="M5.5 13V9h4v4"/>',
  bag:
    '<path d="M3 5h9l.8 8H2.2z"/><path d="M5.2 5V3.7a2.3 2.3 0 0 1 4.6 0V5"/>',
  brush:
    '<path d="m11.5 2 1.5 1.5-5.6 5.6-1.5-1.5z"/><path d="M5.8 7.7C4.2 7.7 3.5 9 3 10.5c-.4 1-.9 1.6-1.5 1.8 1.5.8 3.8.5 4.9-.8.7-.8.9-2.1-.6-3.8z"/>',
  sketchbook:
    '<rect x="3" y="1.8" width="9.5" height="11.4" rx="1"/><path d="M1.8 4h2.2M1.8 7.5h2.2M1.8 11h2.2M5.8 5.2h4.6M5.8 8h3.4"/>',
  stamp:
    '<path d="M5.5 6.8V4.2a2 2 0 1 1 4 0v2.6"/><path d="M2.5 9.2h10v2.3h-10z"/><path d="M4 9.2c0-1.5 1.2-2.4 3.5-2.4s3.5.9 3.5 2.4"/><path d="M2 13h11"/>',
  arcade:
    '<rect x="2.2" y="2" width="10.6" height="6.8" rx="1"/><path d="M2.2 8.8 1.5 13h12l-.7-4.2"/><circle cx="5.2" cy="10.8" r="0.8"/><path d="M8.6 10.8h2.2"/>',
  headphones:
    '<path d="M2.5 9.2V7.5a5 5 0 0 1 10 0v1.7"/><rect x="1.8" y="8.6" width="2.4" height="4.2" rx="1"/><rect x="10.8" y="8.6" width="2.4" height="4.2" rx="1"/>',
  rain:
    '<path d="M3.5 8.5a2.6 2.6 0 0 1 .4-5.1 3.5 3.5 0 0 1 6.7-.5A2.3 2.3 0 0 1 11.2 8.5z"/><path d="m4.5 10.5-.8 2.3M7.7 10.5l-.8 2.3M10.9 10.5l-.8 2.3"/>',
  volume:
    '<path d="M2 5.5h2.8L8.2 2.8v9.4L4.8 9.5H2z"/><path d="M10.5 5.2a3.2 3.2 0 0 1 0 4.6M12.2 3.5a5.5 5.5 0 0 1 0 8"/>',
  volumeOff:
    '<path d="M2 5.5h2.8L8.2 2.8v9.4L4.8 9.5H2z"/><path d="m10.2 5.2 3.6 4.6M13.8 5.2l-3.6 4.6"/>',
  heart:
    '<path d="M7.5 13 2.6 8.2a3.1 3.1 0 0 1 4.4-4.4l.5.5.5-.5a3.1 3.1 0 0 1 4.4 4.4z"/>',
  coffee:
    '<path d="M2.5 5.2h7.8v5.2a2.8 2.8 0 0 1-2.8 2.8H5.3a2.8 2.8 0 0 1-2.8-2.8z"/><path d="M10.3 6.2h1.5a1.6 1.6 0 0 1 0 3.2h-1.5"/><path d="M4.8 2.2c0 1 .8 1 .8 2M7.6 2.2c0 1 .8 1 .8 2"/>',
  moon:
    '<path d="M11.6 9.8A5.2 5.2 0 0 1 5.2 3.4a5.4 5.4 0 1 0 6.4 6.4z"/>',
  star:
    '<path d="m7.5 1.6 1.8 3.9 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2-3.1-2.9 4.2-.5z"/>',
  profile:
    '<circle cx="7.5" cy="4.8" r="2.7"/><path d="M2.4 13.2a5.1 5.1 0 0 1 10.2 0"/>',
  skull:
    '<path d="M3 7.2a4.5 4.5 0 1 1 9 0c0 1.6-.8 2.8-1.8 3.4V12.5H4.8v-1.9C3.8 10 3 8.8 3 7.2z"/><circle cx="5.7" cy="7.2" r="0.9"/><circle cx="9.3" cy="7.2" r="0.9"/><path d="M6.4 12.5v-1.5M8.6 12.5v-1.5"/>',
  play: '<polygon points="4,2.5 12.2,7.5 4,12.5"/>',
  stop: '<rect x="3.2" y="3.2" width="8.6" height="8.6"/>',
  prev: '<polygon points="11.5,2.8 5,7.5 11.5,12.2"/><line x1="3.4" y1="2.8" x2="3.4" y2="12.2"/>',
  next: '<polygon points="3.5,2.8 10,7.5 3.5,12.2"/><line x1="11.6" y1="2.8" x2="11.6" y2="12.2"/>',
  pen: '<path d="m10.8 2 2.2 2.2-7.5 7.5-3 .8.8-3z"/>',
  trash:
    '<path d="M2.5 4h10M5.5 4V2.4h4V4M3.8 4l.7 8.8h6l.7-8.8"/>',
  pin: '<path d="M5 2.2h5l-.6 3.6 1.8 1.8v1.2H3.8V7.6l1.8-1.8zM7.5 8.8v4.2"/>',
  coin:
    '<circle cx="7.5" cy="7.5" r="5.8"/><path d="M7.5 4.2v6.6M5.8 6c0-.8.8-1.3 1.7-1.3s1.7.5 1.7 1.3c0 1.4-3.4 1.2-3.4 2.7 0 .8.8 1.3 1.7 1.3s1.7-.5 1.7-1.3"/>',
  eye:
    '<path d="M1.5 7.5s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4z"/><circle cx="7.5" cy="7.5" r="1.8"/>',
  fog:
    '<path d="M2 5.2h11M3.2 8h8.6M1.8 10.8h10.4"/>',
  snow:
    '<path d="M7.5 2v11M2.7 4.8l9.6 5.4M12.3 4.8l-9.6 5.4"/>',
  storm:
    '<path d="M3.5 7.8a2.5 2.5 0 0 1 .4-4.9 3.4 3.4 0 0 1 6.5-.5A2.2 2.2 0 0 1 11.2 7.8z"/><path d="M8 7.8 5.8 11h2.3l-1.1 2.6 3.2-3.8H7.9z"/>',
  locate:
    '<circle cx="7.5" cy="7.5" r="3.4"/><path d="M7.5 1.6v2.2M7.5 11.2v2.2M1.6 7.5h2.2M11.2 7.5h2.2"/>',
  shuffle:
    '<path d="M2 4.5h2.5l4.8 6h3.2M2 10.5h2.5l1.6-2M8.9 5.5l.4-.5h3.2"/><path d="m10.8 3.2 2 1.8-2 1.8M10.8 8.7l2 1.8-2 1.8"/>',
};

export function iconSvg(name: IconName): string {
  return `<span class="cc-ico" aria-hidden="true"><svg viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg></span>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCritterMoodStatus(c: Critter): string {
  if (c.hunger < 30) return "hungry";
  if (c.energy < 30) return "sleepy";
  if (c.happiness < 45) return "brooding";
  if (c.energy >= 88 && c.happiness >= 75) return "wired";
  return "vibing";
}

function getEmoteSvgName(emoteId: string): IconName {
  switch (emoteId) {
    case "raincloud":
      return "rain";
    case "heartbreak":
      return "heart";
    case "headphones":
      return "headphones";
    case "vinyl":
      return "vinyl";
    case "sketch":
      return "pen";
    case "eyeroll":
      return "eye";
    case "coffee":
      return "coffee";
    default:
      return "star";
  }
}

function getStampSvgName(stampId: string): IconName {
  switch (stampId) {
    case "first-waddle":
      return "map";
    case "foodie":
      return "coffee";
    case "big-spender":
      return "shop";
    case "zine-artist":
      return "sketchbook";
    case "paint-collector":
      return "brush";
    case "local-scene":
      return "headphones";
    case "berry-pro":
      return "vinyl";
    case "bubble-wiz":
      return "arcade";
    case "sharpshooter":
      return "pen";
    case "interior-designer":
      return "pin";
    case "midnight-regular":
      return "moon";
    default:
      return "stamp";
  }
}

function getWeatherIconName(kind: WeatherKind): IconName {
  switch (kind) {
    case "clear":
      return "moon";
    case "overcast":
      return "fog";
    case "snow":
      return "snow";
    case "storm":
      return "storm";
    default:
      return "rain";
  }
}

function getWeatherShortLabel(kind: WeatherKind): string {
  const match = WEATHER_OPTIONS.find((opt) => opt.kind === kind);
  return match ? match.label.toLowerCase() : kind;
}

export class CritterCoveUI {
  private root: HTMLElement;
  private world: WorldEngine | null = null;
  private minigameHost: MinigameHost | null = null;
  private sketchpad: ZineSketchpad | null = null;

  private activeModal: ModalKind = null;
  private activeShopId: ShopId = "vinyl";
  private shopTab: ItemCategory = "food";
  private bagTab: BagTab = "wearables";
  private activeMinigame: MinigameId = "berry-catch";
  private shopQuoteIdx = 0;

  // Adoption state
  private adoptSpecies: SpeciesId = "pebblin";
  private adoptName = "";
  private adoptBadgeColor = BADGE_COLORS[0];

  // Sketchpad state
  private sketchTool: SketchTool = "charcoal";
  private sketchColor = SKETCH_SWATCHES[0];
  private sketchSize = 5;
  private sketchTitle = "";

  // Attic Studio decorator state
  private decorateMode = false;
  private selectedFurnitureId: string | null = null;

  // Profile editor state
  private profileDraftHandle = "";
  private profileDraftMood = MOOD_OPTIONS[0];
  private profileDraftBand = "";
  private profileDraftBio = "";

  // Weather picker & Thrift try-on state
  private weatherPopoverOpen = false;
  private weatherLocating = false;
  private weatherNote = "";
  private tryOnItemId: string | null = null;
  private handleDocumentClick: ((e: MouseEvent) => void) | null = null;

  private unsubscribeStore: (() => void) | null = null;
  private unsubscribeToast: (() => void) | null = null;
  private needsInterval: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.syncAudioFromStore();
    this.renderShell();
    this.initWorld();
    this.bindGlobalEvents();
    this.renderDynamicPanels();

    this.unsubscribeStore = store.subscribe(() => {
      this.renderDynamicPanels();
      if (
        this.activeModal &&
        this.activeModal !== "arcade" &&
        this.activeModal !== "sketch" &&
        this.activeModal !== "profile"
      ) {
        this.renderModalContent();
      } else if (this.activeModal === "sketch") {
        this.renderSketchGalleryOnly();
      }
    });

    this.unsubscribeToast = store.onToast((toast) => {
      this.showToast(toast);
    });

    store.tickNeeds();
    this.needsInterval = window.setInterval(() => {
      store.tickNeeds();
    }, 25000);

    if (store.getState().critters.length === 0) {
      this.openModal("adopt");
    }
  }

  private syncAudioFromStore(): void {
    const s = store.getState();
    applyWeatherTheme(s.weather.kind);
    sfx.setMuted(s.muted);
    sfx.setBgmEnabled(s.bgmEnabled);
    this.syncWeatherAudio(s.weather.kind);
    sfx.setTrack(s.currentTrack);
    if (s.bgmEnabled && !s.muted) {
      sfx.startBgm();
    }
  }

  private syncWeatherAudio(kind: WeatherKind): void {
    const s = store.getState();
    if (kind === "rain" || kind === "storm") {
      sfx.setRainEnabled(s.rainEnabled);
    } else {
      sfx.setRainEnabled(false);
    }
  }

  public openShop(shopId: ShopId): void {
    this.openModal("shop", { shopId });
  }

  // =========================================================================
  // SHELL RENDER
  // =========================================================================

  private renderShell(): void {
    const safePhrasesHtml = SAFE_CHAT_PHRASES.map(
      (p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`
    ).join("");

    const emotesHtml = EMOTES.slice(0, 6)
      .map(
        (em) => `
        <button type="button" class="cc-emote-btn" data-emote-icon="${escapeHtml(em.icon)}" title="${escapeHtml(em.label)}">
          ${iconSvg(getEmoteSvgName(em.id))}
        </button>
      `
      )
      .join("");

    this.root.innerHTML = `
      <div class="cc-shell">
        <header class="cc-header">
          <div class="cc-brand">
            <a class="cc-home-link" href="/" title="Back to site">←</a>
            <h1 class="cc-logo">creatures</h1>
          </div>

          <div class="cc-winamp" id="cc-winamp">
            <button type="button" class="cc-wa-btn" id="cc-wa-prev" title="Previous track">${iconSvg("prev")}</button>
            <div class="cc-winamp-lcd">
              <div class="cc-winamp-track" id="cc-wa-track">01. Rain on the Windshield</div>
              <span class="cc-winamp-eq" aria-hidden="true"><span></span><span></span><span></span></span>
            </div>
            <button type="button" class="cc-wa-btn" id="cc-wa-next" title="Next track">${iconSvg("next")}</button>
            <button type="button" class="cc-wa-btn" id="cc-wa-play" title="Play / Stop">${iconSvg("play")}</button>
            <button type="button" class="cc-wa-btn is-teal" id="cc-wa-rain" title="Rain ambience">${iconSvg("rain")}<span>Rain</span></button>
            <button type="button" class="cc-wa-btn" id="cc-wa-mute" title="Mute">${iconSvg("volume")}</button>
          </div>

          <div class="cc-weather-wrap" id="cc-weather-wrap">
            <button
              type="button"
              class="cc-weather-pill"
              id="cc-weather-btn"
              title="Weather &amp; atmosphere"
              aria-expanded="false"
            >
              ${iconSvg("rain")}
              <span>rain</span>
            </button>
            <div class="cc-weather-popover is-hidden" id="cc-weather-popover" role="dialog" aria-label="Weather picker">
              <div class="cc-weather-pop-title">Sky &amp; Atmosphere</div>
              <button type="button" class="cc-weather-geo-btn" id="cc-weather-geo">
                ${iconSvg("locate")}<span>Use my location</span>
              </button>
              <div class="cc-weather-note is-hidden" id="cc-weather-note"></div>
              <div class="cc-weather-grid">
                ${WEATHER_OPTIONS.map(
                  (opt) => `
                  <button
                    type="button"
                    class="cc-weather-opt"
                    data-set-weather="${opt.kind}"
                    title="${escapeHtml(opt.shortDesc)}"
                  >
                    ${iconSvg(getWeatherIconName(opt.kind))}<span>${escapeHtml(opt.label)}</span>
                  </button>
                `
                ).join("")}
                <button type="button" class="cc-weather-opt is-random" id="cc-weather-random" title="Randomize weather">
                  ${iconSvg("shuffle")}<span>Random</span>
                </button>
              </div>
            </div>
          </div>

          <div class="cc-header-right">
            <div class="cc-gp-badge" title="Gold Pebbles">
              ${iconSvg("coin")}
              <span id="cc-gp-val">0</span>
              <span>GP</span>
            </div>
            <button type="button" class="cc-hdr-btn" data-open-modal="map">${iconSvg("map")}<span>Map</span></button>
            <button type="button" class="cc-hdr-btn" data-open-modal="bag">${iconSvg("bag")}<span>Bag</span></button>
            <button type="button" class="cc-hdr-btn" data-open-modal="sketch">${iconSvg("sketchbook")}<span>Sketch</span></button>
            <button type="button" class="cc-hdr-btn" data-open-modal="profile">${iconSvg("profile")}<span>Profile</span></button>
          </div>
        </header>

        <div class="cc-workspace">
          <aside class="cc-sidebar">
            <div id="cc-critter-panel"></div>
            <div class="cc-squad-strip" id="cc-squad-panel"></div>
            <button type="button" class="cc-profile-foot" id="cc-profile-foot" title="Edit profile"></button>
          </aside>

          <main class="cc-stage-col">
            <div class="cc-stage-bar">
              <h2 class="cc-room-title" id="cc-room-title">Attic Studio</h2>
              <div class="cc-stage-actions">
                <button type="button" class="cc-stage-btn is-hidden" id="cc-stage-decorate">${iconSvg("pin")}<span>Decorate</span></button>
                <button type="button" class="cc-stage-btn" data-open-modal="stamps">${iconSvg("stamp")}<span>Stamps</span></button>
              </div>
            </div>

            <div class="cc-canvas-frame">
              <canvas id="world-canvas" width="800" height="520"></canvas>
            </div>

            <div class="cc-decorate-bar is-hidden" id="cc-decorate-bar"></div>

            <div class="cc-thought-bar">
              <select class="cc-safe-select" id="cc-safe-phrase" aria-label="Quick thought" title="Quick thought">
                <option value="">...</option>
                ${safePhrasesHtml}
              </select>
              <form class="cc-thought-form" id="cc-thought-form">
                <input
                  type="text"
                  class="cc-thought-input"
                  id="cc-thought-input"
                  maxlength="90"
                  placeholder="say something..."
                  autocomplete="off"
                />
              </form>
              <div class="cc-emote-strip">${emotesHtml}</div>
              <button type="button" class="cc-jump-btn" id="cc-jump-btn">Jump</button>
            </div>
          </main>
        </div>
      </div>

      <div class="cc-modal-backdrop is-hidden" id="cc-modal-backdrop" role="dialog" aria-modal="true">
        <div class="cc-modal" id="cc-modal-box">
          <div class="cc-modal-head">
            <h3 class="cc-modal-title" id="cc-modal-title"></h3>
            <button type="button" class="cc-modal-close" id="cc-modal-close" aria-label="Close">✕</button>
          </div>
          <div class="cc-modal-body" id="cc-modal-body"></div>
        </div>
      </div>

      <div class="cc-toast-stack" id="cc-toast-stack" aria-live="polite"></div>
    `;
  }

  // =========================================================================
  // WORLD ENGINE INIT
  // =========================================================================

  private initWorld(): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>("#world-canvas");
    if (!canvas) return;

    const callbacks = {
      onOpenShop: (shopId: ShopId = "vinyl") => this.openModal("shop", { shopId }),
      onOpenMinigame: (game: MinigameId) => {
        this.activeMinigame = game;
        this.openModal("arcade");
      },
      onToggleDecorate: () => this.toggleDecorateMode(),
      onOpenSketchpad: () => this.openModal("sketch"),
      onRoomChanged: (room: RoomId) => {
        if (room !== "den" && this.decorateMode) {
          this.decorateMode = false;
          this.selectedFurnitureId = null;
          this.world?.setDecorateMode(false, null);
        }
        this.renderDynamicPanels();
      },
    };

    this.world = new WorldEngine(canvas, callbacks);
    this.world.start();
  }

  // =========================================================================
  // GLOBAL EVENT BINDINGS
  // =========================================================================

  private bindGlobalEvents(): void {
    const unlockOnce = () => {
      sfx.unlock();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce);
    window.addEventListener("keydown", unlockOnce);

    // Winamp controls
    this.root.querySelector("#cc-wa-prev")?.addEventListener("click", () => {
      sfx.unlock();
      const s = store.getState();
      const nextIdx = (s.currentTrack - 1 + MIX_TRACKS.length) % MIX_TRACKS.length;
      store.setTrack(nextIdx);
      sfx.setTrack(nextIdx);
      sfx.click();
    });

    this.root.querySelector("#cc-wa-next")?.addEventListener("click", () => {
      sfx.unlock();
      const s = store.getState();
      const nextIdx = (s.currentTrack + 1) % MIX_TRACKS.length;
      store.setTrack(nextIdx);
      sfx.setTrack(nextIdx);
      sfx.click();
    });

    this.root.querySelector("#cc-wa-play")?.addEventListener("click", () => {
      sfx.unlock();
      const enabled = store.toggleBgm();
      sfx.setBgmEnabled(enabled);
      if (enabled) sfx.startBgm();
      else sfx.stopBgm();
      sfx.click();
    });

    this.root.querySelector("#cc-wa-rain")?.addEventListener("click", () => {
      sfx.unlock();
      const enabled = store.toggleRain();
      const kind = store.getState().weather.kind;
      if (enabled && (kind === "rain" || kind === "storm")) {
        sfx.setRainEnabled(true);
      } else {
        sfx.setRainEnabled(false);
      }
      sfx.click();
    });

    this.root.querySelector("#cc-wa-mute")?.addEventListener("click", () => {
      sfx.unlock();
      const muted = store.toggleMute();
      sfx.setMuted(muted);
      if (!muted) sfx.click();
    });

    // Weather pill & popover
    this.root.querySelector("#cc-weather-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      sfx.click();
      this.weatherPopoverOpen = !this.weatherPopoverOpen;
      this.renderWeatherControl(store.getState());
    });

    this.root.querySelector("#cc-weather-geo")?.addEventListener("click", async () => {
      if (this.weatherLocating) return;
      sfx.unlock();
      sfx.click();
      this.weatherLocating = true;
      this.weatherNote = "";
      this.renderWeatherControl(store.getState());

      const res = await fetchLocalWeather();
      this.weatherLocating = false;

      if (res.ok) {
        store.setWeather(res.weather);
        this.syncWeatherAudio(res.weather.kind);
        this.weatherNote = "";
        sfx.pop();
      } else {
        this.weatherNote = "location blocked — pick one below";
        sfx.bad();
      }
      this.renderWeatherControl(store.getState());
    });

    this.root.querySelectorAll<HTMLButtonElement>("[data-set-weather]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.unlock();
        const kind = btn.dataset.setWeather as WeatherKind;
        if (!kind) return;
        this.weatherNote = "";
        store.setWeather({ kind, source: "manual" });
        this.syncWeatherAudio(kind);
        sfx.click();
      });
    });

    this.root.querySelector("#cc-weather-random")?.addEventListener("click", () => {
      sfx.unlock();
      this.weatherNote = "";
      store.randomizeWeather();
      this.syncWeatherAudio(store.getState().weather.kind);
      sfx.click();
    });

    this.handleDocumentClick = (e: MouseEvent) => {
      if (!this.weatherPopoverOpen) return;
      const wrap = this.root.querySelector("#cc-weather-wrap");
      if (wrap && e.target instanceof Node && !wrap.contains(e.target)) {
        this.weatherPopoverOpen = false;
        this.renderWeatherControl(store.getState());
      }
    };
    document.addEventListener("click", this.handleDocumentClick);

    // Modal triggers
    this.root.querySelectorAll<HTMLButtonElement>("[data-open-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const kind = btn.dataset.openModal as ModalKind;
        if (kind) this.openModal(kind);
      });
    });

    // Profile footer trigger
    this.root.querySelector("#cc-profile-foot")?.addEventListener("click", () => {
      sfx.click();
      this.openModal("profile");
    });

    // Stage Decorate toggle (only visible in Attic Studio)
    this.root.querySelector("#cc-stage-decorate")?.addEventListener("click", () => {
      sfx.click();
      this.toggleDecorateMode();
    });

    // Quick thought dropdown
    const safeSel = this.root.querySelector<HTMLSelectElement>("#cc-safe-phrase");
    safeSel?.addEventListener("change", () => {
      const val = safeSel.value;
      if (val) {
        this.world?.say(val);
        safeSel.value = "";
      }
    });

    // Free-text thought input
    const thoughtForm = this.root.querySelector<HTMLFormElement>("#cc-thought-form");
    const thoughtInput = this.root.querySelector<HTMLInputElement>("#cc-thought-input");
    thoughtForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!thoughtInput) return;
      const text = thoughtInput.value.trim();
      if (!text) return;
      this.world?.say(text);
      thoughtInput.value = "";
    });

    // Jump button
    this.root.querySelector("#cc-jump-btn")?.addEventListener("click", () => {
      sfx.pop();
      this.world?.triggerCritterJump();
    });

    // Emote buttons
    this.root.querySelectorAll<HTMLButtonElement>("[data-emote-icon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const icon = btn.dataset.emoteIcon;
        if (icon) this.world?.emote(icon);
      });
    });

    // Modal close
    this.root.querySelector("#cc-modal-close")?.addEventListener("click", () => {
      sfx.click();
      this.closeModal();
    });

    const backdrop = this.root.querySelector("#cc-modal-backdrop");
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.weatherPopoverOpen) {
          this.weatherPopoverOpen = false;
          this.renderWeatherControl(store.getState());
          return;
        }
        if (this.activeModal) {
          this.closeModal();
        }
      }
    });
  }

  // =========================================================================
  // DYNAMIC PANELS
  // =========================================================================

  private renderDynamicPanels(): void {
    const state = store.getState();
    const active = store.getActiveCritter();
    const room = ROOMS[state.currentRoom] ?? ROOMS.den;
    const track = MIX_TRACKS[state.currentTrack] ?? MIX_TRACKS[0];

    // GP
    const gpEl = this.root.querySelector("#cc-gp-val");
    if (gpEl) gpEl.textContent = String(state.gp);

    // Winamp
    const winamp = this.root.querySelector("#cc-winamp");
    const waTrack = this.root.querySelector("#cc-wa-track");
    const waPlay = this.root.querySelector("#cc-wa-play");
    const waRain = this.root.querySelector("#cc-wa-rain");
    const waMute = this.root.querySelector("#cc-wa-mute");

    winamp?.classList.toggle("is-playing", state.bgmEnabled && !state.muted);
    if (waTrack) waTrack.textContent = track.title;
    if (waPlay) {
      waPlay.classList.toggle("is-active", state.bgmEnabled);
      waPlay.innerHTML = state.bgmEnabled ? iconSvg("stop") : iconSvg("play");
    }
    waRain?.classList.toggle("is-active", state.rainEnabled);
    if (waMute) {
      waMute.classList.toggle("is-active", state.muted);
      waMute.innerHTML = state.muted ? iconSvg("volumeOff") : iconSvg("volume");
    }

    // Minimal stage bar
    const roomTitle = this.root.querySelector("#cc-room-title");
    if (roomTitle) roomTitle.textContent = room.name;

    const decBtn = this.root.querySelector("#cc-stage-decorate");
    if (decBtn) {
      decBtn.classList.toggle("is-hidden", state.currentRoom !== "den");
      decBtn.classList.toggle("is-active", this.decorateMode && state.currentRoom === "den");
    }

    this.renderWeatherControl(state);
    this.renderCritterPanel(active);
    this.renderSquadPanel(state, active);
    this.renderProfileFooter(state);
    this.renderDecorateBar(state);
  }

  private renderWeatherControl(state: GameState): void {
    const w = state.weather;
    applyWeatherTheme(w.kind);

    const pill = this.root.querySelector<HTMLButtonElement>("#cc-weather-btn");
    const pop = this.root.querySelector<HTMLElement>("#cc-weather-popover");
    const geoBtn = this.root.querySelector<HTMLButtonElement>("#cc-weather-geo");
    const noteEl = this.root.querySelector<HTMLElement>("#cc-weather-note");

    if (pill) {
      const label = getWeatherShortLabel(w.kind);
      const tempHtml =
        w.source === "geo" && typeof w.tempC === "number"
          ? `<span class="cc-weather-temp">${w.tempC}°C</span>`
          : "";
      pill.innerHTML = `${iconSvg(getWeatherIconName(w.kind))}<span>${escapeHtml(label)}</span>${tempHtml}`;
      pill.classList.toggle("is-open", this.weatherPopoverOpen);
      pill.setAttribute("aria-expanded", String(this.weatherPopoverOpen));
    }

    if (pop) {
      pop.classList.toggle("is-hidden", !this.weatherPopoverOpen);
      pop.querySelectorAll<HTMLButtonElement>("[data-set-weather]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.setWeather === w.kind);
      });
    }

    if (geoBtn) {
      geoBtn.disabled = this.weatherLocating;
      geoBtn.innerHTML = `${iconSvg("locate")}<span>${
        this.weatherLocating ? "locating..." : "Use my location"
      }</span>`;
    }

    if (noteEl) {
      noteEl.textContent = this.weatherNote;
      noteEl.classList.toggle("is-hidden", !this.weatherNote);
    }
  }

  private renderCritterPanel(critter: Critter | null): void {
    const el = this.root.querySelector("#cc-critter-panel");
    if (!el) return;

    if (!critter) {
      el.innerHTML = `
        <div class="cc-empty">
          No creature yet.
          <div style="margin-top:8px;">
            <button type="button" class="cc-btn is-primary" id="cc-adopt-empty-btn">Adopt</button>
          </div>
        </div>
      `;
      el.querySelector("#cc-adopt-empty-btn")?.addEventListener("click", () => {
        sfx.click();
        this.openModal("adopt");
      });
      return;
    }

    const sp = SPECIES[critter.species] ?? SPECIES.pebblin;
    const xpNeeded = critter.level * 100;
    const xpPct = Math.min(100, Math.round((critter.xp / xpNeeded) * 100));
    const moodText = getCritterMoodStatus(critter);
    const hunger = Math.round(critter.hunger);
    const mood = Math.round(critter.happiness);
    const energy = Math.round(critter.energy);

    el.innerHTML = `
      <div class="cc-polaroid-wrap">
        <div class="cc-polaroid">
          <div class="cc-polaroid-photo">
            <canvas
              class="cc-polaroid-canvas"
              id="cc-polaroid-canvas"
              width="160"
              height="160"
              aria-label="${escapeHtml(critter.name)}"
            ></canvas>
            <span class="cc-polaroid-mood">${escapeHtml(moodText)}</span>
          </div>
          <div class="cc-polaroid-caption">
            <span class="cc-polaroid-name" style="color:${escapeHtml(critter.badgeColor || "#1c1822")};">${escapeHtml(critter.name)}</span>
            <span class="cc-polaroid-meta">${escapeHtml(sp.id)} · lv.${critter.level}</span>
          </div>
          <div class="cc-xp-bar" title="XP ${critter.xp} / ${xpNeeded}">
            <div class="cc-xp-fill" style="width:${xpPct}%"></div>
          </div>
        </div>
      </div>

      <div class="cc-stat-bars" style="margin-top:11px;">
        <div class="cc-stat-row" title="Hunger: ${hunger}%">
          ${iconSvg("coffee")}
          <div class="cc-meter-track"><div class="cc-meter-fill is-hunger" style="width:${hunger}%"></div></div>
        </div>
        <div class="cc-stat-row" title="Mood: ${mood}%">
          ${iconSvg("heart")}
          <div class="cc-meter-track"><div class="cc-meter-fill is-mood" style="width:${mood}%"></div></div>
        </div>
        <div class="cc-stat-row" title="Energy: ${energy}%">
          ${iconSvg("moon")}
          <div class="cc-meter-track"><div class="cc-meter-fill is-energy" style="width:${energy}%"></div></div>
        </div>
      </div>

      <div class="cc-care-row" style="margin-top:10px;">
        <button type="button" class="cc-care-btn" id="cc-act-pet">Pet</button>
        <button type="button" class="cc-care-btn" id="cc-act-feed">Feed</button>
        <button type="button" class="cc-care-btn" id="cc-act-nap">Nap</button>
      </div>
    `;

    const polaroidCanvas = el.querySelector<HTMLCanvasElement>("#cc-polaroid-canvas");
    if (polaroidCanvas) {
      renderCritterPreview(polaroidCanvas, {
        species: critter.species,
        paintBrush: critter.paintBrush,
        hat: critter.equippedHat,
        eyewear: critter.equippedEyewear,
        neck: critter.equippedNeck,
      });
    }

    el.querySelector("#cc-act-pet")?.addEventListener("click", () => {
      const res = store.petActiveCritter();
      if (res.ok) {
        sfx.pet();
        this.world?.emote("💔");
        this.world?.triggerCritterJump();
      }
    });

    el.querySelector("#cc-act-feed")?.addEventListener("click", () => {
      const inv = store.getState().inventory;
      const firstFood = SHOP_ITEMS.find(
        (it) => it.category === "food" && (inv[it.id] ?? 0) > 0
      );
      if (firstFood) {
        const res = store.feedActiveCritter(firstFood.id);
        if (res.ok) {
          sfx.feed();
          this.world?.triggerCritterJump();
        }
      } else {
        sfx.click();
        this.bagTab = "food";
        this.openModal("bag");
      }
    });

    el.querySelector("#cc-act-nap")?.addEventListener("click", () => {
      const res = store.napActiveCritter();
      if (res.ok) sfx.pet();
    });
  }

  private renderSquadPanel(state: GameState, active: Critter | null): void {
    const el = this.root.querySelector("#cc-squad-panel");
    if (!el) return;

    const dotsHtml = state.critters
      .map((c) => {
        const sp = SPECIES[c.species] ?? SPECIES.pebblin;
        const brush = PAINT_BRUSHES[c.paintBrush] ?? PAINT_BRUSHES.classic;
        const isCurrent = active?.id === c.id;
        return `
          <button
            type="button"
            class="cc-squad-dot ${isCurrent ? "is-active" : ""}"
            data-switch-critter="${escapeHtml(c.id)}"
            title="${escapeHtml(c.name)} (${escapeHtml(sp.name)})"
          >
            <img src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(c.name)}" style="filter:${escapeHtml(brush.cssFilter)};" />
          </button>
        `;
      })
      .join("");

    const addBtnHtml =
      state.critters.length < 6
        ? `<button type="button" class="cc-squad-dot cc-squad-add" id="cc-squad-adopt-btn" title="Adopt creature">+</button>`
        : "";

    el.innerHTML = `${dotsHtml}${addBtnHtml}`;

    el.querySelectorAll<HTMLButtonElement>("[data-switch-critter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.switchCritter;
        if (id && id !== store.getState().activeCritterId) {
          sfx.click();
          store.setActiveCritter(id);
          this.world?.triggerCritterJump();
        }
      });
    });

    el.querySelector("#cc-squad-adopt-btn")?.addEventListener("click", () => {
      sfx.click();
      this.openModal("adopt");
    });
  }

  private renderProfileFooter(state: GameState): void {
    const el = this.root.querySelector("#cc-profile-foot");
    if (!el) return;
    const p = state.profile;
    el.innerHTML = `
      <span class="cc-profile-foot-text"><strong>@${escapeHtml(p.handle)}</strong> · ${escapeHtml(p.mood)}</span>
      ${iconSvg("pen")}
    `;
  }

  private renderDecorateBar(state: GameState): void {
    const bar = this.root.querySelector("#cc-decorate-bar");
    if (!bar) return;

    const show = this.decorateMode && state.currentRoom === "den";
    bar.classList.toggle("is-hidden", !show);
    if (!show) return;

    const ownedFurniture = SHOP_ITEMS.filter(
      (it) => it.category === "furniture" && (state.inventory[it.id] ?? 0) > 0
    );

    const chipsHtml =
      ownedFurniture.length > 0
        ? ownedFurniture
            .map((it) => {
              const qty = state.inventory[it.id] ?? 0;
              const selected = this.selectedFurnitureId === it.id;
              return `
                <button
                  type="button"
                  class="cc-dec-chip ${selected ? "is-selected" : ""}"
                  data-dec-item="${escapeHtml(it.id)}"
                >
                  ${escapeHtml(it.name)} (×${qty})
                </button>
              `;
            })
            .join("")
        : `<span class="cc-decorate-hint">No boxed items. Pick up gear at Barnaby's or right-click placed items to pack.</span>`;

    bar.innerHTML = `
      <div class="cc-decorate-head">
        <span class="cc-decorate-title">${iconSvg("pin")} Attic Decorator</span>
        <span class="cc-decorate-hint">Click to place · Drag to move · Right-click to pack</span>
        <button type="button" class="cc-btn is-primary" id="cc-dec-done-btn">Done</button>
      </div>
      <div class="cc-decorate-items">${chipsHtml}</div>
    `;

    bar.querySelectorAll<HTMLButtonElement>("[data-dec-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const id = btn.dataset.decItem ?? null;
        this.selectedFurnitureId = this.selectedFurnitureId === id ? null : id;
        this.world?.setSelectedFurnitureItem(this.selectedFurnitureId);
        this.renderDecorateBar(store.getState());
      });
    });

    bar.querySelector("#cc-dec-done-btn")?.addEventListener("click", () => {
      sfx.click();
      this.toggleDecorateMode(false);
    });
  }

  private toggleDecorateMode(force?: boolean): void {
    const next = force !== undefined ? force : !this.decorateMode;
    this.decorateMode = next && store.getState().currentRoom === "den";
    if (!this.decorateMode) {
      this.selectedFurnitureId = null;
    }
    this.world?.setDecorateMode(this.decorateMode, this.selectedFurnitureId);
    this.renderDynamicPanels();
  }

  // =========================================================================
  // MODAL LIFECYCLE
  // =========================================================================

  private openModal(kind: ModalKind, options?: OpenModalOptions): void {
    if (!kind) {
      this.closeModal();
      return;
    }

    this.teardownModalResources();
    this.activeModal = kind;

    if (kind === "shop") {
      const targetShop = options?.shopId ?? this.activeShopId;
      this.activeShopId = targetShop;
      this.tryOnItemId = null;
      const cfg = SHOP_CONFIG[targetShop];
      this.shopTab =
        options?.shopTab && cfg.tabs.some((t) => t.id === options.shopTab)
          ? options.shopTab
          : cfg.tabs[0].id;
      this.shopQuoteIdx = (this.shopQuoteIdx + 1) % cfg.quotes.length;
    } else if (kind === "profile") {
      const p = store.getState().profile;
      this.profileDraftHandle = p.handle;
      this.profileDraftMood = p.mood;
      this.profileDraftBand = p.favoriteBand;
      this.profileDraftBio = p.bio;
    } else if (kind === "adopt") {
      this.adoptName = "";
    }

    const backdrop = this.root.querySelector("#cc-modal-backdrop");
    const box = this.root.querySelector("#cc-modal-box");
    backdrop?.classList.remove("is-hidden");
    box?.classList.toggle(
      "is-wide",
      kind === "adopt" || kind === "sketch" || kind === "shop" || kind === "bag"
    );

    this.renderModalContent();
  }

  private closeModal(): void {
    if (this.activeModal === "adopt" && store.getState().critters.length === 0) {
      return;
    }
    this.teardownModalResources();
    this.activeModal = null;
    this.tryOnItemId = null;
    this.root.querySelector("#cc-modal-backdrop")?.classList.add("is-hidden");
  }

  private teardownModalResources(): void {
    if (this.minigameHost) {
      this.minigameHost.stop();
      this.minigameHost = null;
    }
    if (this.sketchpad) {
      this.sketchpad.destroy();
      this.sketchpad = null;
    }
  }

  private renderModalContent(): void {
    const titleEl = this.root.querySelector("#cc-modal-title");
    const bodyEl = this.root.querySelector<HTMLElement>("#cc-modal-body");
    const closeBtn = this.root.querySelector<HTMLButtonElement>("#cc-modal-close");
    if (!titleEl || !bodyEl) return;

    const mustAdopt =
      this.activeModal === "adopt" && store.getState().critters.length === 0;
    if (closeBtn) {
      closeBtn.style.visibility = mustAdopt ? "hidden" : "visible";
    }

    switch (this.activeModal) {
      case "adopt":
        titleEl.innerHTML = `${iconSvg("star")} Adopt a Creature`;
        this.renderAdoptModal(bodyEl);
        break;
      case "sketch":
        titleEl.innerHTML = `${iconSvg("sketchbook")} Sketchpad`;
        this.renderSketchModal(bodyEl);
        break;
      case "bag":
        titleEl.innerHTML = `${iconSvg("bag")} Bag &amp; Wardrobe`;
        this.renderWardrobeModal(bodyEl);
        break;
      case "shop": {
        const cfg = SHOP_CONFIG[this.activeShopId];
        titleEl.innerHTML = `${iconSvg(this.activeShopId === "thrift" ? "brush" : "shop")} ${escapeHtml(cfg.title)}`;
        this.renderShopModal(bodyEl);
        break;
      }
      case "profile":
        titleEl.innerHTML = `${iconSvg("profile")} Profile`;
        this.renderProfileModal(bodyEl);
        break;
      case "map":
        titleEl.innerHTML = `${iconSvg("map")} Town Map`;
        this.renderMapModal(bodyEl);
        break;
      case "stamps":
        titleEl.innerHTML = `${iconSvg("stamp")} Stamps`;
        this.renderStampsModal(bodyEl);
        break;
      case "arcade":
        titleEl.innerHTML = `${iconSvg("arcade")} TRIC Arcade`;
        this.renderArcadeModal(bodyEl);
        break;
      default:
        break;
    }
  }

  // =========================================================================
  // 1. ADOPTION CENTER (8 SPECIES)
  // =========================================================================

  private renderAdoptModal(body: HTMLElement): void {
    const selected = SPECIES[this.adoptSpecies] ?? SPECIES_LIST[0];
    const favItem = ITEMS_BY_ID[selected.favoriteFood];

    const cardsHtml = SPECIES_LIST.map(
      (sp) => `
        <button
          type="button"
          class="cc-species-card ${sp.id === selected.id ? "is-selected" : ""}"
          data-pick-species="${sp.id}"
        >
          <img src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(sp.name)}" />
          <div class="cc-species-name">${escapeHtml(sp.name)}</div>
        </button>
      `
    ).join("");

    const swatchesHtml = BADGE_COLORS.map(
      (hex) => `
        <button
          type="button"
          class="cc-swatch ${hex === this.adoptBadgeColor ? "is-selected" : ""}"
          style="background:${hex};"
          data-pick-badge="${hex}"
          aria-label="Nameplate ink ${hex}"
        ></button>
      `
    ).join("");

    body.innerHTML = `
      <div class="cc-species-grid">${cardsHtml}</div>

      <div class="cc-adopt-detail">
        <div>
          <div style="font-family:var(--font-zine);font-size:15px;color:var(--cream);">
            ${escapeHtml(selected.name)} · <span style="color:var(--ochre);">${escapeHtml(selected.title)}</span>
          </div>
          <div class="cc-adopt-quote">"${escapeHtml(selected.signatureQuote)}"</div>
          <p class="cc-adopt-desc">${escapeHtml(selected.description)}</p>
          <div class="cc-adopt-meta">
            Favorite: ${escapeHtml(favItem?.name ?? selected.favoriteFood)}
          </div>
        </div>

        <div>
          <div class="cc-form-group">
            <label class="cc-form-label" for="cc-adopt-name">Name</label>
            <div class="cc-name-row">
              <input
                type="text"
                id="cc-adopt-name"
                class="cc-input"
                maxlength="18"
                value="${escapeHtml(this.adoptName)}"
                placeholder="${escapeHtml(selected.name)}"
              />
              <button type="button" class="cc-btn" id="cc-rand-name-btn">Random</button>
            </div>
          </div>

          <div class="cc-form-group">
            <span class="cc-form-label">Ink Tint</span>
            <div class="cc-swatches">${swatchesHtml}</div>
          </div>

          <button type="button" class="cc-btn is-primary" id="cc-confirm-adopt-btn" style="width:100%;">
            Adopt ${escapeHtml(this.adoptName.trim() || selected.name)}
          </button>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-pick-species]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        this.adoptSpecies = btn.dataset.pickSpecies as SpeciesId;
        this.renderAdoptModal(body);
      });
    });

    const nameInput = body.querySelector<HTMLInputElement>("#cc-adopt-name");
    const confirmBtn = body.querySelector<HTMLButtonElement>("#cc-confirm-adopt-btn");
    nameInput?.addEventListener("input", () => {
      this.adoptName = nameInput.value;
      if (confirmBtn) {
        confirmBtn.textContent = `Adopt ${this.adoptName.trim() || selected.name}`;
      }
    });

    body.querySelector("#cc-rand-name-btn")?.addEventListener("click", () => {
      sfx.click();
      const pick = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
      this.adoptName = pick;
      if (nameInput) nameInput.value = pick;
      if (confirmBtn) confirmBtn.textContent = `Adopt ${pick}`;
    });

    body.querySelectorAll<HTMLButtonElement>("[data-pick-badge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        this.adoptBadgeColor = btn.dataset.pickBadge || BADGE_COLORS[0];
        this.renderAdoptModal(body);
      });
    });

    confirmBtn?.addEventListener("click", () => {
      const created = store.adoptCritter(
        this.adoptName.trim() || selected.name,
        this.adoptSpecies,
        this.adoptBadgeColor
      );
      if (created) {
        sfx.stamp();
        this.adoptName = "";
        this.closeModal();
        this.world?.triggerCritterJump();
      }
    });
  }

  // =========================================================================
  // 2. ZINE SKETCHPAD + GALLERY
  // =========================================================================

  private renderSketchModal(body: HTMLElement): void {
    const tools: { id: SketchTool; label: string }[] = [
      { id: "charcoal", label: "Charcoal" },
      { id: "sharpie", label: "Sharpie" },
      { id: "ink", label: "Ink" },
      { id: "whiteout", label: "White-Out" },
    ];

    const toolsHtml = tools
      .map(
        (t) => `
        <button type="button" class="cc-sketch-tool-btn ${this.sketchTool === t.id ? "is-active" : ""}" data-sketch-tool="${t.id}">
          ${escapeHtml(t.label)}
        </button>
      `
      )
      .join("");

    const swatchesHtml = SKETCH_SWATCHES.map(
      (hex) => `
        <button
          type="button"
          class="cc-swatch ${this.sketchColor === hex ? "is-selected" : ""}"
          style="background:${hex};"
          data-sketch-color="${hex}"
          aria-label="Color ${hex}"
        ></button>
      `
    ).join("");

    body.innerHTML = `
      <div class="cc-sketch-layout">
        <div class="cc-sketch-canvas-wrap">
          <canvas id="zine-sketch-canvas" width="420" height="320"></canvas>
        </div>

        <div class="cc-sketch-tools">
          <div class="cc-form-group" style="margin-bottom:0;">
            <span class="cc-form-label">Tool</span>
            <div class="cc-tool-grid">${toolsHtml}</div>
          </div>

          <div class="cc-form-group" style="margin-bottom:0;">
            <span class="cc-form-label">Ink</span>
            <div class="cc-swatches">${swatchesHtml}</div>
          </div>

          <div class="cc-form-group" style="margin-bottom:0;">
            <label class="cc-form-label" for="cc-sketch-size">Size · <span id="cc-sketch-size-val">${this.sketchSize}px</span></label>
            <input type="range" id="cc-sketch-size" min="1" max="16" value="${this.sketchSize}" />
          </div>

          <div style="display:flex;gap:6px;">
            <button type="button" class="cc-btn" id="cc-sketch-undo" style="flex:1;">Undo</button>
            <button type="button" class="cc-btn" id="cc-sketch-clear" style="flex:1;">Clear</button>
          </div>

          <div class="cc-form-group" style="margin-bottom:0;">
            <label class="cc-form-label" for="cc-sketch-title">Title</label>
            <input
              type="text"
              id="cc-sketch-title"
              class="cc-input"
              maxlength="32"
              value="${escapeHtml(this.sketchTitle)}"
              placeholder="2am rain study"
            />
          </div>

          <button type="button" class="cc-btn is-primary" id="cc-sketch-save">
            ${iconSvg("pin")} Save &amp; Pin (+20 GP)
          </button>
        </div>
      </div>

      <div class="cc-sketch-gallery" id="cc-sketch-gallery"></div>
    `;

    const canvas = body.querySelector<HTMLCanvasElement>("#zine-sketch-canvas");
    if (canvas) {
      this.sketchpad = new ZineSketchpad(canvas);
      this.sketchpad.setTool(this.sketchTool);
      this.sketchpad.setColor(this.sketchColor);
      this.sketchpad.setSize(this.sketchSize);
    }

    body.querySelectorAll<HTMLButtonElement>("[data-sketch-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const tool = btn.dataset.sketchTool as SketchTool;
        this.sketchTool = tool;
        if (tool === "sharpie") this.sketchColor = "#b8324a";
        else if (tool === "charcoal" || tool === "ink") this.sketchColor = "#1c1822";
        this.sketchpad?.setTool(tool);
        if (tool !== "whiteout") this.sketchpad?.setColor(this.sketchColor);

        body.querySelectorAll("[data-sketch-tool]").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        body.querySelectorAll<HTMLButtonElement>("[data-sketch-color]").forEach((s) =>
          s.classList.toggle("is-selected", s.dataset.sketchColor === this.sketchColor)
        );
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-sketch-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const hex = btn.dataset.sketchColor || SKETCH_SWATCHES[0];
        this.sketchColor = hex;
        this.sketchpad?.setColor(hex);
        body.querySelectorAll("[data-sketch-color]").forEach((b) =>
          b.classList.toggle("is-selected", b === btn)
        );
      });
    });

    const sizeInput = body.querySelector<HTMLInputElement>("#cc-sketch-size");
    const sizeVal = body.querySelector("#cc-sketch-size-val");
    sizeInput?.addEventListener("input", () => {
      const sz = Number(sizeInput.value) || 5;
      this.sketchSize = sz;
      if (sizeVal) sizeVal.textContent = `${sz}px`;
      this.sketchpad?.setSize(sz);
    });

    body.querySelector("#cc-sketch-undo")?.addEventListener("click", () => {
      sfx.click();
      this.sketchpad?.undo();
    });

    body.querySelector("#cc-sketch-clear")?.addEventListener("click", () => {
      sfx.click();
      this.sketchpad?.clear();
    });

    const titleInput = body.querySelector<HTMLInputElement>("#cc-sketch-title");
    titleInput?.addEventListener("input", () => {
      this.sketchTitle = titleInput.value;
    });

    body.querySelector("#cc-sketch-save")?.addEventListener("click", () => {
      if (!this.sketchpad) return;
      const dataUrl = this.sketchpad.exportDataUrl();
      const title = this.sketchTitle.trim() || "Untitled";
      const saved = store.saveSketch(title, dataUrl);
      if (saved) {
        sfx.shutter();
        this.sketchTitle = "";
        if (titleInput) titleInput.value = "";
        this.renderSketchGalleryOnly();
      }
    });

    this.renderSketchGalleryOnly();
  }

  private renderSketchGalleryOnly(): void {
    const gallery = this.root.querySelector("#cc-sketch-gallery");
    if (!gallery) return;
    const state = store.getState();

    if (state.sketches.length === 0) {
      gallery.innerHTML = `
        <div class="cc-section-head"><span>Gallery (0)</span></div>
        <div class="cc-empty">No saved sketches yet.</div>
      `;
      return;
    }

    const thumbsHtml = state.sketches
      .map((sk) => {
        const isPinned = state.activeSketchId === sk.id;
        return `
          <div class="cc-zine-thumb ${isPinned ? "is-pinned" : ""}">
            <img src="${escapeHtml(sk.dataUrl)}" alt="${escapeHtml(sk.title)}" />
            <div class="cc-zine-thumb-title">${escapeHtml(sk.title)}</div>
            <div class="cc-zine-thumb-actions">
              <button type="button" class="cc-zine-mini-btn ${isPinned ? "is-pin" : ""}" data-pin-sketch="${escapeHtml(sk.id)}">
                ${isPinned ? "Pinned" : "Pin"}
              </button>
              <button type="button" class="cc-zine-mini-btn is-del" data-del-sketch="${escapeHtml(sk.id)}" title="Delete">
                ${iconSvg("trash")}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    gallery.innerHTML = `
      <div class="cc-section-head">
        <span>Gallery (${state.sketches.length} / 12)</span>
      </div>
      <div class="cc-gallery-grid">${thumbsHtml}</div>
    `;

    gallery.querySelectorAll<HTMLButtonElement>("[data-pin-sketch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const id = btn.dataset.pinSketch ?? null;
        const current = store.getState().activeSketchId;
        store.setActiveSketch(current === id ? null : id);
      });
    });

    gallery.querySelectorAll<HTMLButtonElement>("[data-del-sketch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const id = btn.dataset.delSketch;
        if (id) store.deleteSketch(id);
      });
    });
  }

  // =========================================================================
  // 3. BAG, WARDROBE & PAINT BRUSHES
  // =========================================================================

  private renderWardrobeModal(body: HTMLElement): void {
    const state = store.getState();
    const active = store.getActiveCritter();

    const tabs: { id: BagTab; label: string }[] = [
      { id: "wearables", label: "Wardrobe" },
      { id: "brushes", label: "Paint Brushes" },
      { id: "food", label: "Snacks" },
      { id: "furniture", label: "Studio" },
    ];

    const tabsHtml = tabs
      .map(
        (t) => `
        <button type="button" class="cc-tab ${this.bagTab === t.id ? "is-active" : ""}" data-bag-tab="${t.id}">
          ${escapeHtml(t.label)}
        </button>
      `
      )
      .join("");

    let contentHtml = "";

    if (this.bagTab === "wearables") {
      const slots: { slot: WearableSlot; label: string; equipped: string | null }[] = [
        { slot: "hat", label: "Head", equipped: active?.equippedHat ?? null },
        { slot: "eyewear", label: "Face", equipped: active?.equippedEyewear ?? null },
        { slot: "neck", label: "Neck / Back", equipped: active?.equippedNeck ?? null },
      ];

      contentHtml = slots
        .map((s) => {
          const owned = SHOP_ITEMS.filter(
            (it) => it.category === s.slot && state.ownedWearables.includes(it.id)
          );
          const cards =
            owned.length > 0
              ? owned
                  .map((it) => {
                    const isEq = s.equipped === it.id;
                    return `
                      <div class="cc-item-card ${isEq ? "is-equipped" : ""}">
                        <div>
                          <div class="cc-item-name">
                            ${it.color ? `<span class="cc-item-swatch" style="background:${escapeHtml(it.color)};"></span>` : ""}
                            ${escapeHtml(it.name)}
                          </div>
                          <p class="cc-item-desc" style="margin-top:3px;">${escapeHtml(it.description)}</p>
                        </div>
                        <button
                          type="button"
                          class="cc-btn ${isEq ? "is-ochre" : "is-primary"}"
                          data-equip-slot="${s.slot}"
                          data-equip-id="${isEq ? "" : escapeHtml(it.id)}"
                        >
                          ${isEq ? "Unequip" : "Wear"}
                        </button>
                      </div>
                    `;
                  })
                  .join("")
              : `<div class="cc-empty">None owned yet — visit Velvet &amp; Ink.</div>`;

          return `
            <div>
              <div class="cc-wardrobe-section-title">${escapeHtml(s.label)}</div>
              <div class="cc-item-grid">${cards}</div>
            </div>
          `;
        })
        .join("");
    } else if (this.bagTab === "brushes") {
      const sp = active ? SPECIES[active.species] : SPECIES.pebblin;
      const brushIds = Object.keys(PAINT_BRUSHES) as PaintBrushId[];
      const cards = brushIds
        .map((id) => {
          const b = PAINT_BRUSHES[id];
          const owned = state.ownedBrushes.includes(id);
          const isEquipped = active?.paintBrush === id;
          return `
            <div class="cc-item-card ${isEquipped ? "is-equipped" : ""}">
              <div class="cc-brush-preview">
                <img src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(b.name)}" style="filter:${escapeHtml(b.cssFilter)};" />
                <div>
                  <div class="cc-item-name">${escapeHtml(b.name)}</div>
                  <p class="cc-item-desc">${escapeHtml(b.description)}</p>
                </div>
              </div>
              ${
                owned
                  ? `<button type="button" class="cc-btn ${isEquipped ? "is-ochre" : "is-primary"}" data-apply-brush="${id}" ${isEquipped ? "disabled" : ""}>
                      ${isEquipped ? "Active" : "Apply"}
                    </button>`
                  : `<button type="button" class="cc-btn" data-goto-thrift-brush="1">Velvet &amp; Ink</button>`
              }
            </div>
          `;
        })
        .join("");
      contentHtml = `<div class="cc-item-grid">${cards}</div>`;
    } else if (this.bagTab === "food") {
      const foods = SHOP_ITEMS.filter(
        (it) => it.category === "food" && (state.inventory[it.id] ?? 0) > 0
      );
      if (foods.length === 0) {
        contentHtml = `
          <div class="cc-empty">
            No snacks in bag.
            <div style="margin-top:8px;">
              <button type="button" class="cc-btn is-primary" data-goto-vinyl-food="1">Barnaby's Counter</button>
            </div>
          </div>
        `;
      } else {
        contentHtml = `<div class="cc-item-grid">${foods
          .map((it) => {
            const qty = state.inventory[it.id] ?? 0;
            const isFav = active && SPECIES[active.species]?.favoriteFood === it.id;
            return `
              <div class="cc-item-card">
                <div>
                  <div class="cc-item-head">
                    <div class="cc-item-name">${escapeHtml(it.name)}</div>
                    <span class="cc-item-price">×${qty}</span>
                  </div>
                  <p class="cc-item-desc">${escapeHtml(it.description)}</p>
                  <div class="cc-item-stats">
                    Hunger +${it.hunger ?? 0} · Mood +${it.happiness ?? 0} · Energy +${it.energy ?? 0}${isFav ? " · Fav" : ""}
                  </div>
                </div>
                <button type="button" class="cc-btn is-primary" data-feed-item="${escapeHtml(it.id)}">
                  Feed ${escapeHtml(active?.name ?? "")}
                </button>
              </div>
            `;
          })
          .join("")}</div>`;
      }
    } else {
      const furn = SHOP_ITEMS.filter(
        (it) => it.category === "furniture" && (state.inventory[it.id] ?? 0) > 0
      );
      const list =
        furn.length > 0
          ? `<div class="cc-item-grid">${furn
              .map(
                (it) => `
              <div class="cc-item-card">
                <div>
                  <div class="cc-item-head">
                    <div class="cc-item-name">${escapeHtml(it.name)}</div>
                    <span class="cc-item-price">×${state.inventory[it.id] ?? 0}</span>
                  </div>
                  <p class="cc-item-desc">${escapeHtml(it.description)}</p>
                </div>
                <button type="button" class="cc-btn is-teal" data-place-in-den="${escapeHtml(it.id)}">
                  Place in Attic
                </button>
              </div>
            `
              )
              .join("")}</div>`
          : `<div class="cc-empty">No boxed items. Placed in Attic: ${state.denFurniture.length}.</div>`;

      contentHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">
            Placed in Attic: ${state.denFurniture.length}
          </span>
          <button type="button" class="cc-btn is-primary" id="cc-jump-decorate-btn">
            ${iconSvg("pin")} Decorate Attic
          </button>
        </div>
        ${list}
      `;
    }

    const showMirror = this.bagTab === "wearables" || this.bagTab === "brushes";

    let finalBodyHtml = contentHtml;
    if (showMirror) {
      const hatName = active?.equippedHat
        ? ITEMS_BY_ID[active.equippedHat]?.name ?? active.equippedHat
        : "none";
      const eyeName = active?.equippedEyewear
        ? ITEMS_BY_ID[active.equippedEyewear]?.name ?? active.equippedEyewear
        : "none";
      const neckName = active?.equippedNeck
        ? ITEMS_BY_ID[active.equippedNeck]?.name ?? active.equippedNeck
        : "none";
      const finishName = active
        ? PAINT_BRUSHES[active.paintBrush]?.name ?? active.paintBrush
        : "Classic";
      const hasAnyWearable = Boolean(
        active && (active.equippedHat || active.equippedEyewear || active.equippedNeck)
      );

      finalBodyHtml = `
        <div class="cc-dressup-layout">
          <div class="cc-mirror-col">
            <div class="cc-mirror-card">
              <div class="cc-mirror-stage">
                <canvas
                  class="cc-mirror-canvas"
                  id="cc-dressup-canvas"
                  width="190"
                  height="190"
                  aria-label="Live dress-up mirror"
                ></canvas>
              </div>
              <div class="cc-mirror-caption">
                <span class="cc-mirror-name">${escapeHtml(active?.name ?? "No creature")}</span>
                ${
                  hasAnyWearable
                    ? `<button type="button" class="cc-mirror-reset" id="cc-reset-outfit-btn">Reset outfit</button>`
                    : ""
                }
              </div>
              <div class="cc-slot-chips">
                <div class="cc-slot-chip" title="${escapeHtml(hatName)}">
                  <span class="cc-slot-chip-lbl">Head</span>
                  <span class="cc-slot-chip-val">${escapeHtml(hatName)}</span>
                </div>
                <div class="cc-slot-chip" title="${escapeHtml(eyeName)}">
                  <span class="cc-slot-chip-lbl">Face</span>
                  <span class="cc-slot-chip-val">${escapeHtml(eyeName)}</span>
                </div>
                <div class="cc-slot-chip" title="${escapeHtml(neckName)}">
                  <span class="cc-slot-chip-lbl">Neck</span>
                  <span class="cc-slot-chip-val">${escapeHtml(neckName)}</span>
                </div>
                <div class="cc-slot-chip" title="${escapeHtml(finishName)}">
                  <span class="cc-slot-chip-lbl">Finish</span>
                  <span class="cc-slot-chip-val">${escapeHtml(finishName)}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="cc-dressup-items">${contentHtml}</div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="cc-tabs">${tabsHtml}</div>
      ${finalBodyHtml}
    `;

    if (showMirror && active) {
      const mirrorCanvas = body.querySelector<HTMLCanvasElement>("#cc-dressup-canvas");
      if (mirrorCanvas) {
        renderCritterPreview(mirrorCanvas, {
          species: active.species,
          paintBrush: active.paintBrush,
          hat: active.equippedHat,
          eyewear: active.equippedEyewear,
          neck: active.equippedNeck,
        });
      }
    }

    body.querySelector("#cc-reset-outfit-btn")?.addEventListener("click", () => {
      store.equipWearable("hat", null);
      store.equipWearable("eyewear", null);
      store.equipWearable("neck", null);
      sfx.click();
    });

    body.querySelectorAll<HTMLButtonElement>("[data-bag-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        this.bagTab = btn.dataset.bagTab as BagTab;
        this.renderWardrobeModal(body);
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-equip-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slot = btn.dataset.equipSlot as WearableSlot;
        const id = btn.dataset.equipId || null;
        if (store.equipWearable(slot, id)) sfx.pop();
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-apply-brush]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const brushId = btn.dataset.applyBrush as PaintBrushId;
        if (store.applyPaintBrush(brushId).ok) sfx.stamp();
      });
    });

    body.querySelectorAll("[data-goto-thrift-brush]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.door();
        this.closeModal();
        this.world?.setRoom("thrift");
        this.openModal("shop", { shopId: "thrift", shopTab: "brush" });
      });
    });

    body.querySelectorAll("[data-goto-vinyl-food]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.door();
        this.closeModal();
        this.world?.setRoom("shop");
        this.openModal("shop", { shopId: "vinyl", shopTab: "food" });
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-feed-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.feedItem;
        if (!id) return;
        if (store.feedActiveCritter(id).ok) {
          sfx.feed();
          this.world?.triggerCritterJump();
        }
      });
    });

    body.querySelector("#cc-jump-decorate-btn")?.addEventListener("click", () => {
      sfx.door();
      this.closeModal();
      this.world?.setRoom("den");
      this.toggleDecorateMode(true);
    });

    body.querySelectorAll<HTMLButtonElement>("[data-place-in-den]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.placeInDen ?? null;
        sfx.door();
        this.closeModal();
        this.world?.setRoom("den");
        this.selectedFurnitureId = id;
        this.toggleDecorateMode(true);
        this.world?.setSelectedFurnitureItem(id);
      });
    });
  }

  // =========================================================================
  // 4. TWO TRAVERSABLE SHOPS (BARNABY'S VINYL & VELVET & INK THRIFT)
  // =========================================================================

  private renderShopModal(body: HTMLElement): void {
    const state = store.getState();
    const active = store.getActiveCritter();
    const cfg = SHOP_CONFIG[this.activeShopId];
    const isThrift = this.activeShopId === "thrift";
    const quote = cfg.quotes[this.shopQuoteIdx % cfg.quotes.length];
    const tryItem = isThrift && this.tryOnItemId ? ITEMS_BY_ID[this.tryOnItemId] ?? null : null;

    const tabsHtml = cfg.tabs
      .map(
        (t) => `
        <button type="button" class="cc-tab ${this.shopTab === t.id ? "is-active" : ""}" data-shop-tab="${t.id}">
          ${escapeHtml(t.label)}
        </button>
      `
      )
      .join("");

    const items = SHOP_ITEMS.filter((it) => it.category === this.shopTab);

    const cardsHtml = items
      .map((it) => {
        const isWearable =
          it.category === "hat" || it.category === "eyewear" || it.category === "neck";
        const isTryable = isThrift && (isWearable || it.category === "brush");
        const isPreviewing = isTryable && this.tryOnItemId === it.id;
        const alreadyOwned =
          (isWearable && state.ownedWearables.includes(it.id)) ||
          (it.category === "brush" &&
            it.brushId !== undefined &&
            state.ownedBrushes.includes(it.brushId));
        const qtyInBag = state.inventory[it.id] ?? 0;
        const canAfford = state.gp >= it.price;

        return `
          <div class="cc-item-card ${isPreviewing ? "is-previewing" : ""}" ${
            isTryable ? `data-preview-card="${escapeHtml(it.id)}"` : ""
          }>
            <div>
              <div class="cc-item-head">
                <div>
                  <div class="cc-item-name">
                    ${it.color ? `<span class="cc-item-swatch" style="background:${escapeHtml(it.color)};"></span>` : ""}
                    ${escapeHtml(it.name)}
                  </div>
                  ${qtyInBag > 0 ? `<div class="cc-item-cat">In bag: ${qtyInBag}</div>` : ""}
                </div>
                <span class="cc-item-price">${it.price} GP</span>
              </div>
              <p class="cc-item-desc" style="margin-top:4px;">${escapeHtml(it.description)}</p>
              ${
                it.category === "food"
                  ? `<div class="cc-item-stats" style="margin-top:4px;">Hunger +${it.hunger ?? 0} · Mood +${it.happiness ?? 0} · Energy +${it.energy ?? 0}</div>`
                  : ""
              }
            </div>
            <div class="cc-item-actions">
              ${
                isTryable
                  ? `<button type="button" class="cc-btn cc-try-btn ${isPreviewing ? "is-teal" : ""}" data-try-item="${escapeHtml(it.id)}">
                      ${isPreviewing ? "Trying" : "Try"}
                    </button>`
                  : ""
              }
              <button
                type="button"
                class="cc-btn ${alreadyOwned ? "" : "is-primary"}"
                data-buy-item="${escapeHtml(it.id)}"
                ${alreadyOwned || !canAfford ? "disabled" : ""}
              >
                ${alreadyOwned ? "Owned" : canAfford ? `Buy · ${it.price} GP` : `Need ${it.price - state.gp} GP`}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    const bannerHtml = `
      <div class="cc-shop-banner ${isThrift ? "is-thrift" : ""}">
        <img class="cc-shop-pic" src="${escapeHtml(cfg.avatar)}" alt="${escapeHtml(cfg.clerk)}" />
        <div style="flex:1;min-width:0;">
          <div class="cc-shop-clerk">${escapeHtml(cfg.clerk)}</div>
          <div class="cc-shop-quote">"${escapeHtml(quote)}"</div>
        </div>
        <div class="cc-gp-badge">${iconSvg("coin")} ${state.gp} GP</div>
      </div>
    `;

    const topHtml = isThrift
      ? `
        <div class="cc-thrift-top">
          ${bannerHtml}
          <div class="cc-tryon-card">
            <div class="cc-mirror-stage">
              <canvas
                class="cc-mirror-canvas is-tryon"
                id="cc-tryon-canvas"
                width="170"
                height="170"
                aria-label="Live try-on mirror"
              ></canvas>
            </div>
            <div class="cc-tryon-caption" title="${
              tryItem ? escapeHtml(`Trying on: ${tryItem.name}`) : "Current look"
            }">
              ${
                tryItem
                  ? `Trying on: ${escapeHtml(tryItem.name)}`
                  : `${escapeHtml(active?.name ?? "Creature")} · current`
              }
            </div>
            ${
              tryItem
                ? `<button type="button" class="cc-tryon-clear" id="cc-clear-tryon-btn">Clear preview</button>`
                : ""
            }
          </div>
        </div>
      `
      : bannerHtml;

    body.innerHTML = `
      ${topHtml}
      <div class="cc-tabs">${tabsHtml}</div>
      <div class="cc-item-grid">${cardsHtml}</div>
    `;

    if (isThrift && active) {
      const tryCanvas = body.querySelector<HTMLCanvasElement>("#cc-tryon-canvas");
      if (tryCanvas) {
        let previewHat = active.equippedHat;
        let previewEyewear = active.equippedEyewear;
        let previewNeck = active.equippedNeck;
        let previewBrush: PaintBrushId = active.paintBrush;

        if (tryItem) {
          if (tryItem.category === "hat") previewHat = tryItem.id;
          else if (tryItem.category === "eyewear") previewEyewear = tryItem.id;
          else if (tryItem.category === "neck") previewNeck = tryItem.id;
          else if (tryItem.category === "brush" && tryItem.brushId) {
            previewBrush = tryItem.brushId;
          }
        }

        renderCritterPreview(tryCanvas, {
          species: active.species,
          paintBrush: previewBrush,
          hat: previewHat,
          eyewear: previewEyewear,
          neck: previewNeck,
        });
      }
    }

    body.querySelectorAll<HTMLButtonElement>("[data-shop-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        this.shopTab = btn.dataset.shopTab as ItemCategory;
        this.renderShopModal(body);
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-try-item]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.tryItem ?? null;
        this.tryOnItemId = this.tryOnItemId === id ? null : id;
        sfx.pop();
        this.renderShopModal(body);
      });
    });

    body.querySelectorAll<HTMLElement>("[data-preview-card]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if ((e.target as HTMLElement | null)?.closest("button")) return;
        const id = card.dataset.previewCard ?? null;
        if (!id) return;
        this.tryOnItemId = this.tryOnItemId === id ? null : id;
        sfx.click();
        this.renderShopModal(body);
      });
    });

    body.querySelector("#cc-clear-tryon-btn")?.addEventListener("click", () => {
      sfx.click();
      this.tryOnItemId = null;
      this.renderShopModal(body);
    });

    body.querySelectorAll<HTMLButtonElement>("[data-buy-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.buyItem;
        if (!id) return;
        const res = store.buyItem(id);
        if (res.ok) sfx.coin();
        else sfx.bad();
      });
    });
  }

  // =========================================================================
  // 5. PROFILE EDITOR
  // =========================================================================

  private renderProfileModal(body: HTMLElement): void {
    const moodChipsHtml = MOOD_OPTIONS.map(
      (m) => `
        <button type="button" class="cc-mood-chip ${this.profileDraftMood === m ? "is-selected" : ""}" data-lj-mood="${escapeHtml(m)}">
          ${escapeHtml(m)}
        </button>
      `
    ).join("");

    body.innerHTML = `
      <form id="cc-profile-form">
        <div class="cc-form-group">
          <label class="cc-form-label" for="cc-lj-handle-in">Handle</label>
          <input
            type="text"
            id="cc-lj-handle-in"
            class="cc-input"
            maxlength="22"
            value="${escapeHtml(this.profileDraftHandle)}"
            placeholder="vinyl_rain03"
          />
        </div>

        <div class="cc-form-group">
          <span class="cc-form-label">Mood</span>
          <div class="cc-mood-grid">${moodChipsHtml}</div>
        </div>

        <div class="cc-form-group">
          <label class="cc-form-label" for="cc-lj-band-in">Spinning</label>
          <input
            type="text"
            id="cc-lj-band-in"
            class="cc-input"
            maxlength="40"
            value="${escapeHtml(this.profileDraftBand)}"
            placeholder="The Pier Signals"
          />
        </div>

        <div class="cc-form-group">
          <label class="cc-form-label" for="cc-lj-bio-in">Note</label>
          <textarea
            id="cc-lj-bio-in"
            class="cc-textarea"
            rows="2"
            maxlength="120"
            placeholder="drawing in the dark while side B spins."
          >${escapeHtml(this.profileDraftBio)}</textarea>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="cc-btn" id="cc-profile-cancel">Cancel</button>
          <button type="submit" class="cc-btn is-primary">Save</button>
        </div>
      </form>
    `;

    const handleIn = body.querySelector<HTMLInputElement>("#cc-lj-handle-in");
    const bandIn = body.querySelector<HTMLInputElement>("#cc-lj-band-in");
    const bioIn = body.querySelector<HTMLTextAreaElement>("#cc-lj-bio-in");

    handleIn?.addEventListener("input", () => {
      this.profileDraftHandle = handleIn.value;
    });
    bandIn?.addEventListener("input", () => {
      this.profileDraftBand = bandIn.value;
    });
    bioIn?.addEventListener("input", () => {
      this.profileDraftBio = bioIn.value;
    });

    body.querySelectorAll<HTMLButtonElement>("[data-lj-mood]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        this.profileDraftMood = btn.dataset.ljMood || MOOD_OPTIONS[0];
        body.querySelectorAll("[data-lj-mood]").forEach((b) =>
          b.classList.toggle("is-selected", b === btn)
        );
      });
    });

    body.querySelector("#cc-profile-cancel")?.addEventListener("click", () => {
      sfx.click();
      this.closeModal();
    });

    body.querySelector("#cc-profile-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      store.updateProfile({
        handle: this.profileDraftHandle.replace(/^@+/, "").trim() || "vinyl_rain03",
        mood: this.profileDraftMood,
        favoriteBand: this.profileDraftBand.trim() || "The Pier Signals",
        bio: this.profileDraftBio.trim() || "drawing in the dark while side B spins.",
      });
      sfx.pop();
      this.closeModal();
    });
  }

  // =========================================================================
  // 6. 7-LOCATION SKETCHBOOK MAP
  // =========================================================================

  private renderMapModal(body: HTMLElement): void {
    const current = store.getState().currentRoom;
    const pinsHtml = MAP_PINS.map(
      (pin) => `
        <button
          type="button"
          class="cc-map-pin ${current === pin.room ? "is-here" : ""}"
          style="left:${pin.left};top:${pin.top};"
          data-map-room="${pin.room}"
        >
          ${iconSvg(pin.icon)}
          <span>${escapeHtml(pin.label)}</span>
        </button>
      `
    ).join("");

    body.innerHTML = `
      <div class="cc-map-frame">
        <img class="cc-map-img" src="/creatures/assets/island-map.png" alt="Town Map" />
        ${pinsHtml}
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-map-room]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.mapRoom as RoomId;
        if (target) {
          sfx.door();
          this.world?.setRoom(target);
          this.closeModal();
        }
      });
    });
  }

  // =========================================================================
  // 7. STAMPS
  // =========================================================================

  private renderStampsModal(body: HTMLElement): void {
    const unlocked = new Set(store.getState().unlockedStamps);

    const cardsHtml = STAMPS.map((st) => {
      const isDone = unlocked.has(st.id);
      return `
        <div class="cc-stamp-card ${isDone ? "is-unlocked" : ""}">
          <div class="cc-stamp-seal">${iconSvg(getStampSvgName(st.id))}</div>
          <div>
            <div class="cc-stamp-name">${escapeHtml(st.name)}</div>
            <div class="cc-stamp-desc">${escapeHtml(st.description)}</div>
            <div class="cc-stamp-reward">${isDone ? "Inked" : `+${st.rewardGp} GP`}</div>
          </div>
        </div>
      `;
    }).join("");

    body.innerHTML = `
      <div class="cc-stamp-summary">
        <span>Collected</span>
        <strong>${unlocked.size} / ${STAMPS.length}</strong>
      </div>
      <div class="cc-stamp-grid">${cardsHtml}</div>
    `;
  }

  // =========================================================================
  // 8. TRIC ARCADE
  // =========================================================================

  private renderArcadeModal(body: HTMLElement): void {
    const scores = store.getState().stats.highScores;
    const currentMeta =
      MINIGAME_META.find((m) => m.id === this.activeMinigame) ?? MINIGAME_META[0];

    const tabsHtml = MINIGAME_META.map(
      (g) => `
        <button
          type="button"
          class="cc-arcade-tab ${g.id === this.activeMinigame ? "is-active" : ""}"
          data-arcade-game="${g.id}"
        >
          <span class="cc-arcade-tab-title">${iconSvg(g.icon)} ${escapeHtml(g.label)}</span>
          <span class="cc-arcade-tab-hs">Best: ${scores[g.id] ?? 0}</span>
        </button>
      `
    ).join("");

    body.innerHTML = `
      <div class="cc-arcade-tabs">${tabsHtml}</div>
      <div class="cc-arcade-screen">
        <canvas id="minigame-canvas" width="640" height="420"></canvas>
      </div>
      <div class="cc-arcade-footer">
        <span id="cc-arcade-desc">${escapeHtml(currentMeta.subtitle)}</span>
        <button type="button" class="cc-btn is-primary" id="cc-arcade-restart">Restart</button>
      </div>
    `;

    const canvas = body.querySelector<HTMLCanvasElement>("#minigame-canvas");
    if (canvas) {
      this.minigameHost = new MinigameHost(canvas, (_result: MinigameResult) => {
        const latest = store.getState().stats.highScores;
        body.querySelectorAll<HTMLButtonElement>("[data-arcade-game]").forEach((btn) => {
          const gid = btn.dataset.arcadeGame as MinigameId;
          const hs = btn.querySelector(".cc-arcade-tab-hs");
          if (hs && gid) hs.textContent = `Best: ${latest[gid] ?? 0}`;
        });
      });
      this.minigameHost.start(this.activeMinigame);
    }

    body.querySelectorAll<HTMLButtonElement>("[data-arcade-game]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const gid = btn.dataset.arcadeGame as MinigameId;
        if (!gid) return;
        this.activeMinigame = gid;
        body.querySelectorAll("[data-arcade-game]").forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        const meta = MINIGAME_META.find((m) => m.id === gid);
        const desc = body.querySelector("#cc-arcade-desc");
        if (desc && meta) desc.textContent = meta.subtitle;
        this.minigameHost?.start(gid);
      });
    });

    body.querySelector("#cc-arcade-restart")?.addEventListener("click", () => {
      sfx.click();
      this.minigameHost?.start(this.activeMinigame);
    });
  }

  // =========================================================================
  // TOASTS
  // =========================================================================

  private showToast(toast: ToastMessage): void {
    const stack = this.root.querySelector("#cc-toast-stack");
    if (!stack) return;

    const iconName: IconName =
      toast.kind === "stamp"
        ? "stamp"
        : toast.kind === "reward"
          ? "coin"
          : toast.kind === "warn"
            ? "skull"
            : "star";

    const node = document.createElement("div");
    node.className = `cc-toast is-${toast.kind}`;
    node.innerHTML = `
      <div class="cc-toast-ico">${iconSvg(iconName)}</div>
      <div>
        <div class="cc-toast-title">${escapeHtml(toast.title)}</div>
        <div class="cc-toast-body">${escapeHtml(toast.body)}</div>
      </div>
    `;

    stack.appendChild(node);
    while (stack.children.length > 4) {
      stack.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      node.remove();
    }, 4000);
  }

  public destroy(): void {
    this.teardownModalResources();
    this.world?.stop();
    this.unsubscribeStore?.();
    this.unsubscribeToast?.();
    if (this.handleDocumentClick) {
      document.removeEventListener("click", this.handleDocumentClick);
      this.handleDocumentClick = null;
    }
    if (this.needsInterval !== null) {
      window.clearInterval(this.needsInterval);
    }
  }
}

const mountEl =
  document.getElementById("creatures-app") ??
  document.getElementById("crittercove-app");
if (mountEl) {
  new CritterCoveUI(mountEl);
}
