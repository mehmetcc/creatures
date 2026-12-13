# `creatures` — Codebase Guide for Agents

Single-player, early-2000s indie-punk / zine virtual pet sanctuary & base-builder deployed to `https://mehmetcan.io/creatures/` (`mehmetcc/creatures`, Vite + TypeScript, `base: "/creatures/"`).

## Agent Workflow, Git & Deployment
1. **Verify before committing**:
   - `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`
   - `npm run build`
   - `xmllint --noout public/assets/*.svg public/assets/furniture/*.svg` (whenever SVGs are added or edited)
2. **Commit, sign & push your work**:
   - Stage and commit all changes on `main` with a concise, descriptive message and sign/attribute your commit (e.g., `git commit -s -m "..."` or adding a `Signed-off-by:` / `Co-authored-by:` trailer identifying the agent/session).
   - Push to `origin main` (`git push origin main`).
3. **Verify GitHub Pages deployment**:
   - Pushing to `main` triggers `.github/workflows/deploy.yml`.
   - Run `RUN_ID=$(gh run list --repo mehmetcc/creatures --limit 1 --json databaseId --jq '.[0].databaseId') && gh run watch "$RUN_ID" --repo mehmetcc/creatures --exit-status` and confirm the build + Pages deploy finish with `'success'` (`https://mehmetcan.io/creatures/`).

## Commands & Verification
- `npm run dev` — local Vite dev server
- `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` — strict type & unused-symbol check
- `npm run build` — runs `tsc --noEmit && vite build` into `dist/` (always run before pushing)
- `xmllint --noout public/assets/*.svg public/assets/furniture/*.svg` — validate all SVG assets
- Pushing to `main` triggers `.github/workflows/deploy.yml` to build and deploy to GitHub Pages.

## Module Map (`src/`)
- `src/types.ts` — All shared domain types (`SpeciesId`, `RoomId`, `ShopId`, `ItemCategory`, `PaintBrushId`, `MinigameId`, `WeatherKind`, `Critter`, `GameState`, etc.)
- `src/weather.ts` — Free zero-key **Open-Meteo** API client, WMO code mapper, `randomWeather()`, and `applyWeatherTheme()` (`data-weather` on `<html>`)
- `src/sketchpad.ts` — 420×320 HTML5 Canvas Zine Sketchpad (Charcoal, Sharpie, Ink, White-Out, 20-step undo)
- `src/data/` — Static catalogs (barrel `index.ts`):
  - `species.ts` — 8 playable species (`SPECIES`, `SPECIES_LIST`) & 6 `PAINT_BRUSHES`
  - `items.ts` & `locationItems.ts` — `SHOP_ITEMS`, `ITEMS_BY_ID` across 8 distinct, non-overlapping shops (`vinyl`, `thrift`, `tric`, `pier`, `laundromat`, `greenhouse`, `drivein`, `overlook`) covering foods, 4-slot wearables, paint brushes, 10 rock/90s/00s `poster` items, 3 guitar vinyls, and studio/location furniture
  - `world.ts` — 10 traversable `ROOMS` (`den`, `plaza`, `shop`, `thrift`, `laundromat`, `arcade`, `overlook`, `drivein`, `cove`, `greenhouse`)
  - `locals.ts` — `LOCAL_CHARACTERS`: 22 named townsfolk placements with species, outfits, dialogue, shop links, and optional `when` availability rules (Rue's `RUE_WHEN` also gates her tip hotspot)
  - `lore.ts` — `STAMPS`, `MIX_TRACKS`, `MOOD_OPTIONS`, `SAFE_CHAT_PHRASES`, `EMOTES`
  - `chatter.ts` — weather and day-phase ambient thought lines plus NPC greetings
  - `conversations.ts` — overheard two-person local exchanges (`LOCAL_CONVERSATIONS`, `findConversation`)
- `src/store/` — Reactive state & persistence (`store` singleton, `localStorage` key `creatures_save_v3`):
  - `index.ts` — `GameStore` actions (pet care, shop, furniture, wearables, brushes, sketches, weather, profile, room rituals, field-note diary, polaroid photos)
  - `persistence.ts` — default state, backwards-compatible defensive hydration, `localStorage` I/O
  - `stamps.ts` — automatic stamp unlock evaluator
- `src/audio/` — Zero-dependency Web Audio synthesizer (`sfx` singleton):
  - `index.ts` — `SoundEngine` buses, ambient rain noise layer, BGM scheduler
  - `ambience.ts` — procedural room scenes, weather/phase modulation, surface footsteps, room-transition cue
  - `tracks.ts` — 3 switchable 2003 indie/emo/lo-fi mixtape tracks
  - `guitar.ts` — Karplus-Strong plucked string + 4× WaveShaper overdrive guitar riff synth for interactive Attic vinyls
  - `sfx.ts` — procedural SFX (`click`, `step`, `coin`, `feed`, `pet`, `pop`, `splat`, `catch`, `bad`, `stamp`, `door`, `emote`, `shutter`)
- `src/renderer/` — Single source of truth for layered creature rendering:
  - `anchors.ts` — Exact pixel-measured normalized `SPECIES_ANCHORS` (`headX/Y`, `eyeX/Y`, `neckX/Y`, `backX/Y`, `feetY`) for all 8 species
  - `wearables/` — `shared.ts`, `tops.ts`, `neckBack.ts`, `face.ts`, `head.ts`, `index.ts` (4 wearable slots: `top`, `hat`, `eyewear`, `neck` drawn in depth order around the sprite)
  - `index.ts` — `drawCritterAt()`, `renderCritterPreview()`, species image cache
- `src/world/` — 800×520 viewport over panoramic `worldWidth` 2.5D room canvas (`WorldEngine`):
  - `index.ts` — lifecycle, panoramic `cameraX` scrolling, pointer/drag/decorate loop, room switching
  - `actors.ts` — player, Attic squad roommates, story locals, waddle physics, Y-depth perspective scaling (`68px–86px`), emotional slump, overheard conversations, species idle flourishes
  - `localPresence.ts` — pure availability helpers (`buildPresenceContext`, `isLocalAvailable`, `localsForRoom`, `presenceKey`); no store or DOM coupling
  - `dayPhase.ts` — `getDayPhase`, `dayPhaseLabel`, `dayPhaseGrade` (dawn/day/golden/night grade)
  - `season.ts` — `getSeason`, `seasonLabel`, `seasonPalette` (seasonal mote colors and density)
  - `furniture.ts` — `FURNITURE_SPECS`, hand-inked SVG prop sprite cache (`public/assets/furniture/*.svg`)
  - `stageProps.ts` — TRIC Club stage riser, amp, monitors, mic stand, and bulb string
  - `streetProps.ts` — Record Row open guitar case and coins
  - `atmosphere.ts` — 6-mode weather FX (`rain`, `sunny`, `clear`, `overcast`, `snow`, `storm`), day-phase and seasonal grading, indoor tints, hover-only hotspots, pinned sketch + polaroid wall in `den`
  - `interactions.ts` — furniture click behaviors (including `guitarRiff` vinyls), weather-aware local greetings, squad interactions, and hotspot actions
- `src/minigames/` — 640×420 arcade host (`MinigameHost`) for 7 minigames (3 at TRIC + 4 location games):
  - `index.ts` — host lifecycle, `RUNNERS` registry, HUD, overlays, score saving
  - `shared.ts` — `MinigameRunner` interface, `MinigameServices`, particles, floating text, zine chrome
  - `vinylRescue.ts`, `staticBurst.ts`, `wheatpasteSplat.ts` (TRIC) + `pierCast.ts` (`pier-cast`), `spinCycle.ts` (`spin-cycle`), `constellationTrace.ts` (`constellation-trace`), `reelFocus.ts` (`reel-focus`)
- `src/ui/` — Minimal zine UI shell (`CritterCoveUI`):
  - `index.ts` — DOM mount, store subscription, live Polaroid preview, global event delegation
  - `icons.ts` — hand-inked inline SVG icon library (`iconSvg`)
  - `shell.ts` — header, Mixtape, Weather popover, 224px pet Polaroid sidebar, thought bar
  - `modals.ts` — HTML builders for Adoption, 10-location `island-map.svg` Town Map, Sketchpad, Stamps, Profile (Identity + Field Notes tabs), Minigame/Arcade frame
  - `shopWardrobeModals.ts` — HTML builders for all 8 distinct shops with multi-category tabs & live Try-On Mirror, 4-slot Wardrobe (`top`, `hat`, `eyewear`, `neck`), Paint Brushes, Snacks, and Studio/Posters
  - `modalControllers.ts` — modal event controllers, live Dress-Up & Try-On Mirror canvas previews, Sketchpad & Arcade mounting
  - `photoModal.ts` — Photo Booth capture, caption, polaroid gallery (`mountPhotoModal`)
- `src/styles/` — Split CSS (`index.css` imports `tokens.css`, `layout.css`, `modals.css`)

## Common Modification Recipes
1. **Adding a Wearable (`top`, `hat`, `eyewear`, `neck`)**:
   - Add the `ShopItem` to `src/data/items.ts` or `src/data/locationItems.ts` under one unique `shop`.
   - Implement its Canvas2D drawing using `DrawGeom` (`anchor`, `px`, `py`, `S`, `ink`) in `src/renderer/wearables/{tops,head,face,neckBack}.ts` (back items also list their ID in `src/renderer/index.ts`).
2. **Adding Placeable Furniture or a Poster**:
   - Create a valid standalone SVG in `public/assets/furniture/<id>.svg` (no `<text>`/`<tspan>`, `#18141f`/`#1d1822` ink outlines, unique gradient/clip IDs).
   - Register its dimensions in `FURNITURE_SPECS` (`src/world/furniture.ts`), add the `ShopItem` (`category: "furniture" | "poster"`), and optionally add a click reaction in `interactWithFurniture` (`src/world/interactions.ts`).
3. **Adding a Minigame**:
   - Add its ID to `MinigameId` (`src/types.ts`) and `highScores` defaults/hydration (`src/store/persistence.ts`).
   - Implement `MinigameRunner` in `src/minigames/<name>.ts`, register in `RUNNERS` (`src/minigames/index.ts`), add metadata with its `venue` to `MINIGAME_META` (`src/ui/modals.ts`), and wire a hotspot in `src/data/world.ts`.
4. **Adding a Room or Landmark**:
   - Create `public/assets/room-<id>.svg` (`viewBox="0 0 <worldWidth> 520"`, walkable floor across `y: 260..495`, no characters/text).
   - Add to `RoomId` (`src/types.ts`), `ROOMS` (`src/data/world.ts`), `MAP_PINS` (`src/ui/modals.ts`), and illustrate the landmark at matching `%` coordinates on `public/assets/island-map.svg` (`960×600`).
5. **Adding a Local or Street Character**:
   - Append a `LocalCharacterDef` to `LOCAL_CHARACTERS` in `src/data/locals.ts`. Use a unique `id`, place them away from existing locals, and write four lines in the town's voice.
   - Gate them with `when` (`hours`, `weather`, `weekdays`, `chance`) instead of piling permanent bodies into every room. Reuse `identity` when one person appears in more than one spot (see Rue).
   - Presence is evaluated by `src/world/localPresence.ts`; no additional wiring in `actors.ts` is needed.

## Design & Asset Invariants
1. **Single-player only**: Never add fake online counters or fake MMO player clones. Use named `LOCAL_CHARACTERS` and your own adopted squad in `den`.
2. **Base sprites must be undressed**: All 8 creature sprites in `public/assets/` must have zero baked-in clothes/accessories. Any new species must have measured normalized coordinates added to `src/renderer/anchors.ts`.
3. **Distinct traversable shops & location games**: Shops (`vinyl`, `thrift`, `tric`, `pier`, `laundromat`, `greenhouse`, `drivein`, `overlook`) have zero overlapping items and are entered in-world (never add a shortcut Shop button to the top bar). Location minigames render their own venue title rather than TRIC Arcade chrome.
4. **Panoramic camera coordinates**: Pointer X must include `cameraX` offset; hover pills and speech bubbles clamp against `room.worldWidth` / viewport bounds.
5. **Asset paths**: Vite uses `base: "/creatures/"`. Files in `public/assets/...` are referenced as `/creatures/assets/...`.
6. **Deslopified UI**: No news tickers, no redundant nav menus, no walls of filler copy, no stock OS emojis in main chrome. Write copy like a person, not a landing page.
7. **Persistence safety**: Save key is `creatures_save_v3`. Always hydrate new fields defensively in `src/store/persistence.ts` so existing player saves never break.

## Maintainability for Agents
- **Write for the next agent, not the compiler.** If someone needs a tour to find where a behavior lives, the module is wrong.
- **Separate data, behavior, and presentation.** Catalogs live in `src/data/`, pure logic in small helpers (see `localPresence.ts`), state in `src/store/`, DOM strings in `src/ui/`, and canvas drawing in `src/renderer/` or `src/world/`.
- **Split by responsibility, not line count.** There is no hard line limit. A 400-line module with one job is fine; a 900-line module doing four jobs is not. When a file starts collecting unrelated exports, extract the new concern.
- **Compose small types.** Prefer a focused interface plus a nested options type over one wide object with a dozen optional fields.
- **Keep functions readable in one screen.** If you have to scroll to follow it, extract the inner branch or the repeated block.
- **Name by domain.** `localPresence`, `fieldNotes`, `shopWardrobeModals` — not `utils`, `helpers`, or `misc`.
- **Persist deliberately.** Every new `GameState` field needs a default in `createDefaultState`, a defensive hydrator, and a cap if it is a list.
- **Comment invariants, not syntax.** Explain why a clamp, seed, or ordering exists so the next agent does not "simplify" it into a bug.
