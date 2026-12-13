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
} from "../types";
import type { SketchTool } from "../sketchpad";
import {
  ITEMS_BY_ID,
  MOOD_OPTIONS,
  PAINT_BRUSHES,
  SHOP_ITEMS,
  SPECIES,
  SPECIES_LIST,
  STAMPS,
} from "../data";
import { escapeHtml, getStampSvgName, iconSvg, type IconName } from "./icons";

export type ModalKind =
  | "adopt"
  | "sketch"
  | "bag"
  | "shop"
  | "profile"
  | "map"
  | "stamps"
  | "arcade"
  | null;

export interface OpenModalOptions {
  shopId?: ShopId;
  shopTab?: ItemCategory;
}

export type BagTab = "wearables" | "brushes" | "food" | "furniture";
export type WearableSlot = "hat" | "eyewear" | "neck";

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

export const SHOP_CONFIG: Record<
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

export const MINIGAME_META: {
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
// 3. BAG, WARDROBE & PAINT BRUSHES
// =========================================================================

export function buildWardrobeModalHtml(opts: {
  state: GameState;
  active: Critter | null;
  bagTab: BagTab;
}): string {
  const { state, active, bagTab } = opts;

  const tabs: { id: BagTab; label: string }[] = [
    { id: "wearables", label: "Wardrobe" },
    { id: "brushes", label: "Paint Brushes" },
    { id: "food", label: "Snacks" },
    { id: "furniture", label: "Studio" },
  ];

  const tabsHtml = tabs
    .map(
      (t) => `
      <button type="button" class="cc-tab ${bagTab === t.id ? "is-active" : ""}" data-bag-tab="${t.id}">
        ${escapeHtml(t.label)}
      </button>
    `
    )
    .join("");

  let contentHtml = "";

  if (bagTab === "wearables") {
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
  } else if (bagTab === "brushes") {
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
  } else if (bagTab === "food") {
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

  const showMirror = bagTab === "wearables" || bagTab === "brushes";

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

  return `
    <div class="cc-tabs">${tabsHtml}</div>
    ${finalBodyHtml}
  `;
}

// =========================================================================
// 4. TWO TRAVERSABLE SHOPS (BARNABY'S VINYL & VELVET & INK THRIFT)
// =========================================================================

export function buildShopModalHtml(opts: {
  state: GameState;
  active: Critter | null;
  activeShopId: ShopId;
  shopTab: ItemCategory;
  shopQuoteIdx: number;
  tryOnItemId: string | null;
}): string {
  const { state, active, activeShopId, shopTab, shopQuoteIdx, tryOnItemId } = opts;
  const cfg = SHOP_CONFIG[activeShopId];
  const isThrift = activeShopId === "thrift";
  const quote = cfg.quotes[shopQuoteIdx % cfg.quotes.length];
  const tryItem = isThrift && tryOnItemId ? ITEMS_BY_ID[tryOnItemId] ?? null : null;

  const tabsHtml = cfg.tabs
    .map(
      (t) => `
      <button type="button" class="cc-tab ${shopTab === t.id ? "is-active" : ""}" data-shop-tab="${t.id}">
        ${escapeHtml(t.label)}
      </button>
    `
    )
    .join("");

  const items = SHOP_ITEMS.filter((it) => it.category === shopTab);

  const cardsHtml = items
    .map((it) => {
      const isWearable =
        it.category === "hat" || it.category === "eyewear" || it.category === "neck";
      const isTryable = isThrift && (isWearable || it.category === "brush");
      const isPreviewing = isTryable && tryOnItemId === it.id;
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

  return `
    ${topHtml}
    <div class="cc-tabs">${tabsHtml}</div>
    <div class="cc-item-grid">${cardsHtml}</div>
  `;
}

// =========================================================================
// 5. PROFILE EDITOR
// =========================================================================

export function buildProfileModalHtml(opts: {
  handle: string;
  mood: string;
  band: string;
  bio: string;
}): string {
  const moodChipsHtml = MOOD_OPTIONS.map(
    (m) => `
      <button type="button" class="cc-mood-chip ${opts.mood === m ? "is-selected" : ""}" data-lj-mood="${escapeHtml(m)}">
        ${escapeHtml(m)}
      </button>
    `
  ).join("");

  return `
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
// 8. TRIC ARCADE
// =========================================================================

export function buildArcadeModalHtml(
  highScores: Record<MinigameId, number>,
  activeMinigame: MinigameId
): string {
  const currentMeta =
    MINIGAME_META.find((m) => m.id === activeMinigame) ?? MINIGAME_META[0];

  const tabsHtml = MINIGAME_META.map(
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
  ).join("");

  return `
    <div class="cc-arcade-tabs">${tabsHtml}</div>
    <div class="cc-arcade-screen">
      <canvas id="minigame-canvas" width="640" height="420"></canvas>
    </div>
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
