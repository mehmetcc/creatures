import type {
  MinigameId,
  PaintBrushId,
  RoomId,
  ShopId,
  SpeciesId,
} from "../types";
import { ITEMS_BY_ID, MOOD_OPTIONS, SPECIES, SPECIES_LIST } from "../data";
import { store } from "../store";
import { sfx } from "../audio";
import type { WorldEngine } from "../world";
import { MinigameHost, type MinigameResult } from "../minigames";
import { ZineSketchpad, type SketchTool } from "../sketchpad";
import { renderCritterPreview } from "../renderer";
import {
  BADGE_COLORS,
  MINIGAME_META,
  RANDOM_NAMES,
  SKETCH_SWATCHES,
  buildAdoptModalHtml,
  buildArcadeModalHtml,
  buildMapModalHtml,
  buildProfileModalHtml,
  buildShopModalHtml,
  buildSketchGalleryHtml,
  buildSketchModalHtml,
  buildStampsModalHtml,
  buildWardrobeModalHtml,
  isTryOnShopTab,
  type BagTab,
  type ModalKind,
  type OpenModalOptions,
  type ProfileTab,
  type ShopTabId,
  type WearableSlot,
} from "./modals";

export interface ModalControllerContext {
  readonly root: HTMLElement;
  readonly world: WorldEngine | null;

  getMinigameHost(): MinigameHost | null;
  setMinigameHost(host: MinigameHost | null): void;
  getSketchpad(): ZineSketchpad | null;
  setSketchpad(pad: ZineSketchpad | null): void;

  // Shared modal state
  activeShopId: ShopId;
  shopTab: ShopTabId;
  bagTab: BagTab;
  activeMinigame: MinigameId;
  shopQuoteIdx: number;
  tryOnItemId: string | null;

  adoptSpecies: SpeciesId;
  adoptName: string;
  adoptBadgeColor: string;

  sketchTool: SketchTool;
  sketchColor: string;
  sketchSize: number;
  sketchTitle: string;

  profileDraftHandle: string;
  profileDraftMood: string;
  profileDraftBand: string;
  profileDraftBio: string;
  profileTab: ProfileTab;

  openModal(kind: ModalKind, options?: OpenModalOptions): void;
  closeModal(): void;
  toggleDecorateMode(force?: boolean): void;
  setSelectedFurnitureId(id: string | null): void;
}

// =========================================================================
// 1. ADOPTION CENTER (8 SPECIES)
// =========================================================================

export function mountAdoptModal(ctx: ModalControllerContext, body: HTMLElement): void {
  const selected = SPECIES[ctx.adoptSpecies] ?? SPECIES_LIST[0];

  body.innerHTML = buildAdoptModalHtml({
    adoptSpecies: ctx.adoptSpecies,
    adoptName: ctx.adoptName,
    adoptBadgeColor: ctx.adoptBadgeColor,
  });

  body.querySelectorAll<HTMLButtonElement>("[data-pick-species]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      ctx.adoptSpecies = btn.dataset.pickSpecies as SpeciesId;
      mountAdoptModal(ctx, body);
    });
  });

  const nameInput = body.querySelector<HTMLInputElement>("#cc-adopt-name");
  const confirmBtn = body.querySelector<HTMLButtonElement>("#cc-confirm-adopt-btn");
  nameInput?.addEventListener("input", () => {
    ctx.adoptName = nameInput.value;
    if (confirmBtn) {
      confirmBtn.textContent = `Adopt ${ctx.adoptName.trim() || selected.name}`;
    }
  });

  body.querySelector("#cc-rand-name-btn")?.addEventListener("click", () => {
    sfx.click();
    const pick = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
    ctx.adoptName = pick;
    if (nameInput) nameInput.value = pick;
    if (confirmBtn) confirmBtn.textContent = `Adopt ${pick}`;
  });

  body.querySelectorAll<HTMLButtonElement>("[data-pick-badge]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      ctx.adoptBadgeColor = btn.dataset.pickBadge || BADGE_COLORS[0];
      mountAdoptModal(ctx, body);
    });
  });

  confirmBtn?.addEventListener("click", () => {
    const created = store.adoptCritter(
      ctx.adoptName.trim() || selected.name,
      ctx.adoptSpecies,
      ctx.adoptBadgeColor
    );
    if (created) {
      sfx.stamp();
      ctx.adoptName = "";
      ctx.closeModal();
      ctx.world?.triggerCritterJump();
    }
  });
}

// =========================================================================
// 2. ZINE SKETCHPAD + GALLERY
// =========================================================================

export function mountSketchModal(ctx: ModalControllerContext, body: HTMLElement): void {
  body.innerHTML = buildSketchModalHtml({
    sketchTool: ctx.sketchTool,
    sketchColor: ctx.sketchColor,
    sketchSize: ctx.sketchSize,
    sketchTitle: ctx.sketchTitle,
  });

  const canvas = body.querySelector<HTMLCanvasElement>("#zine-sketch-canvas");
  if (canvas) {
    const pad = new ZineSketchpad(canvas);
    pad.setTool(ctx.sketchTool);
    pad.setColor(ctx.sketchColor);
    pad.setSize(ctx.sketchSize);
    ctx.setSketchpad(pad);
  }

  body.querySelectorAll<HTMLButtonElement>("[data-sketch-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      const tool = btn.dataset.sketchTool as SketchTool;
      ctx.sketchTool = tool;
      if (tool === "sharpie") ctx.sketchColor = "#b8324a";
      else if (tool === "charcoal" || tool === "ink") ctx.sketchColor = "#1c1822";
      const pad = ctx.getSketchpad();
      pad?.setTool(tool);
      if (tool !== "whiteout") pad?.setColor(ctx.sketchColor);

      body.querySelectorAll("[data-sketch-tool]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      body.querySelectorAll<HTMLButtonElement>("[data-sketch-color]").forEach((s) =>
        s.classList.toggle("is-selected", s.dataset.sketchColor === ctx.sketchColor)
      );
    });
  });

  body.querySelectorAll<HTMLButtonElement>("[data-sketch-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      const hex = btn.dataset.sketchColor || SKETCH_SWATCHES[0];
      ctx.sketchColor = hex;
      ctx.getSketchpad()?.setColor(hex);
      body.querySelectorAll("[data-sketch-color]").forEach((b) =>
        b.classList.toggle("is-selected", b === btn)
      );
    });
  });

  const sizeInput = body.querySelector<HTMLInputElement>("#cc-sketch-size");
  const sizeVal = body.querySelector("#cc-sketch-size-val");
  sizeInput?.addEventListener("input", () => {
    const sz = Number(sizeInput.value) || 5;
    ctx.sketchSize = sz;
    if (sizeVal) sizeVal.textContent = `${sz}px`;
    ctx.getSketchpad()?.setSize(sz);
  });

  body.querySelector("#cc-sketch-undo")?.addEventListener("click", () => {
    sfx.click();
    ctx.getSketchpad()?.undo();
  });

  body.querySelector("#cc-sketch-clear")?.addEventListener("click", () => {
    sfx.click();
    ctx.getSketchpad()?.clear();
  });

  const titleInput = body.querySelector<HTMLInputElement>("#cc-sketch-title");
  titleInput?.addEventListener("input", () => {
    ctx.sketchTitle = titleInput.value;
  });

  body.querySelector("#cc-sketch-save")?.addEventListener("click", () => {
    const pad = ctx.getSketchpad();
    if (!pad) return;
    const dataUrl = pad.exportDataUrl();
    const title = ctx.sketchTitle.trim() || "Untitled";
    const saved = store.saveSketch(title, dataUrl);
    if (saved) {
      sfx.shutter();
      ctx.sketchTitle = "";
      if (titleInput) titleInput.value = "";
      renderSketchGalleryOnly(ctx);
    }
  });

  renderSketchGalleryOnly(ctx);
}

export function renderSketchGalleryOnly(ctx: ModalControllerContext): void {
  const gallery = ctx.root.querySelector("#cc-sketch-gallery");
  if (!gallery) return;
  const state = store.getState();

  gallery.innerHTML = buildSketchGalleryHtml(state);
  if (state.sketches.length === 0) return;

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

export function mountWardrobeModal(ctx: ModalControllerContext, body: HTMLElement): void {
  const state = store.getState();
  const active = store.getActiveCritter();
  const showMirror = ctx.bagTab === "wearables" || ctx.bagTab === "brushes";

  body.innerHTML = buildWardrobeModalHtml({
    state,
    active,
    bagTab: ctx.bagTab,
  });

  if (showMirror && active) {
    const mirrorCanvas = body.querySelector<HTMLCanvasElement>("#cc-dressup-canvas");
    if (mirrorCanvas) {
      renderCritterPreview(mirrorCanvas, {
        species: active.species,
        paintBrush: active.paintBrush,
        top: active.equippedTop,
        hat: active.equippedHat,
        eyewear: active.equippedEyewear,
        neck: active.equippedNeck,
      });
    }
  }

  body.querySelector("#cc-reset-outfit-btn")?.addEventListener("click", () => {
    store.equipWearable("top", null);
    store.equipWearable("hat", null);
    store.equipWearable("eyewear", null);
    store.equipWearable("neck", null);
    sfx.click();
  });

  body.querySelectorAll<HTMLButtonElement>("[data-bag-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      ctx.bagTab = btn.dataset.bagTab as BagTab;
      mountWardrobeModal(ctx, body);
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

  body.querySelectorAll("[data-goto-thrift-top]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.door();
      ctx.closeModal();
      ctx.world?.setRoom("thrift");
      ctx.openModal("shop", { shopId: "thrift", shopTab: "top" });
    });
  });

  body.querySelectorAll("[data-goto-thrift-brush]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.door();
      ctx.closeModal();
      ctx.world?.setRoom("thrift");
      ctx.openModal("shop", { shopId: "thrift", shopTab: "brush" });
    });
  });

  body.querySelectorAll("[data-goto-tric-food]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.door();
      ctx.closeModal();
      ctx.world?.setRoom("arcade");
      ctx.openModal("shop", { shopId: "tric", shopTab: "food" });
    });
  });

  body.querySelectorAll<HTMLButtonElement>("[data-feed-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.feedItem;
      if (!id) return;
      if (store.feedActiveCritter(id).ok) {
        sfx.feed();
        ctx.world?.triggerCritterJump();
      }
    });
  });

  body.querySelector("#cc-jump-decorate-btn")?.addEventListener("click", () => {
    sfx.door();
    ctx.closeModal();
    ctx.world?.setRoom("den");
    ctx.toggleDecorateMode(true);
  });

  body.querySelectorAll<HTMLButtonElement>("[data-place-in-den]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.placeInDen ?? null;
      sfx.door();
      ctx.closeModal();
      ctx.world?.setRoom("den");
      ctx.setSelectedFurnitureId(id);
      ctx.toggleDecorateMode(true);
      ctx.world?.setSelectedFurnitureItem(id);
    });
  });
}

// =========================================================================
// 4. 8 TRAVERSABLE SHOPS
// =========================================================================

export function mountShopModal(ctx: ModalControllerContext, body: HTMLElement): void {
  const state = store.getState();
  const active = store.getActiveCritter();
  const showTryOn = isTryOnShopTab(ctx.activeShopId, ctx.shopTab);
  const tryItem = showTryOn && ctx.tryOnItemId ? ITEMS_BY_ID[ctx.tryOnItemId] ?? null : null;

  body.innerHTML = buildShopModalHtml({
    state,
    active,
    activeShopId: ctx.activeShopId,
    shopTab: ctx.shopTab,
    shopQuoteIdx: ctx.shopQuoteIdx,
    tryOnItemId: ctx.tryOnItemId,
  });

  if (showTryOn && active) {
    const tryCanvas = body.querySelector<HTMLCanvasElement>("#cc-tryon-canvas");
    if (tryCanvas) {
      let previewTop = active.equippedTop;
      let previewHat = active.equippedHat;
      let previewEyewear = active.equippedEyewear;
      let previewNeck = active.equippedNeck;
      let previewBrush: PaintBrushId = active.paintBrush;

      if (tryItem) {
        if (tryItem.category === "top") previewTop = tryItem.id;
        else if (tryItem.category === "hat") previewHat = tryItem.id;
        else if (tryItem.category === "eyewear") previewEyewear = tryItem.id;
        else if (tryItem.category === "neck") previewNeck = tryItem.id;
        else if (tryItem.category === "brush" && tryItem.brushId) {
          previewBrush = tryItem.brushId;
        }
      }

      renderCritterPreview(tryCanvas, {
        species: active.species,
        paintBrush: previewBrush,
        top: previewTop,
        hat: previewHat,
        eyewear: previewEyewear,
        neck: previewNeck,
      });
    }
  }

  body.querySelectorAll<HTMLButtonElement>("[data-shop-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      ctx.shopTab = btn.dataset.shopTab as ShopTabId;
      ctx.tryOnItemId = null;
      mountShopModal(ctx, body);
    });
  });

  body.querySelectorAll<HTMLButtonElement>("[data-try-item]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.tryItem ?? null;
      ctx.tryOnItemId = ctx.tryOnItemId === id ? null : id;
      sfx.pop();
      mountShopModal(ctx, body);
    });
  });

  body.querySelectorAll<HTMLElement>("[data-preview-card]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if ((e.target as HTMLElement | null)?.closest("button")) return;
      const id = card.dataset.previewCard ?? null;
      if (!id) return;
      ctx.tryOnItemId = ctx.tryOnItemId === id ? null : id;
      sfx.click();
      mountShopModal(ctx, body);
    });
  });

  body.querySelector("#cc-clear-tryon-btn")?.addEventListener("click", () => {
    sfx.click();
    ctx.tryOnItemId = null;
    mountShopModal(ctx, body);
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

export function mountProfileModal(ctx: ModalControllerContext, body: HTMLElement): void {
  const state = store.getState();

  body.innerHTML = buildProfileModalHtml({
    handle: ctx.profileDraftHandle,
    mood: ctx.profileDraftMood,
    band: ctx.profileDraftBand,
    bio: ctx.profileDraftBio,
    notes: state.fieldNotes,
    tab: ctx.profileTab,
  });

  body.querySelectorAll<HTMLButtonElement>("[data-profile-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.profileTab as ProfileTab;
      if (!tab || tab === ctx.profileTab) return;
      sfx.click();
      ctx.profileTab = tab;
      mountProfileModal(ctx, body);
    });
  });

  if (ctx.profileTab === "notes") return;

  const handleIn = body.querySelector<HTMLInputElement>("#cc-lj-handle-in");
  const bandIn = body.querySelector<HTMLInputElement>("#cc-lj-band-in");
  const bioIn = body.querySelector<HTMLTextAreaElement>("#cc-lj-bio-in");

  handleIn?.addEventListener("input", () => {
    ctx.profileDraftHandle = handleIn.value;
  });
  bandIn?.addEventListener("input", () => {
    ctx.profileDraftBand = bandIn.value;
  });
  bioIn?.addEventListener("input", () => {
    ctx.profileDraftBio = bioIn.value;
  });

  body.querySelectorAll<HTMLButtonElement>("[data-lj-mood]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      ctx.profileDraftMood = btn.dataset.ljMood || MOOD_OPTIONS[0];
      body.querySelectorAll("[data-lj-mood]").forEach((b) =>
        b.classList.toggle("is-selected", b === btn)
      );
    });
  });

  body.querySelector("#cc-profile-cancel")?.addEventListener("click", () => {
    sfx.click();
    ctx.closeModal();
  });

  body.querySelector("#cc-profile-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    store.updateProfile({
      handle: ctx.profileDraftHandle.replace(/^@+/, "").trim() || "vinyl_rain03",
      mood: ctx.profileDraftMood,
      favoriteBand: ctx.profileDraftBand.trim() || "The Pier Signals",
      bio: ctx.profileDraftBio.trim() || "drawing in the dark while side B spins.",
    });
    sfx.pop();
    ctx.closeModal();
  });
}

// =========================================================================
// 6. 10-LOCATION SKETCHBOOK MAP
// =========================================================================

export function mountMapModal(ctx: ModalControllerContext, body: HTMLElement): void {
  body.innerHTML = buildMapModalHtml(store.getState().currentRoom);

  body.querySelectorAll<HTMLButtonElement>("[data-map-room]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.mapRoom as RoomId;
      if (target) {
        sfx.door();
        ctx.world?.setRoom(target);
        ctx.closeModal();
      }
    });
  });
}

// =========================================================================
// 7. STAMPS
// =========================================================================

export function mountStampsModal(body: HTMLElement): void {
  body.innerHTML = buildStampsModalHtml(store.getState().unlockedStamps);
}

// =========================================================================
// 8. TRIC ARCADE & LOCATION MINIGAMES
// =========================================================================

export function mountArcadeModal(ctx: ModalControllerContext, body: HTMLElement): void {
  const scores = store.getState().stats.highScores;
  body.innerHTML = buildArcadeModalHtml(scores, ctx.activeMinigame);

  const canvas = body.querySelector<HTMLCanvasElement>("#minigame-canvas");
  if (canvas) {
    const host = new MinigameHost(canvas, (_result: MinigameResult) => {
      const latest = store.getState().stats.highScores;
      body.querySelectorAll<HTMLButtonElement>("[data-arcade-game]").forEach((btn) => {
        const gid = btn.dataset.arcadeGame as MinigameId;
        const hs = btn.querySelector(".cc-arcade-tab-hs");
        if (hs && gid) hs.textContent = `Best: ${latest[gid] ?? 0}`;
      });
      const singleBest = body.querySelector("#cc-arcade-best");
      if (singleBest) {
        singleBest.textContent = `Best: ${latest[ctx.activeMinigame] ?? 0}`;
      }
    });
    ctx.setMinigameHost(host);
    host.start(ctx.activeMinigame);
  }

  body.querySelectorAll<HTMLButtonElement>("[data-arcade-game]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sfx.click();
      const gid = btn.dataset.arcadeGame as MinigameId;
      if (!gid) return;
      ctx.activeMinigame = gid;
      body.querySelectorAll("[data-arcade-game]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      const meta = MINIGAME_META.find((m) => m.id === gid);
      const desc = body.querySelector("#cc-arcade-desc");
      if (desc && meta) desc.textContent = meta.subtitle;
      ctx.getMinigameHost()?.start(gid);
    });
  });

  body.querySelector("#cc-arcade-restart")?.addEventListener("click", () => {
    sfx.click();
    ctx.getMinigameHost()?.start(ctx.activeMinigame);
  });
}
