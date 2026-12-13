import type {
  Critter,
  GameState,
  MinigameId,
  RoomId,
  ShopId,
  SpeciesId,
  ToastMessage,
  WeatherKind,
} from "../types";
import {
  MIX_TRACKS,
  MOOD_OPTIONS,
  ROOMS,
  SHOP_ITEMS,
  pickSeasonLine,
  pickThoughtLine,
} from "../data";
import { store } from "../store";
import { sfx } from "../audio";
import { WorldEngine } from "../world";
import { dayPhaseLabel, getDayPhase } from "../world/dayPhase";
import { getSeason, seasonLabel } from "../world/season";
import type { MinigameHost } from "../minigames";
import type { ZineSketchpad, SketchTool } from "../sketchpad";
import { renderCritterPreview } from "../renderer";
import { fetchLocalWeather, applyWeatherTheme } from "../weather";
import { escapeHtml, iconSvg, type IconName } from "./icons";
import {
  buildCritterPanelHtml,
  buildDecorateBarHtml,
  buildProfileFooterHtml,
  buildShellHtml,
  buildSquadPanelHtml,
  buildWeatherPillHtml,
} from "./shell";
import {
  BADGE_COLORS,
  MINIGAME_META,
  SHOP_CONFIG,
  SKETCH_SWATCHES,
  buildToastInnerHtml,
  type BagTab,
  type ModalKind,
  type OpenModalOptions,
  type ProfileTab,
  type ShopTabId,
} from "./modals";

const SHOP_TITLE_ICONS: Record<ShopId, IconName> = {
  vinyl: "shop",
  thrift: "brush",
  tric: "arcade",
  pier: "moon",
  laundromat: "bag",
  greenhouse: "heart",
  drivein: "play",
  overlook: "star",
};
import {
  mountAdoptModal,
  mountArcadeModal,
  mountMapModal,
  mountProfileModal,
  mountShopModal,
  mountSketchModal,
  mountStampsModal,
  mountWardrobeModal,
  renderSketchGalleryOnly as updateSketchGallery,
  type ModalControllerContext,
} from "./modalControllers";
import { mountPhotoModal } from "./photoModal";

export { iconSvg } from "./icons";

export class CritterCoveUI {
  private root: HTMLElement;
  private world: WorldEngine | null = null;
  private minigameHost: MinigameHost | null = null;
  private sketchpad: ZineSketchpad | null = null;

  private activeModal: ModalKind = null;
  private activeShopId: ShopId = "vinyl";
  private shopTab: ShopTabId = "top";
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
  private profileTab: ProfileTab = "identity";

  // Weather picker & Thrift try-on state
  private weatherPopoverOpen = false;
  private weatherLocating = false;
  private weatherNote = "";
  private ambientThought = "";
  private ambientKey = "";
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
        this.activeModal !== "profile" &&
        this.activeModal !== "photo"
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
    this.root.innerHTML = buildShellHtml();
  }

  private playRoomWipe(): void {
    const wipe = this.root.querySelector<HTMLElement>("#cc-room-wipe");
    if (!wipe) return;
    wipe.classList.remove("is-active");
    // Restart the CSS animation even when rooms change quickly.
    void wipe.offsetWidth;
    wipe.classList.add("is-active");
    window.setTimeout(() => wipe.classList.remove("is-active"), 420);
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
      onRoomTransition: () => this.playRoomWipe(),
      onOpenPhotos: () => this.openModal("photo"),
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

    const phase = getDayPhase();
    const season = getSeason();
    const metaEl = this.root.querySelector("#cc-stage-meta");
    if (metaEl) {
      metaEl.textContent = `${dayPhaseLabel(phase)} · ${seasonLabel(season)}`;
    }
    const ambientEl = this.root.querySelector("#cc-ambient-line");
    if (ambientEl) {
      const ambientKey = `${state.weather.kind}:${phase}:${season}`;
      if (ambientKey !== this.ambientKey) {
        this.ambientKey = ambientKey;
        this.ambientThought =
          Math.random() < 0.35
            ? pickSeasonLine(season)
            : pickThoughtLine(state.weather.kind, phase);
      }
      ambientEl.textContent = this.ambientThought;
    }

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
      pill.innerHTML = buildWeatherPillHtml(state);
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

    el.innerHTML = buildCritterPanelHtml(critter);

    if (!critter) {
      el.querySelector("#cc-adopt-empty-btn")?.addEventListener("click", () => {
        sfx.click();
        this.openModal("adopt");
      });
      return;
    }

    const polaroidCanvas = el.querySelector<HTMLCanvasElement>("#cc-polaroid-canvas");
    if (polaroidCanvas) {
      renderCritterPreview(polaroidCanvas, {
        species: critter.species,
        paintBrush: critter.paintBrush,
        top: critter.equippedTop,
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

    el.innerHTML = buildSquadPanelHtml(state, active);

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
    el.innerHTML = buildProfileFooterHtml(state);
  }

  private renderDecorateBar(state: GameState): void {
    const bar = this.root.querySelector("#cc-decorate-bar");
    if (!bar) return;

    const show = this.decorateMode && state.currentRoom === "den";
    bar.classList.toggle("is-hidden", !show);
    if (!show) return;

    bar.innerHTML = buildDecorateBarHtml(state, this.selectedFurnitureId);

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
      const requested = options?.shopId ?? this.activeShopId;
      const targetShop: ShopId = SHOP_CONFIG[requested] ? requested : "vinyl";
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
      this.profileTab = "identity";
    } else if (kind === "adopt") {
      this.adoptName = "";
    }

    const backdrop = this.root.querySelector("#cc-modal-backdrop");
    const box = this.root.querySelector("#cc-modal-box");
    backdrop?.classList.remove("is-hidden");
    box?.classList.toggle(
      "is-wide",
      kind === "adopt" ||
        kind === "sketch" ||
        kind === "shop" ||
        kind === "bag" ||
        kind === "map" ||
        kind === "photo"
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
        const cfg = SHOP_CONFIG[this.activeShopId] ?? SHOP_CONFIG.vinyl;
        const ico = SHOP_TITLE_ICONS[this.activeShopId] ?? "shop";
        titleEl.innerHTML = `${iconSvg(ico)} ${escapeHtml(cfg.title)}`;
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
      case "photo":
        titleEl.innerHTML = `${iconSvg("camera")} Photo Booth`;
        this.renderPhotoModal(bodyEl);
        break;
      case "arcade": {
        const meta =
          MINIGAME_META.find((m) => m.id === this.activeMinigame) ?? MINIGAME_META[0];
        const titleText = meta.venue === "tric" ? "TRIC Arcade" : meta.label;
        const titleIcon = meta.venue === "tric" ? "arcade" : meta.icon;
        titleEl.innerHTML = `${iconSvg(titleIcon)} ${escapeHtml(titleText)}`;
        this.renderArcadeModal(bodyEl);
        break;
      }
      default:
        break;
    }
  }

  private modalCtx(): ModalControllerContext {
    const ui = this;
    return {
      get root() { return ui.root; },
      get world() { return ui.world; },
      getMinigameHost: () => ui.minigameHost,
      setMinigameHost: (host) => { ui.minigameHost = host; },
      getSketchpad: () => ui.sketchpad,
      setSketchpad: (pad) => { ui.sketchpad = pad; },
      get activeShopId() { return ui.activeShopId; },
      set activeShopId(v) { ui.activeShopId = v; },
      get shopTab() { return ui.shopTab; },
      set shopTab(v) { ui.shopTab = v; },
      get bagTab() { return ui.bagTab; },
      set bagTab(v) { ui.bagTab = v; },
      get activeMinigame() { return ui.activeMinigame; },
      set activeMinigame(v) { ui.activeMinigame = v; },
      get shopQuoteIdx() { return ui.shopQuoteIdx; },
      set shopQuoteIdx(v) { ui.shopQuoteIdx = v; },
      get tryOnItemId() { return ui.tryOnItemId; },
      set tryOnItemId(v) { ui.tryOnItemId = v; },
      get adoptSpecies() { return ui.adoptSpecies; },
      set adoptSpecies(v) { ui.adoptSpecies = v; },
      get adoptName() { return ui.adoptName; },
      set adoptName(v) { ui.adoptName = v; },
      get adoptBadgeColor() { return ui.adoptBadgeColor; },
      set adoptBadgeColor(v) { ui.adoptBadgeColor = v; },
      get sketchTool() { return ui.sketchTool; },
      set sketchTool(v) { ui.sketchTool = v; },
      get sketchColor() { return ui.sketchColor; },
      set sketchColor(v) { ui.sketchColor = v; },
      get sketchSize() { return ui.sketchSize; },
      set sketchSize(v) { ui.sketchSize = v; },
      get sketchTitle() { return ui.sketchTitle; },
      set sketchTitle(v) { ui.sketchTitle = v; },
      get profileDraftHandle() { return ui.profileDraftHandle; },
      set profileDraftHandle(v) { ui.profileDraftHandle = v; },
      get profileDraftMood() { return ui.profileDraftMood; },
      set profileDraftMood(v) { ui.profileDraftMood = v; },
      get profileDraftBand() { return ui.profileDraftBand; },
      set profileDraftBand(v) { ui.profileDraftBand = v; },
      get profileDraftBio() { return ui.profileDraftBio; },
      set profileDraftBio(v) { ui.profileDraftBio = v; },
      get profileTab() { return ui.profileTab; },
      set profileTab(v) { ui.profileTab = v; },
      openModal: (kind, opts) => ui.openModal(kind, opts),
      closeModal: () => ui.closeModal(),
      toggleDecorateMode: (force) => ui.toggleDecorateMode(force),
      setSelectedFurnitureId: (id) => { ui.selectedFurnitureId = id; },
    };
  }

  private renderAdoptModal(body: HTMLElement): void {
    mountAdoptModal(this.modalCtx(), body);
  }

  private renderSketchModal(body: HTMLElement): void {
    mountSketchModal(this.modalCtx(), body);
  }

  private renderSketchGalleryOnly(): void {
    updateSketchGallery(this.modalCtx());
  }

  private renderWardrobeModal(body: HTMLElement): void {
    mountWardrobeModal(this.modalCtx(), body);
  }

  private renderShopModal(body: HTMLElement): void {
    mountShopModal(this.modalCtx(), body);
  }

  private renderProfileModal(body: HTMLElement): void {
    mountProfileModal(this.modalCtx(), body);
  }

  private renderMapModal(body: HTMLElement): void {
    mountMapModal(this.modalCtx(), body);
  }

  private renderStampsModal(body: HTMLElement): void {
    mountStampsModal(body);
  }

  private renderPhotoModal(body: HTMLElement): void {
    mountPhotoModal(
      {
        capture: () => this.world?.snapshotDataUrl() ?? null,
        close: () => this.closeModal(),
      },
      body
    );
  }

  private renderArcadeModal(body: HTMLElement): void {
    mountArcadeModal(this.modalCtx(), body);
  }

  // =========================================================================
  // TOASTS
  // =========================================================================

  private showToast(toast: ToastMessage): void {
    const stack = this.root.querySelector("#cc-toast-stack");
    if (!stack) return;

    const node = document.createElement("div");
    node.className = `cc-toast is-${toast.kind}`;
    node.innerHTML = buildToastInnerHtml(toast);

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

function initCritterCoveUI(): void {
  const mountEl =
    document.getElementById("creatures-app") ??
    document.getElementById("crittercove-app");
  if (mountEl) {
    new CritterCoveUI(mountEl);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCritterCoveUI, { once: true });
} else {
  initCritterCoveUI();
}
