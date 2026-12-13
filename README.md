# creatures

A single-player, early-2000s indie-punk and zine-scene virtual pet sanctuary and base-builder. You adopt creatures, wander a rainy small town, decorate an attic, draw zines, play arcade cabinets, and keep the local scene alive.

Built with Vite and TypeScript. Canvas 2D rendering, procedural Web Audio, no runtime dependencies.

Live: [https://mehmetcan.io/creatures/](https://mehmetcan.io/creatures/)

## What it is

A cozy, hand-inked 2.5D town with a persistent save. You raise a squad of creatures, shop at eight distinct local businesses, decorate your attic, play location-specific minigames, and record the quiet moments in a zine sketchpad and field-notes diary.

Everything is local and single-player. There are no accounts, no fake online counters, and no other players.

## Features

### Creatures
- Eight adoptable species: Pebblin, Mochibun, Sproutling, Zappuff, Mothling, Scrawl, Static, and Vesper.
- Per-creature hunger, happiness, energy, XP, levels, and favorite foods.
- Four wearable slots: hat, eyewear, top, and neck.
- Six paint-brush styles that restyle the sprite.
- Species-specific idle flourishes and an emotional slump when needs run low.

### The town
- Ten traversable rooms: Attic Studio, Record Row, Barnaby's Vinyl, Velvet & Ink Thrift, Midnight Pier, TRIC Club, Water Tower, 24h Laundromat, Sea-Glass Conservatory, and Starlight Drive-In.
- Eight non-overlapping shops: vinyl, thrift, TRIC espresso bar, pier bakehouse, laundromat, greenhouse apothecary, drive-in concession, and the stargazer blanket.
- Twenty-two named locals with outfits, dialogue, shop links, and availability schedules. Some only appear at certain hours or in certain weather.
- Overheard two-person conversations, weather-aware greetings, and a street musician with a tip jar.
- A hand-drawn TRIC stage for the nightly headliner.

### Weather, time, and seasons
- Six weather modes: rain, sunny, clear dusk, overcast fog, snow, and storm.
- Optional live weather from the free Open-Meteo API via geolocation, or manual selection.
- Real-clock day phases: dawn, daylight, golden hour, and night.
- Four seasons that shift drifting motes, ambient lines, and the stage-bar label.
- Room-change light-leak transitions and warm daylight grading.

### Creative tools
- 420x320 zine sketchpad with charcoal, sharpie, ink, and white-out tools plus 20-step undo.
- Pin a saved sketch to the attic wall.
- Polaroid Photo Booth: capture the current scene, caption it, and keep a small album. The newest photo is pinned beside the sketch.
- Field Notes diary that automatically records milestones, local dialogue, sketch pins, stamps, and more.

### Minigames
Seven location-specific games:
- Vinyl Rescue, Static Burst, and Wheatpaste Splat at TRIC Club.
- Midnight Pier Cast at the pier.
- Spin Cycle Sort at the laundromat.
- Starlight Trace at the water tower.
- 16mm Reel Sync at the drive-in.

### Progression
- Eleven collectible stamps with GP rewards.
- Daily pier pie, tidepool digging, town-light wishes, conservatory tea, and drive-in reels.
- A GP economy with shops, tipping, and high-score rewards.

### Sound
- Zero-dependency Web Audio synthesis.
- Three switchable lo-fi / indie / emo mixtape tracks.
- Procedural room ambience that reacts to weather and time of day.
- Surface-aware footsteps for wood, stone, gravel, water, carpet, and tile.
- Karplus-Strong guitar riffs for interactive vinyls and musicians.

## Tech

- Vite 6 and TypeScript 5.
- HTML5 Canvas 2D for the world, creatures, props, and particles.
- Web Audio API for music, ambience, and SFX.
- `localStorage` persistence under the key `creatures_save_v3`, with defensive hydration so older saves keep loading.
- No runtime dependencies.

## Development

```bash
npm install
npm run dev
```

The dev server serves the app under `/creatures/` because of the Vite `base` setting.

Verification:

```bash
npx tsc --noEmit --noUnusedLocals --noUnusedParameters
npm run build
```

`npm run build` runs the TypeScript check and outputs a production build to `dist/`.

When adding or editing SVG assets, validate them first:

```bash
xmllint --noout public/assets/*.svg public/assets/furniture/*.svg
```

## Project layout

```text
src/
  types.ts            Shared domain types
  weather.ts          Open-Meteo client and weather theming
  sketchpad.ts        Canvas zine sketchpad
  data/               Species, shops, rooms, locals, lore, chatter, conversations
  store/              Reactive state, persistence, stamp evaluation
  audio/              Web Audio engine, mixtape tracks, ambience, SFX
  renderer/           Layered creature and wearable canvas rendering
  world/              World engine, actors, props, atmosphere, interactions
  minigames/          Arcade host and the seven game runners
  ui/                 Shell, modals, photo booth, icons, modal controllers
  styles/             Split CSS: tokens, layout, modals
public/assets/        Hand-inked room art, species sprites, furniture SVGs
```

See `AGENTS.md` for the full module map, modification recipes, and design invariants.

## Design invariants

- Single-player only. No fake online counters or MMO player clones.
- Shops are traversable rooms, not menu shortcuts in the top bar.
- Base creature sprites stay undressed; wearables are drawn as separate layers.
- Asset paths use the `/creatures/` base.
- No news tickers, filler copy, or stock OS emojis in the main chrome.
- Persisted fields always hydrate defensively.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds the app and deploys it to GitHub Pages at [https://mehmetcan.io/creatures/](https://mehmetcan.io/creatures/).
