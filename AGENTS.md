# `creatures` — Codebase Guide for Agents

Single-player, early-2000s indie-punk / zine virtual pet sanctuary & base-builder deployed to `https://mehmetcan.io/creatures/` (Vite + TypeScript, `base: "/creatures/"`).

## Commands
- `npm run dev` — local Vite dev server
- `npm run build` — strict `tsc --noEmit && vite build` (always run before pushing)
- `npx tsc --noEmit` — fast typecheck

## Module Map (`src/`)
- `src/types.ts` — All shared domain types (`SpeciesId`, `RoomId`, `ShopId`, `WeatherKind`, `Critter`, `GameState`, etc.)
- `src/weather.ts` — Free zero-key **Open-Meteo** API client, WMO code mapper, `randomWeather()`, and `applyWeatherTheme()` (`data-weather` on `<html>`)
- `src/sketchpad.ts` — 420×320 HTML5 Canvas Zine Sketchpad (Charcoal, Sharpie, Ink, White-Out, 20-step undo)
- `src/data/` — Static catalogs (barrel `index.ts`):
  - `species.ts` — 8 playable species (`SPECIES`, `SPECIES_LIST`) & 6 `PAINT_BRUSHES`
  - `items.ts` — `SHOP_ITEMS`, `ITEMS_BY_ID` across 8 distinct shops (`vinyl`, `thrift`, `tric`, `pier`, `laundromat`, `greenhouse`, `drivein`, `overlook`) covering foods, 4-slot wearables, paint brushes, 10 rock/90s/00s `poster` items, and studio/location furniture
  - `world.ts` — 10 traversable `ROOMS` (`den`, `plaza`, `shop`, `thrift`, `laundromat`, `arcade`, `overlook`, `drivein`, `cove`, `greenhouse`) & 13 named `LOCAL_CHARACTERS`
  - `lore.ts` — `STAMPS`, `MIX_TRACKS`, `MOOD_OPTIONS`, `SAFE_CHAT_PHRASES`, `EMOTES`
- `src/store/` — Reactive state & persistence (`store` singleton, key `creatures_save_v3`):
  - `index.ts` — `GameStore` actions (pet care, shop, furniture, wearables, brushes, sketches, weather, profile)
  - `persistence.ts` — default state, defensive hydration, `localStorage` I/O
  - `stamps.ts` — automatic stamp unlock evaluator
- `src/audio/` — Zero-dependency Web Audio synthesizer (`sfx` singleton):
  - `index.ts` — `SoundEngine` buses, ambient rain noise layer, BGM scheduler
  - `tracks.ts` — 3 switchable 2003 indie/emo/lo-fi mixtape tracks
  - `guitar.ts` — Karplus-Strong plucked guitar synthesizer for interactive Attic guitar vinyls
  - `sfx.ts` — procedural SFX (click, step, coin, feed, pet, shutter, etc.)
- `src/renderer/` — Single source of truth for layered creature rendering:
  - `anchors.ts` — Exact pixel-measured `SPECIES_ANCHORS` (`headX/Y`, `eyeX/Y`, `neckX/Y`, `backX/Y`, `feetY`) for all 8 species
  - `wearables/` — `shared.ts`, `neckBack.ts`, `face.ts`, `head.ts`, `index.ts` (4 wearable slots: `top`, `hat`, `eyewear`, `neck` — back, tops/tees, front-neck, eyewear, and skull-hugging headwear drawers)
  - `index.ts` — `drawCritterAt()`, `renderCritterPreview()`, species image cache
- `src/world/` — 800×520 viewport over panoramic `worldWidth` 2.5D room canvas (`WorldEngine`):
  - `index.ts` — lifecycle, panoramic `cameraX` scrolling, pointer/drag/decorate loop, room switching
  - `actors.ts` — player, Attic squad roommates, story locals, waddle physics, Y-depth perspective scaling, emotional slump
  - `furniture.ts` — `FURNITURE_SPECS`, hand-inked SVG prop sprite cache (`public/assets/furniture/*.svg`)
  - `atmosphere.ts` — 5-mode weather FX (`rain`, `clear`, `overcast`, `snow`, `storm`), indoor tints, hover-only hotspots, pinned Polaroid wall
  - `interactions.ts` — furniture click behaviors, local/squad interactions, and hotspot actions
- `src/minigames/` — 640×420 arcade host (`MinigameHost`) for 7 minigames (3 at TRIC + 4 location games):
  - `index.ts` — host lifecycle, HUD, overlays, score saving
  - `shared.ts` — `MinigameRunner` interface, particles, floating text, zine chrome
  - `vinylRescue.ts`, `staticBurst.ts`, `wheatpasteSplat.ts` (TRIC) + 4 location runners (`pier-cast`, `spin-cycle`, `constellation-trace`, `reel-focus`)
- `src/ui/` — Minimal zine UI shell (`CritterCoveUI`):
  - `index.ts` — DOM mount, store subscription, live Polaroid preview, global event delegation
  - `icons.ts` — hand-inked inline SVG icon library (`iconSvg`)
  - `shell.ts` — header, Mixtape, Weather popover, 224px pet Polaroid sidebar, thought bar
  - `modals.ts` — HTML builders for Adoption, 10-location `island-map.svg` Town Map, Sketchpad, Stamps, Profile, Arcade
  - `shopWardrobeModals.ts` — HTML builders for all 8 distinct shops (`vinyl`, `thrift`, `tric`, `pier`, `laundromat`, `greenhouse`, `drivein`, `overlook`) with multi-category tabs & live Try-On Mirror, 4-slot Wardrobe (`top`, `hat`, `eyewear`, `neck`), Paint Brushes, Snacks, and Studio/Posters
  - `modalControllers.ts` — modal event controllers, live Dress-Up & Try-On Mirror canvas previews, Sketchpad & Arcade mounting
- `src/styles/` — Split CSS (`index.css` imports `tokens.css`, `layout.css`, `modals.css`)

## Design & Asset Invariants
1. **Single-player only**: Never add fake online counters or fake MMO player clones. Use named `LOCAL_CHARACTERS` and your own adopted squad in `den`.
2. **Base sprites must be undressed**: All 8 creature sprites in `public/assets/` must have zero baked-in clothes/accessories. Any new species must have measured normalized coordinates added to `src/renderer/anchors.ts`.
3. **Traversable shops**: Shops are walkable rooms (`shop`, `thrift`) — do not add shortcut Shop buttons to the top bar.
4. **Asset paths**: Vite uses `base: "/creatures/"`. Files in `public/assets/...` are referenced as `/creatures/assets/...`.
5. **Deslopified UI**: No news tickers, no redundant nav menus, no walls of filler copy, no stock OS emojis in main chrome.
