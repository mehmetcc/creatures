import type {
  Hotspot,
  MinigameId,
  PlacedFurniture,
  RoomDef,
  RoomId,
  ShopId,
} from "../types";
import { pickNpcGreeting } from "../data";
import { store } from "../store";
import { sfx } from "../audio";
import { getDayPhase } from "./dayPhase";
import {
  EMOTE_DURATION,
  SPEECH_DURATION,
  SQUAD_EMOTES,
  SQUAD_VIBES,
  type Actor,
} from "./actors";

export interface InteractionContext {
  player: Actor;
  room: RoomDef;
  localDialogueIndices: Map<string, number>;
  callbacks: {
    onOpenShop: (shopId: ShopId) => void;
    onOpenMinigame: (game: MinigameId) => void;
    onToggleDecorate: () => void;
    onOpenSketchpad: () => void;
  };
  addRipple: (x: number, y: number, color: string, duration?: number) => void;
  spawnBurst: (x: number, y: number, color: string, icon?: string) => void;
  say: (text: string) => void;
  triggerCritterJump: () => void;
  setRoom: (roomId: RoomId) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function interactWithFurniture(
  ctx: InteractionContext,
  furn: PlacedFurniture
): void {
  const { player, room } = ctx;
  player.targetX = clamp(furn.x, room.walkBounds.minX, room.walkBounds.maxX);
  player.targetY = clamp(furn.y + 24, room.walkBounds.minY, room.walkBounds.maxY);
  ctx.addRipple(furn.x, furn.y, "#d4a23e", 0.45);

  switch (furn.itemId) {
    case "turntable": {
      const nextTrack = (store.getState().currentTrack + 1) % 3;
      store.setTrack(nextTrack);
      sfx.setTrack(nextTrack);
      sfx.click();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 24, "#3c8c99", "♪");
      ctx.say("dropped the needle on a fresh side of the mixtape~");
      break;
    }
    case "canopy-bed": {
      store.napActiveCritter();
      sfx.pet();
      ctx.spawnBurst(furn.x, furn.y - 24, "#d4a23e", "✦");
      ctx.say("curled up under the fairy lights for a dreamy nap...");
      break;
    }
    case "art-easel": {
      sfx.click();
      ctx.callbacks.onOpenSketchpad();
      break;
    }
    case "guitar-amp": {
      sfx.stamp();
      store.petActiveCritter();
      ctx.triggerCritterJump();
      ctx.spawnBurst(furn.x, furn.y - 26, "#b8324a", "⚡");
      ctx.say("*warm fuzzy indie chord rattles the attic window*");
      break;
    }
    case "crt-tv": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 22, "#3c8c99", "✦");
      ctx.say("rewinding a grainy 90s indie VHS at midnight...");
      break;
    }
    case "lava-lamp": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 28, "#b8324a", "♥");
      ctx.say("hypnotized by the glowing wax blobs...");
      break;
    }
    case "potted-fern": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 36, "#4ade80", "🌿");
      ctx.say("misted the fern leaves with cold rainwater~");
      break;
    }
    case "book-stack": {
      sfx.click();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 32, "#f4eedf", "✦");
      ctx.say("found a dog-eared poem tucked between pages 42 and 43...");
      break;
    }
    case "vinyl-crimson-lp": {
      sfx.guitarRiff(0);
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 26, "#b8324a", "♪");
      ctx.say("drop the needle — warm fuzz power chords rattle the floorboards.");
      break;
    }
    case "vinyl-gold-45": {
      sfx.guitarRiff(1);
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 26, "#d4a23e", "♫");
      ctx.say("jangly 1999 guitar chimes fill the attic.");
      break;
    }
    case "vinyl-teal-picture": {
      sfx.guitarRiff(2);
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 26, "#3c8c99", "♪");
      ctx.say("reverb-drenched midnight arpeggio echoes off the rafters.");
      break;
    }
    case "tric-neon-sign": {
      sfx.pop();
      ctx.spawnBurst(furn.x - 10, furn.y - 28, "#b8324a", "✦");
      ctx.spawnBurst(furn.x + 10, furn.y - 28, "#2dd4bf", "✦");
      ctx.say("humming like backstage at TRIC after midnight.");
      break;
    }
    case "pier-ship-bottle": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 26, "#3c8c99", "⛵");
      ctx.say("watched the tiny rigged schooner rock inside sea-green glass...");
      break;
    }
    case "coin-zine-rack": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 34, "#f43f5e", "📰");
      ctx.say("spun the wire rack and pulled a stapled 2AM poetry zine~");
      break;
    }
    case "botan-terrarium": {
      sfx.emote();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 32, "#4ade80", "🌿");
      ctx.say("tiny fern fronds fogged up the Wardian dome from the inside...");
      break;
    }
    case "botan-string-ivy": {
      sfx.pop();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 28, "#86efac", "🍃");
      ctx.say("brushed past the trailing ivy — smells like rain on wet brick~");
      break;
    }
    case "cine-projector": {
      sfx.shutter();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 34, "#fbbf24", "🎞️");
      ctx.say("16mm sprockets whirred and threw a dusty amber beam across the attic...");
      break;
    }
    case "hill-telescope": {
      sfx.emote();
      store.petActiveCritter();
      ctx.spawnBurst(furn.x, furn.y - 38, "#fde68a", "🔭");
      ctx.say("peered through the brass eyepiece at the harbor beacon and Orion's belt...");
      break;
    }
    default: {
      if (furn.itemId.startsWith("poster-")) {
        sfx.click();
        store.petActiveCritter();
        ctx.spawnBurst(furn.x, furn.y - 28, "#f4eedf", "✦");
        ctx.say("taped a little louder onto the brick wall.");
        break;
      }
      sfx.click();
      ctx.spawnBurst(furn.x, furn.y - 16, "#f4eedf", "✦");
      ctx.say("this attic really feels like ours.");
      break;
    }
  }
}

export function interactWithActor(ctx: InteractionContext, target: Actor): void {
  const { player } = ctx;
  player.facing = target.x >= player.x ? 1 : -1;
  target.facing = player.x >= target.x ? 1 : -1;
  target.isMoving = false;
  target.targetX = target.x;
  target.targetY = target.y;
  target.aiState = "idle";
  target.aiTimer = randRange(4.0, 7.0);
  target.waveTimer = 0.7;

  if (target.kind === "local" && target.localDef) {
    const lines = target.localDef.lines;
    const greeting =
      Math.random() < 0.35
        ? pickNpcGreeting(store.getState().weather.kind, getDayPhase())
        : null;
    const scripted =
      lines.length > 0
        ? lines[target.dialogueIndex % lines.length]
        : "rain's been good for the records tonight.";
    const line = greeting ?? scripted;

    if (!greeting) {
      target.dialogueIndex =
        (target.dialogueIndex + 1) % Math.max(1, lines.length);
      ctx.localDialogueIndices.set(
        target.localDef.identity ?? target.localDef.id,
        target.dialogueIndex
      );
    }

    target.speech = {
      text: line,
      timer: SPEECH_DURATION + 1.0,
      maxTimer: SPEECH_DURATION + 1.0,
      isThought: false,
    };
    ctx.spawnBurst(target.x, target.y - 54, "#2dd4bf", "✦");
    if (target.localDef.talkSfx === "guitar") {
      sfx.guitarRiff((target.dialogueIndex % 3) as 0 | 1 | 2);
    } else {
      sfx.pop();
    }
    store.recordLocalTalk(target.localDef.name, line);
    if (target.localDef.shopId) {
      sfx.door();
      ctx.callbacks.onOpenShop(target.localDef.shopId);
    }
  } else if (target.kind === "squad") {
    target.jumpVel = -220;
    target.speech = {
      text: pickRandom(SQUAD_VIBES),
      timer: SPEECH_DURATION,
      maxTimer: SPEECH_DURATION,
      isThought: false,
    };
    target.emote = {
      icon: pickRandom(SQUAD_EMOTES),
      timer: EMOTE_DURATION,
      maxTimer: EMOTE_DURATION,
    };
    ctx.spawnBurst(target.x, target.y - 48, "#f43f5e", "🖤");
    sfx.pet();
  }
}

export function executeHotspot(ctx: InteractionContext, hs: Hotspot): void {
  const { player } = ctx;
  const action = hs.action;
  switch (action.type) {
    case "room":
      sfx.door();
      ctx.setRoom(action.target);
      break;
    case "shop":
      sfx.door();
      ctx.callbacks.onOpenShop(action.shopId);
      break;
    case "minigame":
      sfx.click();
      ctx.callbacks.onOpenMinigame(action.game);
      break;
    case "decorate":
      sfx.click();
      ctx.callbacks.onToggleDecorate();
      break;
    case "sketch":
      sfx.click();
      ctx.callbacks.onOpenSketchpad();
      break;
    case "jelly": {
      const res = store.claimDailyJelly();
      ctx.triggerCritterJump();
      player.emote = { icon: "🍮", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(hs.x, hs.y - 10, "#f43f5e", "✦");
      if (res.ok) sfx.coin();
      else sfx.pop();
      break;
    }
    case "dig": {
      const res = store.digTidepool();
      ctx.triggerCritterJump();
      player.emote = { icon: "🐚", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(hs.x, hs.y - 10, "#2dd4bf", "✦");
      if (res.ok) sfx.coin();
      else sfx.pop();
      break;
    }
    case "nap":
      store.napActiveCritter();
      player.emote = { icon: "💤", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(player.x, player.y - 45, "#a78bfa", "🌙");
      sfx.pet();
      break;
    case "wish": {
      const res = store.makeWish();
      ctx.triggerCritterJump();
      player.emote = { icon: "✦", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(hs.x, hs.y - 16, "#fbbf24", "✦");
      ctx.spawnBurst(player.x, player.y - 48, "#fde68a", "✦");
      sfx.emote();
      const fortune =
        typeof res === "string"
          ? res
          : res && typeof res === "object" && "message" in res && typeof res.message === "string"
            ? res.message
            : "you wished on a quiet satellite drifting over the cove...";
      player.speech = {
        text: fortune.slice(0, 110),
        timer: SPEECH_DURATION + 1.2,
        maxTimer: SPEECH_DURATION + 1.2,
        isThought: false,
      };
      break;
    }
    case "tea": {
      const res = store.brewConservatoryTea();
      ctx.triggerCritterJump();
      player.emote = { icon: "🍵", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(hs.x, hs.y - 14, "#2dd4bf", "🌿");
      ctx.spawnBurst(player.x, player.y - 48, "#86efac", "🍵");
      sfx.pet();
      const teaMessage =
        typeof res === "string"
          ? res
          : res && typeof res === "object" && "message" in res && typeof res.message === "string"
            ? res.message
            : "steeped a warm pot of conservatory chamomile & mint~";
      player.speech = {
        text: teaMessage.slice(0, 110),
        timer: SPEECH_DURATION + 1.2,
        maxTimer: SPEECH_DURATION + 1.2,
        isThought: false,
      };
      break;
    }
    case "movie": {
      const res = store.watchDriveInMovie();
      ctx.triggerCritterJump();
      player.emote = { icon: "🎞️", timer: EMOTE_DURATION, maxTimer: EMOTE_DURATION };
      ctx.spawnBurst(hs.x, hs.y - 14, "#fbbf24", "✦");
      ctx.spawnBurst(player.x, player.y - 48, "#fde68a", "★");
      sfx.emote();
      const movieMessage =
        typeof res === "string"
          ? res
          : res && typeof res === "object" && "message" in res && typeof res.message === "string"
            ? res.message
            : "catching a grainy 16mm midnight reel under the stars~";
      player.speech = {
        text: movieMessage.slice(0, 110),
        timer: SPEECH_DURATION + 1.2,
        maxTimer: SPEECH_DURATION + 1.2,
        isThought: false,
      };
      break;
    }
    case "tip": {
      const res = store.tipStreetMusician(
        action.musicianName,
        action.amount
      );
      ctx.triggerCritterJump();
      player.emote = {
        icon: "♪",
        timer: EMOTE_DURATION,
        maxTimer: EMOTE_DURATION,
      };
      ctx.spawnBurst(hs.x, hs.y - 10, "#d4a23e", "♪");
      if (res.ok) {
        sfx.coin();
        sfx.guitarRiff(1);
        player.speech = {
          text: res.message.slice(0, 90),
          timer: SPEECH_DURATION,
          maxTimer: SPEECH_DURATION,
          isThought: false,
        };
      } else {
        sfx.bad();
      }
      break;
    }
  }
}
