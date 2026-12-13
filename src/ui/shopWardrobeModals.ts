import type {
  Critter,
  GameState,
  ItemCategory,
  PaintBrushId,
  ShopId,
} from "../types";
import {
  ITEMS_BY_ID,
  PAINT_BRUSHES,
  SHOP_ITEMS,
  SPECIES,
} from "../data";
import { escapeHtml, iconSvg } from "./icons";

export type BagTab = "wearables" | "brushes" | "food" | "furniture";
export type WearableSlot = "top" | "hat" | "eyewear" | "neck";
export type ShopTabId =
  | "food"
  | "top"
  | "poster"
  | "furniture"
  | "hat"
  | "eyewear"
  | "neck"
  | "brush"
  | "merch"
  | "harbor"
  | "diy"
  | "botanical"
  | "cinema"
  | "nightsky";

export interface ShopTabConfig {
  id: ShopTabId;
  label: string;
  categories: ItemCategory[];
}

const TRYON_CATEGORIES = new Set<ItemCategory>([
  "top",
  "hat",
  "eyewear",
  "neck",
  "brush",
]);

const BARNABY_QUOTES = [
  "no major labels. crates by the radiator.",
  "fresh pressings, tour posters, attic gear.",
  "need GP? play the cabinets at TRIC or dig at the pier.",
];

const SABLE_QUOTES = [
  "thrift rack's in the back. no refunds on angst.",
  "fresh paint brushes just dried. pick a coat.",
  "everything's slightly haunted. wear it anyway.",
];

const CASS_QUOTES = [
  "backstage bar's open. don't tell the promoter.",
  "cold sodas, late-night fries, and tour merch by the door.",
  "cabinets in the back pay out GP if your timing's good.",
];

const NORA_QUOTES = [
  "oven timer's busted again. smell tells me when it's done.",
  "burnt edges just mean the foghorn drowned out track four.",
  "grab something warm before the tide comes over the planks.",
];

const RORY_QUOTES = [
  "copier's low on toner, which honestly improves the zines.",
  "dryer four squeaks in 7/8. best percussion in town.",
  "quarters by the register if the vending coil jams again.",
];

const FERN_QUOTES = [
  "sea-glass panes turn every streetlamp into bruised watercolor.",
  "steeping coastal cedar and chamomile till the rain lets up.",
  "pressed wet clover in the margin. take whatever helps you breathe.",
];

const MINA_QUOTES = [
  "spliced tonight's reel from three ruined tour documentaries.",
  "tinny window speakers crackle harder when the fog rolls in.",
  "buttered popcorn's hot. nobody checks stubs past eleven.",
];

const TOBY_QUOTES = [
  "thermos still holds cedar-roast if your hands are numb.",
  "town lights look like dropped guitar picks from the catwalk.",
  "borrow a wool throw, count the radio towers, don't rush down.",
];

export const SHOP_CONFIG: Record<
  ShopId,
  {
    title: string;
    clerk: string;
    avatar: string;
    quotes: string[];
    tabs: ShopTabConfig[];
  }
> = {
  vinyl: {
    title: "Barnaby's Vinyl & Posters",
    clerk: "Barnaby",
    avatar: "/creatures/assets/shopkeeper-barnaby.png",
    quotes: BARNABY_QUOTES,
    tabs: [
      { id: "top", label: "Band Tees", categories: ["top"] },
      { id: "poster", label: "Posters", categories: ["poster"] },
      { id: "furniture", label: "Studio & Vinyl", categories: ["furniture"] },
    ],
  },
  thrift: {
    title: "Velvet & Ink Thrift",
    clerk: "Sable",
    avatar: "/creatures/assets/mothling.svg",
    quotes: SABLE_QUOTES,
    tabs: [
      { id: "top", label: "Sweaters & Tops", categories: ["top"] },
      { id: "hat", label: "Head", categories: ["hat"] },
      { id: "eyewear", label: "Face", categories: ["eyewear"] },
      { id: "neck", label: "Neck/Back", categories: ["neck"] },
      { id: "brush", label: "Paint Brushes", categories: ["brush"] },
    ],
  },
  tric: {
    title: "TRIC Club Bar & Merch",
    clerk: "Cass",
    avatar: "/creatures/assets/static.svg",
    quotes: CASS_QUOTES,
    tabs: [
      { id: "food", label: "Drinks & Snacks", categories: ["food"] },
      { id: "merch", label: "Club Merch", categories: ["hat", "neck", "furniture"] },
    ],
  },
  pier: {
    title: "Nora's Pier Bakehouse",
    clerk: "Nora",
    avatar: "/creatures/assets/mochibun.png",
    quotes: NORA_QUOTES,
    tabs: [
      { id: "food", label: "Pier Bakery", categories: ["food"] },
      { id: "harbor", label: "Harbor Goods", categories: ["hat", "top", "furniture"] },
    ],
  },
  laundromat: {
    title: "24h Coin-Op & Zines",
    clerk: "Rory",
    avatar: "/creatures/assets/zappuff.png",
    quotes: RORY_QUOTES,
    tabs: [
      { id: "food", label: "Coin-Op Snacks", categories: ["food"] },
      { id: "diy", label: "DIY & Zines", categories: ["top", "neck", "furniture"] },
    ],
  },
  greenhouse: {
    title: "Fern's Sea-Glass Apothecary",
    clerk: "Fern",
    avatar: "/creatures/assets/sproutling.png",
    quotes: FERN_QUOTES,
    tabs: [
      { id: "food", label: "Herbal Tea & Tart", categories: ["food"] },
      { id: "botanical", label: "Botanical Goods", categories: ["hat", "top", "furniture"] },
    ],
  },
  drivein: {
    title: "Mina's 16mm Concession",
    clerk: "Mina",
    avatar: "/creatures/assets/vesper.svg",
    quotes: MINA_QUOTES,
    tabs: [
      { id: "food", label: "Concessions", categories: ["food"] },
      { id: "cinema", label: "Cinema Keepsakes", categories: ["eyewear", "top", "furniture"] },
    ],
  },
  overlook: {
    title: "Toby's Stargazer Blanket",
    clerk: "Toby",
    avatar: "/creatures/assets/mothling.svg",
    quotes: TOBY_QUOTES,
    tabs: [
      { id: "food", label: "Thermos", categories: ["food"] },
      { id: "nightsky", label: "Night-Sky Gear", categories: ["top", "neck", "furniture"] },
    ],
  },
};

export function isTryOnShopTab(shopId: ShopId, tabId: ShopTabId): boolean {
  const cfg = SHOP_CONFIG[shopId];
  const tab = cfg.tabs.find((t) => t.id === tabId) ?? cfg.tabs[0];
  return tab.categories.some((c) => TRYON_CATEGORIES.has(c));
}

// =========================================================================
// BAG, 4-SLOT WARDROBE & PAINT BRUSHES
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
      { slot: "top", label: "Tops & Tees", equipped: active?.equippedTop ?? null },
      { slot: "hat", label: "Head", equipped: active?.equippedHat ?? null },
      { slot: "eyewear", label: "Face", equipped: active?.equippedEyewear ?? null },
      { slot: "neck", label: "Neck / Back", equipped: active?.equippedNeck ?? null },
    ];

    contentHtml = slots
      .map((s) => {
        const owned = SHOP_ITEMS.filter(
          (it) => it.category === s.slot && state.ownedWearables.includes(it.id)
        );
        const emptyHtml =
          s.slot === "top"
            ? `<div class="cc-empty">None owned yet. <button type="button" class="cc-btn" data-goto-thrift-top="1" style="margin-left:6px;">Velvet &amp; Ink</button></div>`
            : `<div class="cc-empty">None owned yet — visit Velvet &amp; Ink.</div>`;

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
            : emptyHtml;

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
            <button type="button" class="cc-btn is-primary" data-goto-tric-food="1">TRIC Club Bar</button>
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
      (it) =>
        (it.category === "furniture" || it.category === "poster") &&
        (state.inventory[it.id] ?? 0) > 0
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
    const topName = active?.equippedTop
      ? ITEMS_BY_ID[active.equippedTop]?.name ?? active.equippedTop
      : "none";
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
      active &&
        (active.equippedTop ||
          active.equippedHat ||
          active.equippedEyewear ||
          active.equippedNeck)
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
              <div class="cc-slot-chip" title="${escapeHtml(topName)}">
                <span class="cc-slot-chip-lbl">Top</span>
                <span class="cc-slot-chip-val">${escapeHtml(topName)}</span>
              </div>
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
// 8 TRAVERSABLE SHOPS
// =========================================================================

export function buildShopModalHtml(opts: {
  state: GameState;
  active: Critter | null;
  activeShopId: ShopId;
  shopTab: ShopTabId;
  shopQuoteIdx: number;
  tryOnItemId: string | null;
}): string {
  const { state, active, activeShopId, shopTab, shopQuoteIdx, tryOnItemId } = opts;
  const cfg = SHOP_CONFIG[activeShopId];
  const activeTab = cfg.tabs.find((t) => t.id === shopTab) ?? cfg.tabs[0];
  const showMirror = isTryOnShopTab(activeShopId, activeTab.id);
  const quote = cfg.quotes[shopQuoteIdx % cfg.quotes.length];
  const tryItem = showMirror && tryOnItemId ? ITEMS_BY_ID[tryOnItemId] ?? null : null;

  const tabsHtml = cfg.tabs
    .map(
      (t) => `
      <button type="button" class="cc-tab ${activeTab.id === t.id ? "is-active" : ""}" data-shop-tab="${t.id}">
        ${escapeHtml(t.label)}
      </button>
    `
    )
    .join("");

  const items = SHOP_ITEMS.filter(
    (it) => it.shop === activeShopId && activeTab.categories.includes(it.category)
  );

  const cardsHtml = items
    .map((it) => {
      const isWearable =
        it.category === "top" ||
        it.category === "hat" ||
        it.category === "eyewear" ||
        it.category === "neck";
      const isTryable = showMirror && (isWearable || it.category === "brush");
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
    <div class="cc-shop-banner ${activeShopId === "thrift" ? "is-thrift" : ""}">
      <img class="cc-shop-pic" src="${escapeHtml(cfg.avatar)}" alt="${escapeHtml(cfg.clerk)}" />
      <div style="flex:1;min-width:0;">
        <div class="cc-shop-clerk">${escapeHtml(cfg.clerk)}</div>
        <div class="cc-shop-quote">"${escapeHtml(quote)}"</div>
      </div>
      <div class="cc-gp-badge">${iconSvg("coin")} ${state.gp} GP</div>
    </div>
  `;

  const topHtml = showMirror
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
