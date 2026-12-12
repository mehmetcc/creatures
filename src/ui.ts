import type {
  Critter,
  GameState,
  MinigameId,
  RoomId,
  SpeciesId,
  ToastMessage,
} from "./types";
import {
  COVE_TICKER_NEWS,
  EMOTES,
  ITEMS_BY_ID,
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

type ModalKind = "adopt" | "map" | "shop" | "bag" | "stamps" | "arcade" | null;
type ShopTab = "food" | "hat" | "furniture";
type BagTab = "food" | "hat" | "furniture";

const RANDOM_NAMES = [
  "Pebbles",
  "Mochi",
  "Sprout",
  "Zippy",
  "Waddles",
  "Biscuit",
  "Bubbles",
  "Truffle",
  "Sunny",
  "Pip",
  "Fizz",
  "Clover",
  "Noodle",
  "Puddle",
  "Sparky",
  "Buttercup",
];

const BADGE_COLORS = [
  "#2563eb",
  "#ec4899",
  "#16a34a",
  "#f59e0b",
  "#9333ea",
  "#0891b2",
  "#e11d48",
  "#ea580c",
];

const BARNABY_QUOTES = [
  "Welcome to Barnaby's! Everything's 100% certified waddle-tested!",
  "Fresh Starberry Tarts right out of the cove oven — grab 'em while they sparkle!",
  "A snazzy hat makes your critter 42% more likely to be invited to Den parties!",
  "Need more GP? Hit the Fizzpop Arcade or dig for pearls at Tidepool Cove!",
  "Fun fact: every critter has a secret favorite food for bonus Happiness & XP!",
];

const MAP_PINS: {
  room: RoomId;
  label: string;
  icon: string;
  left: string;
  top: string;
}[] = [
  { room: "plaza", label: "Critter Plaza", icon: "☀️", left: "50%", top: "49%" },
  { room: "cove", label: "Tidepool Cove", icon: "🌊", left: "71%", top: "75%" },
  { room: "den", label: "Critter Den", icon: "🏡", left: "22%", top: "47%" },
  { room: "arcade", label: "Fizzpop Arcade", icon: "🕹️", left: "70%", top: "24%" },
];

const MINIGAME_META: { id: MinigameId; label: string; icon: string }[] = [
  { id: "berry-catch", label: "Berry Catch", icon: "🍓" },
  { id: "bubble-pop", label: "Bubble Pop", icon: "🫧" },
  { id: "snowball-splat", label: "Snowball Splat", icon: "🎯" },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getMoodLabel(c: Critter): string {
  if (c.hunger < 38) return "Peckish 🍓";
  if (c.energy < 38) return "Sleepy 💤";
  if (c.happiness >= 85 && c.hunger >= 75) return "Ecstatic! ✨";
  if (c.happiness >= 65) return "Happy! 😊";
  return "Cozy 🙂";
}

function formatCoveTime(): string {
  const now = new Date();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm} CST`;
}

export class CritterCoveUI {
  private root: HTMLElement;
  private world: WorldEngine | null = null;
  private minigameHost: MinigameHost | null = null;

  private activeModal: ModalKind = null;
  private shopTab: ShopTab = "food";
  private bagTab: BagTab = "food";
  private barnabyQuoteIdx = 0;

  private adoptSpecies: SpeciesId = "pebblin";
  private adoptName = "";
  private adoptBadgeColor = BADGE_COLORS[0];

  private decorateMode = false;
  private selectedFurnitureId: string | null = null;
  private foodPopoverOpen = false;
  private safeChatOpen = false;

  private activeMinigame: MinigameId = "berry-catch";
  private lastMinigameResult: MinigameResult | null = null;

  private onlineCount = 1428;
  private audioUnlocked = false;

  constructor(root: HTMLElement) {
    this.root = root;

    const initial = store.getState();
    sfx.setMuted(initial.muted);
    sfx.setBgmEnabled(initial.bgmEnabled);
    store.tickNeeds();

    this.renderShell();
    this.initWorld();
    this.bindGlobalEvents();

    store.subscribe(() => {
      this.syncUI();
      if (
        this.activeModal === "shop" ||
        this.activeModal === "bag" ||
        this.activeModal === "stamps"
      ) {
        this.renderModal();
      }
    });

    store.onToast((toast) => {
      this.showToast(toast);
    });

    this.syncUI();

    if (store.getState().critters.length === 0) {
      this.openModal("adopt");
    }

    // Periodic needs tick (every 20s)
    window.setInterval(() => {
      store.tickNeeds();
    }, 20000);

    // Cove clock (every 1s)
    window.setInterval(() => {
      const clockEl = document.getElementById("cc-clock-val");
      if (clockEl) clockEl.textContent = formatCoveTime();
    }, 1000);

    // Cozy fluctuating online critter count
    window.setInterval(() => {
      const delta = Math.floor(Math.random() * 13) - 6;
      this.onlineCount = Math.max(1340, Math.min(1585, this.onlineCount + delta));
      const el = document.getElementById("cc-online-val");
      if (el) el.textContent = this.onlineCount.toLocaleString();
    }, 9000);
  }

  private unlockAudioOnce = (): void => {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    sfx.unlock();
    const state = store.getState();
    if (state.bgmEnabled && !state.muted) {
      sfx.startBgm();
    }
  };

  private renderShell(): void {
    const tickerText = [...COVE_TICKER_NEWS, ...COVE_TICKER_NEWS]
      .map((line) => `<span>★ ${escapeHtml(line)}</span>`)
      .join("");

    const emoteButtons = EMOTES.map(
      (e) =>
        `<button type="button" class="cc-emote-btn" data-emote="${escapeHtml(
          e.icon
        )}" title="${escapeHtml(e.label)}">${e.icon}</button>`
    ).join("");

    const safeChatItems = SAFE_CHAT_PHRASES.map(
      (phrase) =>
        `<button type="button" class="cc-safechat-item" data-safechat="${escapeHtml(
          phrase
        )}">${escapeHtml(phrase)}</button>`
    ).join("");

    this.root.innerHTML = `
      <div class="cc-shell">
        <div class="cc-portal">
          <!-- Classic 2003 Top Header Bar -->
          <header class="cc-header">
            <div class="cc-brand">
              <div class="cc-logo">★ CRITTERCOVE ★</div>
              <div class="cc-tagline">EST. 2003 • ADOPT, EXPLORE &amp; PLAY!</div>
            </div>

            <div class="cc-status-strip">
              <div class="cc-pill cc-pill-gp" title="Gold Pebbles (GP)">
                <span class="cc-coin-dot">G</span>
                <span id="cc-gp-val">0</span> GP
              </div>
              <div class="cc-pill" title="Critters currently waddling around the island">
                <span class="cc-online-dot"></span>
                <span id="cc-online-val">${this.onlineCount.toLocaleString()}</span> Online
              </div>
              <div class="cc-pill" title="Cove Standard Time">
                🕒 <span id="cc-clock-val">${formatCoveTime()}</span>
              </div>
              <button type="button" id="cc-sfx-btn" class="cc-icon-toggle" title="Toggle Sound Effects">
                🔊 SFX
              </button>
              <button type="button" id="cc-bgm-btn" class="cc-icon-toggle" title="Toggle Background Music">
                🎵 BGM
              </button>
              <a href="/" class="cc-back-link">← mehmetcc</a>
            </div>
          </header>

          <!-- Classic Scrolling News Ticker -->
          <div class="cc-ticker-bar" aria-label="CritterCove News Ticker">
            <div class="cc-ticker-label">COVE NEWS</div>
            <div class="cc-ticker-track-wrap">
              <div class="cc-ticker-track">${tickerText}</div>
            </div>
          </div>

          <!-- Main 2-Column Portal Body -->
          <main class="cc-main">
            <!-- Left Sidebar (Neopets Active Pet Card) -->
            <aside class="cc-sidebar">
              <section class="cc-card">
                <div class="cc-card-header">
                  <span>🐾 Active Critter</span>
                  <span id="cc-pet-species-tag"></span>
                </div>
                <div class="cc-card-body" id="cc-pet-card-body"></div>
              </section>

              <section class="cc-card">
                <div class="cc-card-header">
                  <span>🏠 My Critters</span>
                  <span id="cc-critter-count">0/4</span>
                </div>
                <div class="cc-card-body" id="cc-critters-body"></div>
              </section>

              <section class="cc-card">
                <div class="cc-card-header">
                  <span>🧭 Quick Travel</span>
                </div>
                <div class="cc-card-body">
                  <div class="cc-room-nav" id="cc-room-nav">
                    <button type="button" class="cc-room-btn" data-room="plaza">☀️ Plaza</button>
                    <button type="button" class="cc-room-btn" data-room="cove">🌊 Tidepool</button>
                    <button type="button" class="cc-room-btn" data-room="den">🏡 My Den</button>
                    <button type="button" class="cc-room-btn" data-room="arcade">🕹️ Arcade</button>
                  </div>
                </div>
              </section>
            </aside>

            <!-- Right Main Viewport (Club Penguin Stage + Toolbar) -->
            <section class="cc-stage-col">
              <div class="cc-room-banner">
                <div class="cc-room-heading">
                  <div class="cc-room-title" id="cc-room-title">Critter Plaza</div>
                  <div class="cc-room-subtitle" id="cc-room-subtitle">The bustling heart of Critter Cove</div>
                </div>
                <div class="cc-toolbar-btns">
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-gold" id="cc-open-map">🗺️ Island Map</button>
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-green" id="cc-open-shop">🛍️ Barnaby's Shop</button>
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-pink" id="cc-open-bag">🎒 Bag &amp; Wardrobe</button>
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-purple" id="cc-open-stamps">🏆 Stamp Book</button>
                  <button type="button" class="cc-btn cc-btn-sm" id="cc-open-arcade">🎮 Arcade</button>
                </div>
              </div>

              <div class="cc-canvas-frame">
                <canvas id="world-canvas" width="800" height="520"></canvas>
              </div>

              <!-- Conditional Den Decorator Bar -->
              <div class="cc-decorator-bar" id="cc-decorator-bar" hidden></div>

              <!-- Classic Club Penguin Bottom Chat & Action Bar -->
              <div class="cc-chat-bar">
                <div class="cc-safechat-popover" id="cc-safechat-popover" hidden>
                  <div class="cc-safechat-title">💬 Safe-Chat Quick Phrases</div>
                  <div class="cc-safechat-list">${safeChatItems}</div>
                </div>

                <form class="cc-chat-row" id="cc-chat-form" autocomplete="off">
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-gold" id="cc-safechat-btn">
                    💬 Safe-Chat ▾
                  </button>
                  <input
                    type="text"
                    id="cc-chat-input"
                    class="cc-chat-input"
                    maxlength="80"
                    placeholder="Say something to the cove..."
                  />
                  <button type="submit" class="cc-btn cc-btn-sm cc-btn-green">Say!</button>
                </form>

                <div class="cc-emote-row">
                  <div class="cc-emote-bar" id="cc-emote-bar">${emoteButtons}</div>
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-cream" id="cc-jump-btn">
                    🤸 Jump / Wave
                  </button>
                </div>
              </div>
            </section>
          </main>

          <!-- Retro Footer -->
          <footer class="cc-footer">
            <span>★ Best viewed in 1024×768 • CritterCove Virtual World • Built for mehmetcc.github.io ★</span>
            <button type="button" class="cc-reset-btn" id="cc-reset-btn">Reset Save</button>
          </footer>
        </div>
      </div>

      <div id="cc-modal-root"></div>
      <div class="cc-toast-stack" id="cc-toast-stack" aria-live="polite"></div>
    `;
  }

  private initWorld(): void {
    const canvas = document.getElementById("world-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;

    this.world = new WorldEngine(canvas, {
      onOpenShop: () => {
        sfx.click();
        this.openModal("shop");
      },
      onOpenMinigame: (game: MinigameId) => {
        sfx.click();
        this.activeMinigame = game;
        this.lastMinigameResult = null;
        this.openModal("arcade");
      },
      onToggleDecorate: () => {
        this.toggleDecorateMode();
      },
      onRoomChanged: (room: RoomId) => {
        if (room !== "den" && this.decorateMode) {
          this.decorateMode = false;
          this.selectedFurnitureId = null;
        }
        this.syncUI();
      },
    });
    this.world.start();
  }

  private bindGlobalEvents(): void {
    window.addEventListener("pointerdown", this.unlockAudioOnce, { passive: true });
    window.addEventListener("keydown", this.unlockAudioOnce, { passive: true });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.safeChatOpen) {
          this.safeChatOpen = false;
          this.syncPopovers();
        } else if (this.foodPopoverOpen) {
          this.foodPopoverOpen = false;
          this.syncSidebar(store.getState());
        } else if (this.activeModal && this.canDismissModal()) {
          this.closeModal();
        }
      }
    });

    // Header toggles
    document.getElementById("cc-sfx-btn")?.addEventListener("click", () => {
      this.unlockAudioOnce();
      const muted = store.toggleMute();
      sfx.setMuted(muted);
      if (!muted) sfx.click();
    });

    document.getElementById("cc-bgm-btn")?.addEventListener("click", () => {
      this.unlockAudioOnce();
      const enabled = store.toggleBgm();
      sfx.setBgmEnabled(enabled);
      if (enabled && !store.getState().muted) {
        sfx.startBgm();
      } else {
        sfx.stopBgm();
      }
      sfx.click();
    });

    // Room quick-nav
    document.getElementById("cc-room-nav")?.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-room]");
      if (!btn) return;
      const room = btn.dataset.room as RoomId;
      this.goToRoom(room);
    });

    // Stage toolbar buttons
    document.getElementById("cc-open-map")?.addEventListener("click", () => {
      sfx.click();
      this.openModal("map");
    });
    document.getElementById("cc-open-shop")?.addEventListener("click", () => {
      sfx.click();
      this.barnabyQuoteIdx = (this.barnabyQuoteIdx + 1) % BARNABY_QUOTES.length;
      this.openModal("shop");
    });
    document.getElementById("cc-open-bag")?.addEventListener("click", () => {
      sfx.click();
      this.openModal("bag");
    });
    document.getElementById("cc-open-stamps")?.addEventListener("click", () => {
      sfx.click();
      this.openModal("stamps");
    });
    document.getElementById("cc-open-arcade")?.addEventListener("click", () => {
      sfx.click();
      this.lastMinigameResult = null;
      this.openModal("arcade");
    });

    // Chat form
    document.getElementById("cc-chat-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("cc-chat-input") as HTMLInputElement | null;
      if (!input) return;
      const text = input.value.trim();
      if (!text) return;
      this.world?.say(text);
      input.value = "";
      this.safeChatOpen = false;
      this.syncPopovers();
    });

    // Safe-chat toggle & selection
    document.getElementById("cc-safechat-btn")?.addEventListener("click", () => {
      sfx.click();
      this.safeChatOpen = !this.safeChatOpen;
      this.syncPopovers();
    });

    document.getElementById("cc-safechat-popover")?.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-safechat]");
      if (!btn) return;
      const phrase = btn.dataset.safechat;
      if (phrase) {
        this.world?.say(phrase);
      }
      this.safeChatOpen = false;
      this.syncPopovers();
    });

    // Emote bar
    document.getElementById("cc-emote-bar")?.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-emote]");
      if (!btn) return;
      const icon = btn.dataset.emote;
      if (icon) {
        sfx.emote();
        this.world?.emote(icon);
      }
    });

    // Jump / Wave
    document.getElementById("cc-jump-btn")?.addEventListener("click", () => {
      sfx.pop();
      this.world?.triggerCritterJump();
    });

    // Reset Save
    document.getElementById("cc-reset-btn")?.addEventListener("click", () => {
      const confirmed = window.confirm(
        "Reset your CritterCove save? All critters, GP, items, and stamps will be cleared."
      );
      if (!confirmed) return;
      sfx.click();
      this.decorateMode = false;
      this.selectedFurnitureId = null;
      this.world?.setDecorateMode(false, null);
      store.resetSave();
      this.world?.setRoom("plaza");
      this.openModal("adopt");
    });

    // Delegated clicks inside sidebar
    document.getElementById("cc-pet-card-body")?.addEventListener("click", (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
      if (!target) return;
      const action = target.dataset.action;

      if (action === "pet") {
        const res = store.petActiveCritter();
        if (res.ok) {
          sfx.pet();
          this.world?.emote("💖");
        }
      } else if (action === "toggle-feed") {
        sfx.click();
        this.foodPopoverOpen = !this.foodPopoverOpen;
        this.syncSidebar(store.getState());
      } else if (action === "feed-item") {
        const itemId = target.dataset.itemId;
        if (itemId) {
          const res = store.feedActiveCritter(itemId);
          if (res.ok) {
            sfx.feed();
            this.world?.emote(res.favorite ? "🌟" : "😋");
          }
        }
        this.foodPopoverOpen = false;
        this.syncSidebar(store.getState());
      } else if (action === "nap") {
        const res = store.napActiveCritter();
        if (res.ok) {
          sfx.pet();
          this.world?.emote("💤");
        }
      } else if (action === "open-shop-food") {
        sfx.click();
        this.foodPopoverOpen = false;
        this.shopTab = "food";
        this.openModal("shop");
      }
    });

    document.getElementById("cc-critters-body")?.addEventListener("click", (e) => {
      const chip = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-critter-id]");
      if (chip?.dataset.critterId) {
        sfx.click();
        store.setActiveCritter(chip.dataset.critterId);
        this.world?.triggerCritterJump();
        return;
      }

      const adoptBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-open-adopt]");
      if (adoptBtn) {
        sfx.click();
        this.openModal("adopt");
      }
    });

    // Delegated clicks inside Den Decorator Bar
    document.getElementById("cc-decorator-bar")?.addEventListener("click", (e) => {
      const furnBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-select-furn]");
      if (furnBtn?.dataset.selectFurn) {
        sfx.click();
        const id = furnBtn.dataset.selectFurn;
        this.selectedFurnitureId = this.selectedFurnitureId === id ? null : id;
        this.world?.setSelectedFurnitureItem(this.selectedFurnitureId);
        this.syncDecoratorBar(store.getState());
        return;
      }

      if ((e.target as HTMLElement).closest("[data-done-decorate]")) {
        sfx.click();
        this.setDecorateMode(false);
        return;
      }

      if ((e.target as HTMLElement).closest("[data-buy-furn]")) {
        sfx.click();
        this.shopTab = "furniture";
        this.openModal("shop");
      }
    });
  }

  private goToRoom(room: RoomId): void {
    sfx.door();
    if (room !== "den" && this.decorateMode) {
      this.setDecorateMode(false);
    }
    this.world?.setRoom(room);
    this.syncUI();
  }

  private toggleDecorateMode(): void {
    this.setDecorateMode(!this.decorateMode);
  }

  private setDecorateMode(active: boolean): void {
    const state = store.getState();
    if (active && state.currentRoom !== "den") {
      this.world?.setRoom("den");
    }
    this.decorateMode = active;
    if (active) {
      // Auto-select first owned furniture item if available
      const ownedFurn = this.getOwnedFurniture(store.getState());
      this.selectedFurnitureId = ownedFurn[0]?.id ?? null;
    } else {
      this.selectedFurnitureId = null;
    }
    this.world?.setDecorateMode(this.decorateMode, this.selectedFurnitureId);
    this.syncDecoratorBar(store.getState());
  }

  private getOwnedFoods(state: GameState): { id: string; count: number }[] {
    return Object.entries(state.inventory)
      .filter(([id, count]) => count > 0 && ITEMS_BY_ID[id]?.category === "food")
      .map(([id, count]) => ({ id, count }));
  }

  private getOwnedFurniture(state: GameState): { id: string; count: number }[] {
    return Object.entries(state.inventory)
      .filter(([id, count]) => count > 0 && ITEMS_BY_ID[id]?.category === "furniture")
      .map(([id, count]) => ({ id, count }));
  }

  private syncPopovers(): void {
    const sc = document.getElementById("cc-safechat-popover");
    if (sc) sc.hidden = !this.safeChatOpen;
  }

  private syncUI(): void {
    const state = store.getState();

    // Header pills
    const gpEl = document.getElementById("cc-gp-val");
    if (gpEl) gpEl.textContent = state.gp.toLocaleString();

    const sfxBtn = document.getElementById("cc-sfx-btn");
    if (sfxBtn) {
      sfxBtn.textContent = state.muted ? "🔇 SFX" : "🔊 SFX";
      sfxBtn.classList.toggle("is-off", state.muted);
    }

    const bgmBtn = document.getElementById("cc-bgm-btn");
    if (bgmBtn) {
      const bgmOn = state.bgmEnabled && !state.muted;
      bgmBtn.textContent = bgmOn ? "🎵 BGM" : "🎵 Off";
      bgmBtn.classList.toggle("is-off", !bgmOn);
    }

    // Room banner & quick nav
    const room = ROOMS[state.currentRoom] ?? ROOMS.plaza;
    const titleEl = document.getElementById("cc-room-title");
    const subEl = document.getElementById("cc-room-subtitle");
    if (titleEl) titleEl.textContent = room.name;
    if (subEl) subEl.textContent = room.subtitle;

    document.querySelectorAll<HTMLButtonElement>("#cc-room-nav [data-room]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.room === state.currentRoom);
    });

    this.syncSidebar(state);
    this.syncDecoratorBar(state);
  }

  private syncSidebar(state: GameState): void {
    const critter = store.getActiveCritter();
    const speciesTag = document.getElementById("cc-pet-species-tag");
    const body = document.getElementById("cc-pet-card-body");
    const countEl = document.getElementById("cc-critter-count");
    const crittersBody = document.getElementById("cc-critters-body");

    if (countEl) countEl.textContent = `${state.critters.length}/4`;

    if (body) {
      if (!critter) {
        if (speciesTag) speciesTag.textContent = "";
        body.innerHTML = `
          <div class="cc-empty-state" style="padding: 14px 8px;">
            No critter yet!<br/>Adopt your first pal!
          </div>
        `;
      } else {
        const sp = SPECIES[critter.species];
        if (speciesTag) speciesTag.textContent = sp.name;

        const hatItem = critter.equippedHat ? ITEMS_BY_ID[critter.equippedHat] : null;
        const xpMax = critter.level * 100;
        const xpPct = Math.min(100, Math.round((critter.xp / xpMax) * 100));
        const hungerPct = Math.round(critter.hunger);
        const happyPct = Math.round(critter.happiness);
        const energyPct = Math.round(critter.energy);

        const ownedFoods = this.getOwnedFoods(state);
        const foodPopoverHtml = this.foodPopoverOpen
          ? `
            <div class="cc-food-popover">
              <div class="cc-food-popover-title">
                <span>🍓 Quick Feed</span>
                <button type="button" class="cc-reset-btn" style="color:#1e40af;border-color:#93c5fd;" data-action="toggle-feed">✕</button>
              </div>
              <div class="cc-food-popover-list">
                ${
                  ownedFoods.length === 0
                    ? `<button type="button" class="cc-food-row-btn" data-action="open-shop-food">
                        <span>Out of snacks! Visit Barnaby's 🛍️</span>
                      </button>`
                    : ownedFoods
                        .map(({ id, count }) => {
                          const item = ITEMS_BY_ID[id];
                          const isFav = sp.favoriteFood === id;
                          return `
                            <button type="button" class="cc-food-row-btn" data-action="feed-item" data-item-id="${escapeHtml(
                              id
                            )}">
                              <span>${item.icon} ${escapeHtml(item.name)}${isFav ? " ⭐" : ""}</span>
                              <span>x${count}</span>
                            </button>
                          `;
                        })
                        .join("")
                }
              </div>
            </div>
          `
          : "";

        body.innerHTML = `
          <div class="cc-portrait-box">
            <span class="cc-portrait-lvl">Lv.${critter.level}</span>
            ${
              hatItem
                ? `<span class="cc-portrait-hat" title="${escapeHtml(hatItem.name)}">${hatItem.icon}</span>`
                : ""
            }
            <img class="cc-portrait-img" src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(
          critter.name
        )}" />
          </div>

          <div class="cc-pet-identity">
            <div class="cc-pet-name-pill" style="background:${escapeHtml(critter.badgeColor)};">
              ${escapeHtml(critter.name)}
            </div>
            <div class="cc-pet-meta">${escapeHtml(sp.name)} • ${escapeHtml(sp.title)}</div>
            <div class="cc-mood-badge">${getMoodLabel(critter)}</div>
          </div>

          <div class="cc-xp-row">
            <div class="cc-stat-label-row">
              <span>⭐ XP</span>
              <span>${critter.xp} / ${xpMax}</span>
            </div>
            <div class="cc-bar-track">
              <div class="cc-bar-fill cc-bar-xp" style="width:${xpPct}%;"></div>
            </div>
          </div>

          <div class="cc-stat-list">
            <div>
              <div class="cc-stat-label-row">
                <span>🍓 Hunger</span>
                <span>${hungerPct}%</span>
              </div>
              <div class="cc-bar-track">
                <div class="cc-bar-fill cc-bar-hunger" style="width:${hungerPct}%;"></div>
              </div>
            </div>

            <div>
              <div class="cc-stat-label-row">
                <span>💖 Happiness</span>
                <span>${happyPct}%</span>
              </div>
              <div class="cc-bar-track">
                <div class="cc-bar-fill cc-bar-happy" style="width:${happyPct}%;"></div>
              </div>
            </div>

            <div>
              <div class="cc-stat-label-row">
                <span>⚡ Energy</span>
                <span>${energyPct}%</span>
              </div>
              <div class="cc-bar-track">
                <div class="cc-bar-fill cc-bar-energy" style="width:${energyPct}%;"></div>
              </div>
            </div>
          </div>

          <div class="cc-quick-actions">
            <button type="button" class="cc-btn cc-btn-pink" data-action="pet">Pet ♥</button>
            <button type="button" class="cc-btn cc-btn-gold" data-action="toggle-feed">Feed 🍓</button>
            <button type="button" class="cc-btn cc-btn-purple" data-action="nap">Nap 💤</button>
            ${foodPopoverHtml}
          </div>
        `;
      }
    }

    if (crittersBody) {
      const switcherHtml = state.critters
        .map((c) => {
          const sp = SPECIES[c.species];
          const isActive = c.id === critter?.id;
          return `
            <button type="button" class="cc-switcher-chip ${
              isActive ? "is-active" : ""
            }" data-critter-id="${escapeHtml(c.id)}" title="Switch to ${escapeHtml(c.name)}">
              <img src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(sp.name)}" />
              <span>${escapeHtml(c.name)}</span>
            </button>
          `;
        })
        .join("");

      const canAdoptMore = state.critters.length < 4;
      crittersBody.innerHTML = `
        <div class="cc-switcher-grid">${switcherHtml}</div>
        <button
          type="button"
          class="cc-btn cc-btn-sm cc-btn-green"
          style="width:100%;"
          data-open-adopt="1"
          ${canAdoptMore ? "" : "disabled"}
        >
          ${canAdoptMore ? "✨ Adopt New Critter" : "★ Full Squad (4/4)"}
        </button>
      `;
    }
  }

  private syncDecoratorBar(state: GameState): void {
    const bar = document.getElementById("cc-decorator-bar");
    if (!bar) return;

    const visible = state.currentRoom === "den" && this.decorateMode;
    bar.hidden = !visible;
    if (!visible) return;

    const ownedFurn = this.getOwnedFurniture(state);
    if (
      this.selectedFurnitureId &&
      !ownedFurn.some((f) => f.id === this.selectedFurnitureId)
    ) {
      this.selectedFurnitureId = ownedFurn[0]?.id ?? null;
      this.world?.setSelectedFurnitureItem(this.selectedFurnitureId);
    }

    const chips = ownedFurn.length
      ? ownedFurn
          .map(({ id, count }) => {
            const item = ITEMS_BY_ID[id];
            const selected = this.selectedFurnitureId === id;
            return `
              <button
                type="button"
                class="cc-furn-chip ${selected ? "is-selected" : ""}"
                data-select-furn="${escapeHtml(id)}"
              >
                <span>${item.icon}</span>
                <span>${escapeHtml(item.name)} (x${count})</span>
              </button>
            `;
          })
          .join("")
      : `<span style="font-size:0.8rem;font-weight:700;color:#92400e;">No spare furniture in bag!</span>
         <button type="button" class="cc-btn cc-btn-sm cc-btn-green" data-buy-furn="1">🛍️ Shop Furniture</button>`;

    bar.innerHTML = `
      <div class="cc-decorator-top">
        <div class="cc-decorator-title">
          🪑 Den Decorator Mode — Click floor to place • Drag to move • Right-click to stow
        </div>
        <button type="button" class="cc-btn cc-btn-sm cc-btn-gold" data-done-decorate="1">
          ✓ Done Decorating
        </button>
      </div>
      <div class="cc-decorator-items">${chips}</div>
    `;
  }

  // =========================================================================
  // Modals
  // =========================================================================

  private canDismissModal(): boolean {
    if (this.activeModal === "adopt" && store.getState().critters.length === 0) {
      return false;
    }
    return true;
  }

  private openModal(kind: Exclude<ModalKind, null>): void {
    if (this.minigameHost) {
      this.minigameHost.stop();
      this.minigameHost = null;
    }

    this.activeModal = kind;
    this.safeChatOpen = false;
    this.foodPopoverOpen = false;
    this.syncPopovers();

    if (kind === "adopt") {
      this.adoptSpecies = "pebblin";
      this.adoptName =
        RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
      this.adoptBadgeColor =
        BADGE_COLORS[Math.floor(Math.random() * BADGE_COLORS.length)];
    }

    this.renderModal();
  }

  private closeModal(): void {
    if (!this.canDismissModal()) return;
    if (this.minigameHost) {
      this.minigameHost.stop();
      this.minigameHost = null;
    }
    this.activeModal = null;
    const root = document.getElementById("cc-modal-root");
    if (root) root.innerHTML = "";
  }

  private renderModal(): void {
    const root = document.getElementById("cc-modal-root");
    if (!root) return;

    if (!this.activeModal) {
      root.innerHTML = "";
      return;
    }

    const dismissible = this.canDismissModal();
    let title = "";
    let bodyHtml = "";
    let isWide = false;

    switch (this.activeModal) {
      case "adopt":
        title = "🐾 CritterCove Adoption Center";
        bodyHtml = this.buildAdoptModalBody();
        break;
      case "map":
        title = "🗺️ CritterCove Island Map";
        bodyHtml = this.buildMapModalBody();
        isWide = true;
        break;
      case "shop":
        title = "🛍️ Barnaby's General Store";
        bodyHtml = this.buildShopModalBody();
        isWide = true;
        break;
      case "bag":
        title = "🎒 Backpack & Hat Wardrobe";
        bodyHtml = this.buildBagModalBody();
        isWide = true;
        break;
      case "stamps":
        title = "🏆 CritterCove Stamp Book";
        bodyHtml = this.buildStampsModalBody();
        isWide = true;
        break;
      case "arcade":
        title = "🕹️ Fizzpop Arcade Cabinet";
        bodyHtml = this.buildArcadeModalBody();
        isWide = true;
        break;
    }

    root.innerHTML = `
      <div class="cc-modal-backdrop" id="cc-modal-backdrop">
        <div class="cc-modal ${isWide ? "cc-modal-wide" : ""}" role="dialog" aria-modal="true">
          <div class="cc-modal-header">
            <div class="cc-modal-title">${title}</div>
            ${
              dismissible
                ? `<button type="button" class="cc-modal-close" id="cc-modal-close" aria-label="Close">✕</button>`
                : ""
            }
          </div>
          <div class="cc-modal-body" id="cc-modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;

    this.bindModalEvents();
  }

  private buildAdoptModalBody(): string {
    const isFirst = store.getState().critters.length === 0;
    const speciesCards = SPECIES_LIST.map((sp) => {
      const selected = sp.id === this.adoptSpecies;
      return `
        <button
          type="button"
          class="cc-species-card ${selected ? "is-selected" : ""}"
          data-species="${sp.id}"
        >
          <img src="${escapeHtml(sp.sprite)}" alt="${escapeHtml(sp.name)}" />
          <div>
            <div class="cc-species-name">${escapeHtml(sp.name)}</div>
            <div class="cc-species-title">${escapeHtml(sp.title)}</div>
            <div class="cc-species-desc">${escapeHtml(sp.description)}</div>
          </div>
        </button>
      `;
    }).join("");

    const swatches = BADGE_COLORS.map(
      (hex) => `
        <button
          type="button"
          class="cc-swatch ${hex === this.adoptBadgeColor ? "is-selected" : ""}"
          style="background:${hex};"
          data-badge-color="${hex}"
          aria-label="Badge color ${hex}"
        ></button>
      `
    ).join("");

    return `
      <div class="cc-adopt-intro">
        ${
          isFirst
            ? "★ Welcome to CritterCove! Pick your very first virtual critter to start exploring, decorating, and earning GP!"
            : "★ Ready to grow your Critter squad? Choose a new buddy to join your Cove adventures!"
        }
      </div>

      <div class="cc-species-grid">${speciesCards}</div>

      <form class="cc-adopt-form" id="cc-adopt-form" autocomplete="off">
        <div class="cc-form-row">
          <label class="cc-form-label" for="cc-adopt-name-input">Critter Name:</label>
          <input
            id="cc-adopt-name-input"
            type="text"
            class="cc-text-input"
            maxlength="18"
            value="${escapeHtml(this.adoptName)}"
            placeholder="Enter a cute name..."
            required
          />
          <button type="button" class="cc-btn cc-btn-sm cc-btn-cream" id="cc-random-name-btn">
            🎲 Random
          </button>
        </div>

        <div class="cc-form-row">
          <span class="cc-form-label">Nameplate Color:</span>
          <div class="cc-color-swatches">${swatches}</div>
        </div>

        <div class="cc-form-row" style="justify-content:flex-end;margin-top:4px;">
          <button type="submit" class="cc-btn cc-btn-lg cc-btn-gold">
            ★ Adopt Critter! ★
          </button>
        </div>
      </form>
    `;
  }

  private buildMapModalBody(): string {
    const currentRoom = store.getState().currentRoom;
    const pins = MAP_PINS.map((pin) => {
      const isHere = pin.room === currentRoom;
      return `
        <button
          type="button"
          class="cc-map-pin ${isHere ? "is-here" : ""}"
          style="left:${pin.left};top:${pin.top};"
          data-map-room="${pin.room}"
        >
          <span>${pin.icon}</span>
          <span>${escapeHtml(pin.label)}${isHere ? " (Here)" : ""}</span>
        </button>
      `;
    }).join("");

    return `
      <div class="cc-map-stage">
        <img
          class="cc-map-img"
          src="/creatures/assets/island-map.png"
          alt="CritterCove Island Map"
        />
        ${pins}
      </div>
      <div style="margin-top:10px;text-align:center;font-size:0.82rem;font-weight:700;color:#3b527a;">
        Click any glowing landmark pin to waddle straight there!
      </div>
    `;
  }

  private buildShopModalBody(): string {
    const state = store.getState();
    const items = SHOP_ITEMS.filter((it) => it.category === this.shopTab);
    const quote = BARNABY_QUOTES[this.barnabyQuoteIdx % BARNABY_QUOTES.length];

    const cards = items
      .map((item) => {
        const ownedHat =
          item.category === "hat" && state.ownedHats.includes(item.id);
        const canAfford = state.gp >= item.price;
        const ownedCount = state.inventory[item.id] ?? 0;

        const stats: string[] = [];
        if (item.hunger) stats.push(`+${item.hunger} Hunger`);
        if (item.happiness) stats.push(`+${item.happiness} Happy`);
        if (item.energy) stats.push(`+${item.energy} Energy`);

        return `
          <div class="cc-item-card">
            <div>
              <div class="cc-item-top">
                <div class="cc-item-icon">${item.icon}</div>
                <div>
                  <div class="cc-item-name">${escapeHtml(item.name)}</div>
                  ${
                    ownedCount > 0 && item.category !== "hat"
                      ? `<div style="font-size:0.7rem;font-weight:800;color:#2563eb;">In bag: ${ownedCount}</div>`
                      : ""
                  }
                </div>
              </div>
              <div class="cc-item-desc" style="margin-top:6px;">${escapeHtml(
                item.description
              )}</div>
              ${
                stats.length
                  ? `<div class="cc-item-stats" style="margin-top:6px;">${stats
                      .map((s) => `<span class="cc-stat-chip">${s}</span>`)
                      .join("")}</div>`
                  : ""
              }
            </div>
            <div class="cc-item-footer">
              <span class="cc-price-tag">🪙 ${item.price} GP</span>
              ${
                ownedHat
                  ? `<button type="button" class="cc-btn cc-btn-sm cc-btn-cream" disabled>✓ Owned</button>`
                  : `<button type="button" class="cc-btn cc-btn-sm cc-btn-gold" data-buy-id="${escapeHtml(
                      item.id
                    )}" ${canAfford ? "" : "disabled"}>Buy</button>`
              }
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="cc-shopkeeper-banner">
        <img
          class="cc-shopkeeper-img"
          src="/creatures/assets/shopkeeper-barnaby.png"
          alt="Barnaby the Shopkeeper"
        />
        <div class="cc-shopkeeper-bubble">
          <div class="cc-shopkeeper-name">Barnaby's General Store • Your Wallet: 🪙 ${state.gp.toLocaleString()} GP</div>
          <div class="cc-shopkeeper-quote">"${escapeHtml(quote)}"</div>
        </div>
      </div>

      <div class="cc-tabs">
        <button type="button" class="cc-tab-btn ${
          this.shopTab === "food" ? "is-active" : ""
        }" data-shop-tab="food">🍓 Food</button>
        <button type="button" class="cc-tab-btn ${
          this.shopTab === "hat" ? "is-active" : ""
        }" data-shop-tab="hat">🎩 Hats &amp; Gear</button>
        <button type="button" class="cc-tab-btn ${
          this.shopTab === "furniture" ? "is-active" : ""
        }" data-shop-tab="furniture">🪑 Den Furniture</button>
      </div>

      <div class="cc-item-grid">${cards}</div>
    `;
  }

  private buildBagModalBody(): string {
    const state = store.getState();
    const critter = store.getActiveCritter();
    const sp = critter ? SPECIES[critter.species] : null;

    let content = "";

    if (this.bagTab === "food") {
      const foods = this.getOwnedFoods(state);
      if (foods.length === 0) {
        content = `
          <div class="cc-empty-state">
            Your Food Pouch is empty! Grab a free slice from the Giant Jelly at Tidepool Cove or visit Barnaby's Shop.
          </div>
        `;
      } else {
        content = `<div class="cc-item-grid">${foods
          .map(({ id, count }) => {
            const item = ITEMS_BY_ID[id];
            const isFav = sp?.favoriteFood === id;
            const stats: string[] = [];
            if (item.hunger) stats.push(`+${item.hunger} Hunger`);
            if (item.happiness) stats.push(`+${item.happiness} Happy`);
            if (item.energy) stats.push(`+${item.energy} Energy`);

            return `
              <div class="cc-item-card">
                <div>
                  <div class="cc-item-top">
                    <div class="cc-item-icon">${item.icon}</div>
                    <div>
                      <div class="cc-item-name">${escapeHtml(item.name)}</div>
                      <div style="font-size:0.72rem;font-weight:800;color:#2563eb;">
                        Owned: x${count}${isFav ? " • ⭐ Favorite!" : ""}
                      </div>
                    </div>
                  </div>
                  <div class="cc-item-stats" style="margin-top:6px;">
                    ${stats.map((s) => `<span class="cc-stat-chip">${s}</span>`).join("")}
                  </div>
                </div>
                <div class="cc-item-footer">
                  <span style="font-size:0.74rem;font-weight:700;color:#4b6594;">For ${escapeHtml(
                    critter?.name ?? "Critter"
                  )}</span>
                  <button type="button" class="cc-btn cc-btn-sm cc-btn-green" data-bag-feed="${escapeHtml(
                    id
                  )}">Feed 🍓</button>
                </div>
              </div>
            `;
          })
          .join("")}</div>`;
      }
    } else if (this.bagTab === "hat") {
      if (state.ownedHats.length === 0) {
        content = `
          <div class="cc-empty-state">
            No hats in your Wardrobe yet! Visit Barnaby's General Store to pick up a Propeller Cap, Crown, or Cool Shades!
          </div>
        `;
      } else {
        content = `<div class="cc-item-grid">${state.ownedHats
          .map((hatId) => {
            const item = ITEMS_BY_ID[hatId];
            if (!item) return "";
            const equipped = critter?.equippedHat === hatId;
            return `
              <div class="cc-item-card">
                <div>
                  <div class="cc-item-top">
                    <div class="cc-item-icon">${item.icon}</div>
                    <div>
                      <div class="cc-item-name">${escapeHtml(item.name)}</div>
                      <div style="font-size:0.72rem;font-weight:800;color:${
                        equipped ? "#15803d" : "#4b6594"
                      };">${equipped ? "★ Currently Wearing" : "In Wardrobe"}</div>
                    </div>
                  </div>
                  <div class="cc-item-desc" style="margin-top:6px;">${escapeHtml(
                    item.description
                  )}</div>
                </div>
                <div class="cc-item-footer" style="justify-content:flex-end;">
                  <button
                    type="button"
                    class="cc-btn cc-btn-sm ${equipped ? "cc-btn-cream" : "cc-btn-pink"}"
                    data-equip-hat="${equipped ? "" : escapeHtml(hatId)}"
                  >
                    ${equipped ? "Unequip" : "Wear Hat"}
                  </button>
                </div>
              </div>
            `;
          })
          .join("")}</div>`;
      }
    } else {
      const furn = this.getOwnedFurniture(state);
      const placedCount = state.denFurniture.length;
      content = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;background:#fffbeb;border:2px solid #f59e0b;border-radius:12px;padding:9px 12px;">
          <span style="font-size:0.84rem;font-weight:800;color:#78350f;">
            🏡 Placed in Den: ${placedCount} • Stored in Bag: ${furn.reduce((a, b) => a + b.count, 0)}
          </span>
          <button type="button" class="cc-btn cc-btn-sm cc-btn-gold" data-jump-decorate="1">
            🪑 Open Den Decorator!
          </button>
        </div>
        ${
          furn.length === 0
            ? `<div class="cc-empty-state">No spare furniture in your bag. Buy cozy pieces from Barnaby's Shop or stow placed ones in your Den!</div>`
            : `<div class="cc-item-grid">${furn
                .map(({ id, count }) => {
                  const item = ITEMS_BY_ID[id];
                  return `
                    <div class="cc-item-card">
                      <div class="cc-item-top">
                        <div class="cc-item-icon">${item.icon}</div>
                        <div>
                          <div class="cc-item-name">${escapeHtml(item.name)}</div>
                          <div style="font-size:0.72rem;font-weight:800;color:#2563eb;">Stored: x${count}</div>
                        </div>
                      </div>
                      <div class="cc-item-desc">${escapeHtml(item.description)}</div>
                    </div>
                  `;
                })
                .join("")}</div>`
        }
      `;
    }

    return `
      <div class="cc-tabs">
        <button type="button" class="cc-tab-btn ${
          this.bagTab === "food" ? "is-active" : ""
        }" data-bag-tab="food">🍓 Food Pouch</button>
        <button type="button" class="cc-tab-btn ${
          this.bagTab === "hat" ? "is-active" : ""
        }" data-bag-tab="hat">🎩 Wardrobe</button>
        <button type="button" class="cc-tab-btn ${
          this.bagTab === "furniture" ? "is-active" : ""
        }" data-bag-tab="furniture">🪑 Den Furniture</button>
      </div>
      ${content}
    `;
  }

  private buildStampsModalBody(): string {
    const unlocked = new Set(store.getState().unlockedStamps);
    const total = STAMPS.length;
    const count = unlocked.size;
    const pct = Math.round((count / total) * 100);

    const grid = STAMPS.map((st) => {
      const isUnlocked = unlocked.has(st.id);
      return `
        <div class="cc-stamp-card ${isUnlocked ? "is-unlocked" : "is-locked"}">
          <div class="cc-stamp-medal">${st.icon}</div>
          <div class="cc-stamp-name">${escapeHtml(st.name)}</div>
          <div class="cc-stamp-desc">${escapeHtml(st.description)}</div>
          <div class="cc-stamp-reward">${
            isUnlocked ? "✓ Earned!" : `Reward: +${st.rewardGp} GP`
          }</div>
        </div>
      `;
    }).join("");

    return `
      <div class="cc-stamp-summary">
        <span>🏆 Stamps Collected: ${count} / ${total} (${pct}%)</span>
        <div class="cc-bar-track" style="width:180px;">
          <div class="cc-bar-fill cc-bar-hunger" style="width:${pct}%;"></div>
        </div>
      </div>
      <div class="cc-stamp-grid">${grid}</div>
    `;
  }

  private buildArcadeModalBody(): string {
    const state = store.getState();
    const highScore = state.stats.highScores[this.activeMinigame] ?? 0;

    const tabs = MINIGAME_META.map(
      (g) => `
        <button
          type="button"
          class="cc-tab-btn ${this.activeMinigame === g.id ? "is-active" : ""}"
          data-arcade-game="${g.id}"
        >
          ${g.icon} ${escapeHtml(g.label)}
        </button>
      `
    ).join("");

    const resultBanner = this.lastMinigameResult
      ? `
        <div class="cc-arcade-result">
          <div class="cc-arcade-result-text">
            ${this.lastMinigameResult.isNewHigh ? "🏆 NEW HIGH SCORE! " : "🎉 Great Run! "}
            Score: ${this.lastMinigameResult.score} • Earned +${this.lastMinigameResult.gpEarned} GP!
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="cc-btn cc-btn-sm cc-btn-green" id="cc-arcade-replay">
              🔄 Play Again
            </button>
            <button type="button" class="cc-btn cc-btn-sm cc-btn-cream" id="cc-arcade-back">
              Back to Cove
            </button>
          </div>
        </div>
      `
      : "";

    return `
      <div class="cc-arcade-top">
        <div class="cc-tabs" style="margin-bottom:0;border-bottom:none;padding-bottom:0;">${tabs}</div>
        <div class="cc-pill cc-pill-gp">🏆 High Score: <span id="cc-arcade-best">${highScore}</span></div>
      </div>

      <div class="cc-arcade-canvas-wrap">
        <canvas id="minigame-canvas" width="640" height="420"></canvas>
      </div>

      <div id="cc-arcade-result-slot">${resultBanner}</div>
    `;
  }

  private bindModalEvents(): void {
    const backdrop = document.getElementById("cc-modal-backdrop");
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop && this.canDismissModal()) {
        sfx.click();
        this.closeModal();
      }
    });

    document.getElementById("cc-modal-close")?.addEventListener("click", () => {
      sfx.click();
      this.closeModal();
    });

    const body = document.getElementById("cc-modal-body");
    if (!body) return;

    if (this.activeModal === "adopt") {
      body.querySelectorAll<HTMLButtonElement>("[data-species]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.click();
          const nameInput = document.getElementById(
            "cc-adopt-name-input"
          ) as HTMLInputElement | null;
          if (nameInput) this.adoptName = nameInput.value;
          this.adoptSpecies = btn.dataset.species as SpeciesId;
          this.renderModal();
        });
      });

      body.querySelectorAll<HTMLButtonElement>("[data-badge-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.click();
          const nameInput = document.getElementById(
            "cc-adopt-name-input"
          ) as HTMLInputElement | null;
          if (nameInput) this.adoptName = nameInput.value;
          this.adoptBadgeColor = btn.dataset.badgeColor ?? BADGE_COLORS[0];
          this.renderModal();
        });
      });

      document.getElementById("cc-random-name-btn")?.addEventListener("click", () => {
        sfx.pop();
        const pick =
          RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
        this.adoptName = pick;
        const nameInput = document.getElementById(
          "cc-adopt-name-input"
        ) as HTMLInputElement | null;
        if (nameInput) nameInput.value = pick;
      });

      document.getElementById("cc-adopt-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const nameInput = document.getElementById(
          "cc-adopt-name-input"
        ) as HTMLInputElement | null;
        const finalName = (nameInput?.value ?? this.adoptName).trim();
        if (!finalName) return;
        this.unlockAudioOnce();
        store.adoptCritter(finalName, this.adoptSpecies, this.adoptBadgeColor);
        sfx.stamp();
        this.activeModal = null;
        const modalRoot = document.getElementById("cc-modal-root");
        if (modalRoot) modalRoot.innerHTML = "";
        this.world?.triggerCritterJump();
        this.world?.emote("🎉");
      });
    } else if (this.activeModal === "map") {
      body.querySelectorAll<HTMLButtonElement>("[data-map-room]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const room = btn.dataset.mapRoom as RoomId;
          this.closeModal();
          this.goToRoom(room);
        });
      });
    } else if (this.activeModal === "shop") {
      body.querySelectorAll<HTMLButtonElement>("[data-shop-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.click();
          this.shopTab = btn.dataset.shopTab as ShopTab;
          this.renderModal();
        });
      });

      body.querySelectorAll<HTMLButtonElement>("[data-buy-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.buyId;
          if (!id) return;
          const res = store.buyItem(id);
          if (res.ok) {
            sfx.coin();
          } else {
            sfx.bad();
          }
        });
      });
    } else if (this.activeModal === "bag") {
      body.querySelectorAll<HTMLButtonElement>("[data-bag-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.click();
          this.bagTab = btn.dataset.bagTab as BagTab;
          this.renderModal();
        });
      });

      body.querySelectorAll<HTMLButtonElement>("[data-bag-feed]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.bagFeed;
          if (!id) return;
          const res = store.feedActiveCritter(id);
          if (res.ok) {
            sfx.feed();
            this.world?.emote(res.favorite ? "🌟" : "😋");
          }
        });
      });

      body.querySelectorAll<HTMLButtonElement>("[data-equip-hat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const hatId = btn.dataset.equipHat || null;
          const res = store.equipHat(hatId);
          if (res.ok) {
            sfx.click();
            this.world?.triggerCritterJump();
          }
        });
      });

      body.querySelector("[data-jump-decorate]")?.addEventListener("click", () => {
        sfx.door();
        this.closeModal();
        this.setDecorateMode(true);
      });
    } else if (this.activeModal === "arcade") {
      body.querySelectorAll<HTMLButtonElement>("[data-arcade-game]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const game = btn.dataset.arcadeGame as MinigameId;
          if (!game) return;
          sfx.click();
          this.activeMinigame = game;
          this.lastMinigameResult = null;
          this.renderModal();
        });
      });

      this.mountMinigame();
    }
  }

  private mountMinigame(): void {
    const canvas = document.getElementById(
      "minigame-canvas"
    ) as HTMLCanvasElement | null;
    if (!canvas) return;

    if (this.minigameHost) {
      this.minigameHost.stop();
      this.minigameHost = null;
    }

    this.minigameHost = new MinigameHost(canvas, (result: MinigameResult) => {
      this.lastMinigameResult = result;
      const bestEl = document.getElementById("cc-arcade-best");
      if (bestEl) {
        bestEl.textContent = String(
          store.getState().stats.highScores[result.game] ?? result.score
        );
      }

      const slot = document.getElementById("cc-arcade-result-slot");
      if (slot) {
        slot.innerHTML = `
          <div class="cc-arcade-result">
            <div class="cc-arcade-result-text">
              ${result.isNewHigh ? "🏆 NEW HIGH SCORE! " : "🎉 Great Run! "}
              Score: ${result.score} • Earned +${result.gpEarned} GP!
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="cc-btn cc-btn-sm cc-btn-green" id="cc-arcade-replay">
                🔄 Play Again
              </button>
              <button type="button" class="cc-btn cc-btn-sm cc-btn-cream" id="cc-arcade-back">
                Back to Cove
              </button>
            </div>
          </div>
        `;
        document
          .getElementById("cc-arcade-replay")
          ?.addEventListener("click", () => {
            sfx.click();
            this.lastMinigameResult = null;
            slot.innerHTML = "";
            this.minigameHost?.start(this.activeMinigame);
          });
        document
          .getElementById("cc-arcade-back")
          ?.addEventListener("click", () => {
            sfx.click();
            this.closeModal();
          });
      }
    });

    this.minigameHost.start(this.activeMinigame);
  }

  // =========================================================================
  // Toast Stack
  // =========================================================================

  private showToast(toast: ToastMessage): void {
    const stack = document.getElementById("cc-toast-stack");
    if (!stack) return;

    if (toast.kind === "stamp") {
      sfx.stamp();
    }

    const el = document.createElement("div");
    el.className = `cc-toast cc-toast-${toast.kind}`;
    el.innerHTML = `
      <div class="cc-toast-icon">${toast.icon}</div>
      <div>
        <div class="cc-toast-title">${escapeHtml(toast.title)}</div>
        <div class="cc-toast-body">${escapeHtml(toast.body)}</div>
      </div>
    `;

    const dismiss = () => {
      el.remove();
    };
    el.addEventListener("click", dismiss);
    stack.appendChild(el);

    window.setTimeout(dismiss, 4400);
  }
}

export function initCritterCove(): CritterCoveUI | null {
  if (typeof document === "undefined") return null;
  const mount = document.getElementById("crittercove-app");
  if (!mount) return null;
  return new CritterCoveUI(mount);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      initCritterCove();
    });
  } else {
    initCritterCove();
  }
}
