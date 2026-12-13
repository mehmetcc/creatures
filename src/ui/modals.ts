import type {
  FieldNote,
  GameState,
  MinigameId,
  RoomId,
  ShopId,
  SpeciesId,
  ToastMessage,
} from "../types";
import type { SketchTool } from "../sketchpad";
import {
  ITEMS_BY_ID,
  MOOD_OPTIONS,
  SPECIES,
  SPECIES_LIST,
  STAMPS,
} from "../data";
import { escapeHtml, getStampSvgName, iconSvg, type IconName } from "./icons";
import type { ShopTabId } from "./shopWardrobeModals";

export {
  SHOP_CONFIG,
  buildShopModalHtml,
  buildWardrobeModalHtml,
  isTryOnShopTab,
  type BagTab,
  type ShopTabConfig,
  type ShopTabId,
  type WearableSlot,
} from "./shopWardrobeModals";

export type ModalKind =
  | "adopt"
  | "sketch"
  | "bag"
  | "shop"
  | "profile"
  | "map"
  | "stamps"
  | "arcade"
  | "photo"
  | null;

export interface OpenModalOptions {
  shopId?: ShopId;
  shopTab?: ShopTabId;
}

export const RANDOM_NAMES = [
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

export const BADGE_COLORS = [
  "#b8324a",
  "#3c8c99",
  "#d4a23e",
  "#7b68a6",
  "#6ea86b",
  "#c45d78",
  "#5a78a8",
  "#8c7a6b",
];

export const SKETCH_SWATCHES = [
  "#1c1822",
  "#b8324a",
  "#3c8c99",
  "#d4a23e",
  "#5c4d7d",
  "#4c7c52",
  "#f4eedf",
];

export const MAP_PINS: {
  room: RoomId;
  label: string;
  icon: IconName;
  left: string;
  top: string;
}[] = [
  { room: "den", label: "Attic Studio", icon: "sketchbook", left: "14%", top: "46%" },
  { room: "shop", label: "Barnaby's Vinyl", icon: "shop", left: "31%", top: "41%" },
  { room: "plaza", label: "Record Row", icon: "vinyl", left: "44%", top: "49%" },
  { room: "thrift", label: "Velvet & Ink", icon: "brush", left: "36%", top: "59%" },
  { room: "laundromat", label: "24h Laundromat", icon: "bag", left: "56%", top: "40%" },
  { room: "arcade", label: "TRIC Club", icon: "arcade", left: "68%", top: "47%" },
  { room: "overlook", label: "Water Tower", icon: "star", left: "53%", top: "19%" },
  { room: "drivein", label: "Starlight Drive-In", icon: "play", left: "80%", top: "21%" },
  { room: "cove", label: "Midnight Pier", icon: "moon", left: "61%", top: "76%" },
  { room: "greenhouse", label: "Conservatory", icon: "heart", left: "84%", top: "74%" },
];

export type MinigameVenue = "tric" | "pier" | "laundromat" | "overlook" | "drivein";

export interface MinigameMeta {
  id: MinigameId;
  label: string;
  subtitle: string;
  icon: IconName;
  venue: MinigameVenue;
}

export const MINIGAME_META: MinigameMeta[] = [
  {
    id: "berry-catch",
    label: "Vinyl Rescue",
    subtitle: "Catch falling 7-inch pressings, dodge static.",
    icon: "vinyl",
    venue: "tric",
  },
  {
    id: "bubble-pop",
    label: "Static Burst",
    subtitle: "Pop floating CRT orbs before the signal drops.",
    icon: "star",
    venue: "tric",
  },
  {
    id: "snowball-splat",
    label: "Wheatpaste Splat",
    subtitle: "Slap gig flyers onto moving alley posters.",
    icon: "brush",
    venue: "tric",
  },
  {
    id: "pier-cast",
    label: "Midnight Pier Cast",
    subtitle: "Time your cast into misty ripples and reel in oddities.",
    icon: "moon",
    venue: "pier",
  },
  {
    id: "spin-cycle",
    label: "Spin Cycle Sort",
    subtitle: "Sort tumbling band tees and socks before the dryer buzzer.",
    icon: "shuffle",
    venue: "laundromat",
  },
  {
    id: "constellation-trace",
    label: "Starlight Trace",
    subtitle: "Link wet-sky stars above the water tower before clouds roll in.",
    icon: "star",
    venue: "overlook",
  },
  {
    id: "reel-focus",
    label: "16mm Reel Sync",
    subtitle: "Hold the flickering midnight projector in frame and focus.",
    icon: "play",
    venue: "drivein",
  },
];

// =========================================================================
// 1. ADOPTION CENTER
// =========================================================================

export function buildAdoptModalHtml(opts: {
  adoptSpecies: SpeciesId;
  adoptName: string;
  adoptBadgeColor: string;
}): string {
  const selected = SPECIES[opts.adoptSpecies] ?? SPECIES_LIST[0];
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
        class="cc-swatch ${hex === opts.adoptBadgeColor ? "is-selected" : ""}"
        style="background:${hex};"
        data-pick-badge="${hex}"
        aria-label="Nameplate ink ${hex}"
      ></button>
    `
  ).join("");

  return `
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
              value="${escapeHtml(opts.adoptName)}"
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
          Adopt ${escapeHtml(opts.adoptName.trim() || selected.name)}
        </button>
      </div>
    </div>
  `;
}

// =========================================================================
// 2. ZINE SKETCHPAD + GALLERY
// =========================================================================

export function buildSketchModalHtml(opts: {
  sketchTool: SketchTool;
  sketchColor: string;
  sketchSize: number;
  sketchTitle: string;
}): string {
  const tools: { id: SketchTool; label: string }[] = [
    { id: "charcoal", label: "Charcoal" },
    { id: "sharpie", label: "Sharpie" },
    { id: "ink", label: "Ink" },
    { id: "whiteout", label: "White-Out" },
  ];

  const toolsHtml = tools
    .map(
      (t) => `
      <button type="button" class="cc-sketch-tool-btn ${opts.sketchTool === t.id ? "is-active" : ""}" data-sketch-tool="${t.id}">
        ${escapeHtml(t.label)}
      </button>
    `
    )
    .join("");

  const swatchesHtml = SKETCH_SWATCHES.map(
    (hex) => `
      <button
        type="button"
        class="cc-swatch ${opts.sketchColor === hex ? "is-selected" : ""}"
        style="background:${hex};"
        data-sketch-color="${hex}"
        aria-label="Color ${hex}"
      ></button>
    `
  ).join("");

  return `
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
          <label class="cc-form-label" for="cc-sketch-size">Size · <span id="cc-sketch-size-val">${opts.sketchSize}px</span></label>
          <input type="range" id="cc-sketch-size" min="1" max="16" value="${opts.sketchSize}" />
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
            value="${escapeHtml(opts.sketchTitle)}"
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
}

export function buildSketchGalleryHtml(state: GameState): string {
  if (state.sketches.length === 0) {
    return `
      <div class="cc-section-head"><span>Gallery (0)</span></div>
      <div class="cc-empty">No saved sketches yet.</div>
    `;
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

  return `
    <div class="cc-section-head">
      <span>Gallery (${state.sketches.length} / 12)</span>
    </div>
    <div class="cc-gallery-grid">${thumbsHtml}</div>
  `;
}

// =========================================================================
// 3. PROFILE EDITOR + FIELD NOTES
// =========================================================================

export type ProfileTab = "identity" | "notes";

function formatNoteTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

function formatNoteDay(at: number): string {
  const d = new Date(at);
  const today = new Date();
  const startOfDay = (x: Date): number =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round(
    (startOfDay(today) - startOfDay(d)) / 86_400_000
  );
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function buildFieldNotesHtml(notes: FieldNote[]): string {
  if (notes.length === 0) {
    return `
      <div class="cc-notes">
        <div class="cc-notes-empty">Nothing taped in yet. Take a walk.</div>
      </div>
    `;
  }

  // Notes arrive newest-first; bucket by local calendar day, preserving order.
  const groups = new Map<string, FieldNote[]>();
  for (const note of notes) {
    const day = formatNoteDay(note.at);
    const bucket = groups.get(day);
    if (bucket) bucket.push(note);
    else groups.set(day, [note]);
  }

  const groupsHtml = Array.from(groups.entries())
    .map(
      ([day, items]) => `
        <div class="cc-note-day">${escapeHtml(day)}</div>
        <ul class="cc-note-list">
          ${items
            .map(
              (note) => `
                <li class="cc-note is-${note.kind}">
                  <span class="cc-note-ico">${iconSvg(note.icon)}</span>
                  <span class="cc-note-time">${formatNoteTime(note.at)}</span>
                  <span class="cc-note-text">${escapeHtml(note.text)}</span>
                </li>
              `
            )
            .join("")}
        </ul>
      `
    )
    .join("");

  return `<div class="cc-notes">${groupsHtml}</div>`;
}

export function buildProfileModalHtml(opts: {
  handle: string;
  mood: string;
  band: string;
  bio: string;
  notes: FieldNote[];
  tab: ProfileTab;
}): string {
  const tabsHtml = `
    <div class="cc-tabs">
      <button type="button" class="cc-tab ${opts.tab === "identity" ? "is-active" : ""}" data-profile-tab="identity">
        Identity
      </button>
      <button type="button" class="cc-tab ${opts.tab === "notes" ? "is-active" : ""}" data-profile-tab="notes">
        Field Notes${opts.notes.length > 0 ? ` (${opts.notes.length})` : ""}
      </button>
    </div>
  `;

  if (opts.tab === "notes") {
    return `${tabsHtml}${buildFieldNotesHtml(opts.notes)}`;
  }

  const moodChipsHtml = MOOD_OPTIONS.map(
    (m) => `
      <button type="button" class="cc-mood-chip ${opts.mood === m ? "is-selected" : ""}" data-lj-mood="${escapeHtml(m)}">
        ${escapeHtml(m)}
      </button>
    `
  ).join("");

  return `
    ${tabsHtml}
    <form id="cc-profile-form">
      <div class="cc-form-group">
        <label class="cc-form-label" for="cc-lj-handle-in">Handle</label>
        <input
          type="text"
          id="cc-lj-handle-in"
          class="cc-input"
          maxlength="22"
          value="${escapeHtml(opts.handle)}"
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
          value="${escapeHtml(opts.band)}"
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
        >${escapeHtml(opts.bio)}</textarea>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" class="cc-btn" id="cc-profile-cancel">Cancel</button>
        <button type="submit" class="cc-btn is-primary">Save</button>
      </div>
    </form>
  `;
}

// =========================================================================
// 6. 10-LOCATION SKETCHBOOK MAP
// =========================================================================

export function buildMapModalHtml(currentRoom: RoomId): string {
  const pinsHtml = MAP_PINS.map(
    (pin) => `
      <button
        type="button"
        class="cc-map-pin ${currentRoom === pin.room ? "is-here" : ""}"
        style="left:${pin.left};top:${pin.top};"
        data-map-room="${pin.room}"
      >
        ${iconSvg(pin.icon)}
        <span>${escapeHtml(pin.label)}</span>
      </button>
    `
  ).join("");

  return `
    <div class="cc-map-frame cc-map-stage">
      <img class="cc-map-img" src="/creatures/assets/island-map.svg" alt="Town Map" />
      ${pinsHtml}
    </div>
  `;
}

// =========================================================================
// 7. STAMPS
// =========================================================================

export function buildStampsModalHtml(unlockedStamps: string[]): string {
  const unlocked = new Set(unlockedStamps);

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

  return `
    <div class="cc-stamp-summary">
      <span>Collected</span>
      <strong>${unlocked.size} / ${STAMPS.length}</strong>
    </div>
    <div class="cc-stamp-grid">${cardsHtml}</div>
  `;
}

// =========================================================================
// 8. TRIC ARCADE & LOCATION MINIGAMES
// =========================================================================

export function buildArcadeModalHtml(
  highScores: Record<MinigameId, number>,
  activeMinigame: MinigameId
): string {
  const currentMeta =
    MINIGAME_META.find((m) => m.id === activeMinigame) ?? MINIGAME_META[0];

  const screenHtml = `
    <div class="cc-arcade-screen">
      <canvas id="minigame-canvas" width="640" height="420"></canvas>
    </div>
  `;

  if (currentMeta.venue !== "tric") {
    const bestScore = highScores[currentMeta.id] ?? 0;
    return `
      <div class="cc-arcade-single-head" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--ink-deep);border:1.5px solid var(--border-bright);padding:8px 11px;">
        <span id="cc-arcade-desc" style="font-family:var(--font-mono);font-size:11.5px;color:var(--cream-aged);flex:1;min-width:180px;">${escapeHtml(currentMeta.subtitle)}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span id="cc-arcade-best" class="cc-item-price" style="padding:3px 8px;">Best: ${bestScore}</span>
          <button type="button" class="cc-btn is-primary" id="cc-arcade-restart">Restart</button>
        </div>
      </div>
      ${screenHtml}
    `;
  }

  const tricGames = MINIGAME_META.filter((g) => g.venue === "tric");
  const tabsHtml = tricGames
    .map(
      (g) => `
      <button
        type="button"
        class="cc-arcade-tab ${g.id === activeMinigame ? "is-active" : ""}"
        data-arcade-game="${g.id}"
      >
        <span class="cc-arcade-tab-title">${iconSvg(g.icon)} ${escapeHtml(g.label)}</span>
        <span class="cc-arcade-tab-hs">Best: ${highScores[g.id] ?? 0}</span>
      </button>
    `
    )
    .join("");

  return `
    <div class="cc-arcade-tabs">${tabsHtml}</div>
    ${screenHtml}
    <div class="cc-arcade-footer">
      <span id="cc-arcade-desc">${escapeHtml(currentMeta.subtitle)}</span>
      <button type="button" class="cc-btn is-primary" id="cc-arcade-restart">Restart</button>
    </div>
  `;
}

// =========================================================================
// TOAST INNER HTML
// =========================================================================

export function buildToastInnerHtml(toast: ToastMessage): string {
  const iconName: IconName =
    toast.kind === "stamp"
      ? "stamp"
      : toast.kind === "reward"
        ? "coin"
        : toast.kind === "warn"
          ? "skull"
          : "star";

  return `
    <div class="cc-toast-ico">${iconSvg(iconName)}</div>
    <div>
      <div class="cc-toast-title">${escapeHtml(toast.title)}</div>
      <div class="cc-toast-body">${escapeHtml(toast.body)}</div>
    </div>
  `;
}
