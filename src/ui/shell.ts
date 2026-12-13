import type { Critter, GameState, WeatherKind } from "../types";
import {
  EMOTES,
  PAINT_BRUSHES,
  SAFE_CHAT_PHRASES,
  SHOP_ITEMS,
  SPECIES,
} from "../data";
import { WEATHER_OPTIONS } from "../weather";
import {
  escapeHtml,
  getEmoteSvgName,
  getWeatherIconName,
  iconSvg,
} from "./icons";

export function getCritterMoodStatus(c: Critter): string {
  if (c.hunger < 30) return "hungry";
  if (c.energy < 30) return "sleepy";
  if (c.happiness < 45) return "brooding";
  if (c.energy >= 88 && c.happiness >= 75) return "wired";
  return "vibing";
}

export function getWeatherShortLabel(kind: WeatherKind): string {
  const match = WEATHER_OPTIONS.find((opt) => opt.kind === kind);
  return match ? match.label.toLowerCase() : kind;
}

export function buildShellHtml(): string {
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

  return `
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
            <span class="cc-stage-meta" id="cc-stage-meta"></span>
            <div class="cc-stage-actions">
              <button type="button" class="cc-stage-btn is-hidden" id="cc-stage-decorate">${iconSvg("pin")}<span>Decorate</span></button>
              <button type="button" class="cc-stage-btn" data-open-modal="photo">${iconSvg("camera")}<span>Photos</span></button>
              <button type="button" class="cc-stage-btn" data-open-modal="stamps">${iconSvg("stamp")}<span>Stamps</span></button>
            </div>
          </div>

          <div class="cc-canvas-frame">
            <canvas id="world-canvas" width="800" height="520"></canvas>
            <div class="cc-room-wipe" id="cc-room-wipe" aria-hidden="true"></div>
          </div>

          <div class="cc-decorate-bar is-hidden" id="cc-decorate-bar"></div>

          <div class="cc-thought-bar">
            <div class="cc-ambient-line" id="cc-ambient-line"></div>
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

export function buildWeatherPillHtml(state: GameState): string {
  const w = state.weather;
  const label = getWeatherShortLabel(w.kind);
  const tempHtml =
    w.source === "geo" && typeof w.tempC === "number"
      ? `<span class="cc-weather-temp">${w.tempC}°C</span>`
      : "";
  return `${iconSvg(getWeatherIconName(w.kind))}<span>${escapeHtml(label)}</span>${tempHtml}`;
}

export function buildCritterPanelHtml(critter: Critter | null): string {
  if (!critter) {
    return `
      <div class="cc-empty">
        No creature yet.
        <div style="margin-top:8px;">
          <button type="button" class="cc-btn is-primary" id="cc-adopt-empty-btn">Adopt</button>
        </div>
      </div>
    `;
  }

  const sp = SPECIES[critter.species] ?? SPECIES.pebblin;
  const xpNeeded = critter.level * 100;
  const xpPct = Math.min(100, Math.round((critter.xp / xpNeeded) * 100));
  const moodText = getCritterMoodStatus(critter);
  const hunger = Math.round(critter.hunger);
  const mood = Math.round(critter.happiness);
  const energy = Math.round(critter.energy);

  return `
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
}

export function buildSquadPanelHtml(
  state: GameState,
  active: Critter | null
): string {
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

  return `${dotsHtml}${addBtnHtml}`;
}

export function buildProfileFooterHtml(state: GameState): string {
  const p = state.profile;
  return `
    <span class="cc-profile-foot-text"><strong>@${escapeHtml(p.handle)}</strong> · ${escapeHtml(p.mood)}</span>
    ${iconSvg("pen")}
  `;
}

export function buildDecorateBarHtml(
  state: GameState,
  selectedFurnitureId: string | null
): string {
  const ownedFurniture = SHOP_ITEMS.filter(
    (it) =>
      (it.category === "furniture" || it.category === "poster") &&
      (state.inventory[it.id] ?? 0) > 0
  );

  const chipsHtml =
    ownedFurniture.length > 0
      ? ownedFurniture
          .map((it) => {
            const qty = state.inventory[it.id] ?? 0;
            const selected = selectedFurnitureId === it.id;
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

  return `
    <div class="cc-decorate-head">
      <span class="cc-decorate-title">${iconSvg("pin")} Attic Decorator</span>
      <span class="cc-decorate-hint">Click to place · Drag to move · Right-click to pack</span>
      <button type="button" class="cc-btn is-primary" id="cc-dec-done-btn">Done</button>
    </div>
    <div class="cc-decorate-items">${chipsHtml}</div>
  `;
}
