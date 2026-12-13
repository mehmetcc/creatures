import type {
  Critter,
  LocalCharacterDef,
  PaintBrushId,
  RoomDef,
  RoomId,
  SpeciesId,
} from "../types";
import { ROOMS, SPECIES } from "../data";
import { findConversation, type ConversationLine } from "../data/conversations";
import { store } from "../store";
import { sfx } from "../audio";
// One FootstepSurface union lives with the audio engine; re-exported here so
// world code can name the floor without reaching into the ambience module.
import type { FootstepSurface } from "../audio/ambience";
import { drawCritterAt } from "../renderer";
import { CANVAS_W } from "./atmosphere";
import { type PresenceContext, localsForRoom } from "./localPresence";

export type { FootstepSurface };

export const CRITTER_HEIGHT = 84;
export const PLAYER_SPEED = 192;
export const LOCAL_SPEED = 58;
export const SQUAD_SPEED = 72;
export const SPEECH_DURATION = 5.2;
export const THOUGHT_DURATION = 4.4;
export const EMOTE_DURATION = 2.6;

/**
 * Earshot for an overheard exchange. Co-located pairs stand 155-340px apart on
 * the panoramic room canvases (locals only pace +-38px from their spot), so a
 * literal 150px bubble would keep nearly every pair silent. 340px reads as "same
 * corner of the room" without turning a chat into shouting across the plaza.
 */
export const CONVERSATION_RADIUS = 380;

const CONVERSATION_REPLY_DELAY = { min: 1.4, max: 2.2 } as const;
const CONVERSATION_COOLDOWN = { min: 30, max: 55 } as const;
const CONVERSATION_SCAN_DELAY = { min: 4, max: 8 } as const;

// One exchange at a time, room-wide: a scan only runs when the previous chain
// has fully drained, so bubbles never stack or talk over each other.
let conversationScanTimer: number = CONVERSATION_SCAN_DELAY.min;

export const HUNGRY_THOUGHTS: readonly string[] = [
  "stomach feels like an empty cassette...",
  "could really go for a midnight diner snack...",
  "running on fumes and indie rock.",
  "feed me before I write a sad poem...",
];

export const TIRED_THOUGHTS: readonly string[] = [
  "my eyes feel like CRT static...",
  "need a nap on the attic rug...",
  "too late for coffee, too early to sleep...",
  "*yawns in lo-fi*",
];

export const SAD_THOUGHTS: readonly string[] = [
  "nobody understands my mixtape...",
  "staring at the ceiling kinda night.",
  "could use a good song or a pat...",
  "rain matches my mood right now...",
];

export const SQUAD_VIBES: readonly string[] = [
  "*spins a scratched record*",
  "rain sounds good from the attic...",
  "*doodles in sketchbook margins*",
  "this B-side hits different.",
  "making coffee in a chipped mug...",
  "*hums an acoustic riff*",
  "save me a page in the zine.",
  "best studio in the cove.",
];

export const SQUAD_EMOTES: readonly string[] = ["🎵", "☕", "✏️", "🌙", "🖤", "✨"];
export const LOCAL_REACT_EMOTES: readonly string[] = ["🖤", "🎧", "☕", "✨", "🌙"];

export interface SpeechBubble {
  text: string;
  timer: number;
  maxTimer: number;
  isThought?: boolean;
}

export interface FloatingEmote {
  icon: string;
  timer: number;
  maxTimer: number;
}

export type ActorKind = "player" | "local" | "squad";

export interface Actor {
  id: string;
  kind: ActorKind;
  name: string;
  roleTag: string | null;
  species: SpeciesId;
  paintBrush: PaintBrushId;
  hat: string | null;
  eyewear: string | null;
  top: string | null;
  neck: string | null;
  badgeColor: string;
  hunger: number;
  happiness: number;
  energy: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  walkPhase: number;
  isMoving: boolean;
  stepTimer: number;
  dustTimer: number;
  jumpOffset: number;
  jumpVel: number;
  idleSeed: number;
  waveTimer: number;
  speech: SpeechBubble | null;
  emote: FloatingEmote | null;
  aiState: "idle" | "walk";
  aiTimer: number;
  vibeCooldown: number;
  thoughtCooldown: number;
  /** Seconds before this townsperson will start another overheard exchange. */
  chatCooldown: number;
  /** Seconds before this squad critter shows its species idle flourish again. */
  flourishCooldown: number;
  pendingReply?: { delay: number; text?: string; emote?: string } | null;
  localDef?: LocalCharacterDef;
  dialogueIndex: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  icon?: string;
  rotation: number;
  rotSpeed: number;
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

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function getActiveCritterFromStore(): Critter | null {
  const state = store.getState();
  if (!state.critters.length) return null;
  return (
    state.critters.find((c) => c.id === state.activeCritterId) ??
    state.critters[0] ??
    null
  );
}

export function isActorLowNeed(actor: Actor): boolean {
  return actor.hunger < 35 || actor.happiness < 35 || actor.energy < 35;
}

// Record (not switch) so a new RoomId fails the type check instead of silently
// inheriting sneaker-on-wood everywhere.
const SURFACE_BY_ROOM: Record<RoomId, FootstepSurface> = {
  den: "wood",
  shop: "wood",
  thrift: "wood",
  plaza: "stone",
  overlook: "stone",
  cove: "water",
  arcade: "tile",
  laundromat: "tile",
  greenhouse: "tile",
  drivein: "gravel",
};

/** What the player's boots land on in a given room. */
export function surfaceForRoom(roomId: RoomId): FootstepSurface {
  return SURFACE_BY_ROOM[roomId] ?? "wood";
}

export function createPlayerActor(room: RoomDef): Actor {
  const active = getActiveCritterFromStore();
  return {
    id: active?.id ?? "player",
    kind: "player",
    name: active?.name ?? "Buddy",
    roleTag: null,
    species: active?.species ?? "pebblin",
    paintBrush: active?.paintBrush ?? "classic",
    hat: active?.equippedHat ?? null,
    eyewear: active?.equippedEyewear ?? null,
    top: active?.equippedTop ?? null,
    neck: active?.equippedNeck ?? null,
    badgeColor: active?.badgeColor ?? "#e11d48",
    hunger: active?.hunger ?? 85,
    happiness: active?.happiness ?? 85,
    energy: active?.energy ?? 85,
    x: room.spawn.x,
    y: room.spawn.y,
    homeX: room.spawn.x,
    homeY: room.spawn.y,
    targetX: room.spawn.x,
    targetY: room.spawn.y,
    facing: 1,
    walkPhase: 0,
    isMoving: false,
    stepTimer: 0,
    dustTimer: 0,
    jumpOffset: 0,
    jumpVel: 0,
    idleSeed: 0.4,
    waveTimer: 0,
    speech: null,
    emote: null,
    aiState: "idle",
    aiTimer: 0,
    vibeCooldown: 0,
    thoughtCooldown: randRange(9, 16),
    chatCooldown: 0,
    flourishCooldown: 0,
    dialogueIndex: 0,
  };
}

export function syncPlayerFromStore(player: Actor): void {
  const active = getActiveCritterFromStore();
  if (!active) return;
  player.id = active.id;
  player.name = active.name;
  player.species = active.species;
  player.paintBrush = active.paintBrush ?? "classic";
  player.hat = active.equippedHat;
  player.eyewear = active.equippedEyewear;
  player.top = active.equippedTop;
  player.neck = active.equippedNeck;
  player.badgeColor = active.badgeColor;
  player.hunger = active.hunger;
  player.happiness = active.happiness;
  player.energy = active.energy;
}

export function syncDenSquadActors(roomId: RoomId, existingActors: Actor[]): Actor[] {
  if (roomId !== "den") return existingActors;
  const state = store.getState();
  const activeId = getActiveCritterFromStore()?.id ?? null;
  const roommates = state.critters.filter((c) => c.id !== activeId);
  const room = ROOMS[roomId];
  const { minX, maxX, minY, maxY } = room.walkBounds;

  const existingMap = new Map(
    existingActors.filter((a) => a.kind === "squad").map((a) => [a.id, a])
  );
  const nextActors: Actor[] = [];

  roommates.forEach((critter, idx) => {
    const existing = existingMap.get(critter.id);
    if (existing) {
      existing.name = critter.name;
      existing.species = critter.species;
      existing.paintBrush = critter.paintBrush ?? "classic";
      existing.hat = critter.equippedHat;
      existing.eyewear = critter.equippedEyewear;
      existing.top = critter.equippedTop;
      existing.neck = critter.equippedNeck;
      existing.badgeColor = critter.badgeColor;
      existing.hunger = critter.hunger;
      existing.happiness = critter.happiness;
      existing.energy = critter.energy;
      existing.roleTag = `LV.${critter.level}`;
      nextActors.push(existing);
    } else {
      const bandW = (maxX - minX - 100) / Math.max(1, roommates.length);
      const sx = clamp(
        minX + 50 + bandW * (idx + 0.5) + randRange(-28, 28),
        minX + 30,
        maxX - 30
      );
      const sy = randRange(minY + 35, maxY - 25);
      nextActors.push({
        id: critter.id,
        kind: "squad",
        name: critter.name,
        roleTag: `LV.${critter.level}`,
        species: critter.species,
        paintBrush: critter.paintBrush ?? "classic",
        hat: critter.equippedHat,
        eyewear: critter.equippedEyewear,
        top: critter.equippedTop,
        neck: critter.equippedNeck,
        badgeColor: critter.badgeColor,
        hunger: critter.hunger,
        happiness: critter.happiness,
        energy: critter.energy,
        x: sx,
        y: sy,
        homeX: sx,
        homeY: sy,
        targetX: sx,
        targetY: sy,
        facing: Math.random() < 0.5 ? 1 : -1,
        walkPhase: randRange(0, Math.PI * 2),
        isMoving: false,
        stepTimer: 0,
        dustTimer: 0,
        jumpOffset: 0,
        jumpVel: 0,
        idleSeed: randRange(0, Math.PI * 2),
        waveTimer: 0,
        speech: null,
        emote: null,
        aiState: "idle",
        aiTimer: randRange(2.0, 6.5),
        vibeCooldown: randRange(7, 16),
        thoughtCooldown: randRange(12, 22),
        chatCooldown: 0,
        flourishCooldown: randRange(8, 20),
        pendingReply: null,
        dialogueIndex: 0,
      });
    }
  });

  return nextActors;
}

export function populateRoomActors(
  roomId: RoomId,
  localDialogueIndices: Map<string, number>,
  presence: PresenceContext
): Actor[] {
  if (roomId === "den") {
    return syncDenSquadActors(roomId, []);
  }

  // Public rooms: only locals whose availability rules match right now.
  const actors: Actor[] = [];
  const roomWidth = ROOMS[roomId]?.worldWidth ?? CANVAS_W;
  const locals = localsForRoom(roomId, presence);
  for (const loc of locals) {
    const dialogueKey = loc.identity ?? loc.id;
    const savedIdx = localDialogueIndices.get(dialogueKey) ?? 0;
    actors.push({
      id: loc.id,
      kind: "local",
      name: loc.name,
      roleTag: `LOCAL • ${loc.role}`,
      species: loc.species,
      paintBrush: loc.paintBrush ?? "classic",
      hat: loc.hat,
      eyewear: loc.eyewear,
      top: loc.top ?? null,
      neck: loc.neck,
      badgeColor: SPECIES[loc.species]?.accentColor ?? "#2dd4bf",
      hunger: 85,
      happiness: 85,
      energy: 85,
      x: loc.x,
      y: loc.y,
      homeX: loc.x,
      homeY: loc.y,
      targetX: loc.x,
      targetY: loc.y,
      facing: loc.x > roomWidth * 0.5 ? -1 : 1,
      walkPhase: randRange(0, Math.PI * 2),
      isMoving: false,
      stepTimer: 0,
      dustTimer: 0,
      jumpOffset: 0,
      jumpVel: 0,
      idleSeed: randRange(0, Math.PI * 2),
      waveTimer: 0,
      speech: null,
      emote: null,
      aiState: "idle",
      aiTimer: randRange(2.2, 5.5),
      vibeCooldown: 999,
      thoughtCooldown: 999,
      chatCooldown: randRange(4, 14),
      flourishCooldown: 0,
      pendingReply: null,
      localDef: loc,
      dialogueIndex: savedIdx,
    });
  }
  return actors;
}

export function findActorAt(actors: Actor[], x: number, y: number): Actor | null {
  // Check front-most actors first
  const sorted = [...actors].sort((a, b) => b.y - a.y);
  for (const actor of sorted) {
    const dx = x - actor.x;
    const dy = y - (actor.y - CRITTER_HEIGHT * 0.45);
    if (Math.abs(dx) <= 38 && Math.abs(dy) <= 46) {
      return actor;
    }
  }
  return null;
}

function updateSingleActor(
  actor: Actor,
  dt: number,
  speed: number,
  particles: Particle[],
  stepRecordAccumRef: { value: number },
  surface: FootstepSurface
): void {
  const dx = actor.targetX - actor.x;
  const dy = actor.targetY - actor.y;
  const dist = Math.hypot(dx, dy);
  const low = isActorLowNeed(actor);

  if (dist > 3) {
    actor.isMoving = true;
    const move = Math.min(dist, speed * dt);
    actor.x += (dx / dist) * move;
    actor.y += (dy / dist) * move;
    if (Math.abs(dx) > 1.5) {
      actor.facing = dx > 0 ? 1 : -1;
    }
    actor.walkPhase += dt * (low ? 7.5 : 11.5);

    if (actor.kind === "player") {
      actor.stepTimer -= dt;
      if (actor.stepTimer <= 0) {
        sfx.stepOn(surface);
        actor.stepTimer = low ? 0.42 : 0.3;
      }
      stepRecordAccumRef.value += move;
      if (stepRecordAccumRef.value >= 26) {
        stepRecordAccumRef.value -= 26;
        store.recordStep();
      }
    }

    actor.dustTimer -= dt;
    if (actor.dustTimer <= 0) {
      actor.dustTimer = 0.19;
      particles.push({
        x: actor.x + randRange(-8, 8),
        y: actor.y - 2,
        vx: -actor.facing * randRange(8, 22),
        vy: randRange(-14, -4),
        size: randRange(3, 5.5),
        color: "rgba(244, 238, 223, 0.55)",
        life: 0.34,
        maxLife: 0.34,
        gravity: 16,
        rotation: 0,
        rotSpeed: 0,
      });
    }
  } else {
    actor.isMoving = false;
    actor.x = actor.targetX;
    actor.y = actor.targetY;
  }

  // Jump arc physics
  if (actor.jumpOffset < 0 || actor.jumpVel !== 0) {
    actor.jumpOffset += actor.jumpVel * dt;
    actor.jumpVel += 780 * dt;
    if (actor.jumpOffset >= 0) {
      actor.jumpOffset = 0;
      actor.jumpVel = 0;
    }
  }

  if (actor.waveTimer > 0) {
    actor.waveTimer = Math.max(0, actor.waveTimer - dt);
  }

  if (actor.speech) {
    actor.speech.timer -= dt;
    if (actor.speech.timer <= 0) actor.speech = null;
  }

  if (actor.emote) {
    actor.emote.timer -= dt;
    if (actor.emote.timer <= 0) actor.emote = null;
  }

  if (actor.pendingReply) {
    actor.pendingReply.delay -= dt;
    if (actor.pendingReply.delay <= 0) {
      const reply = actor.pendingReply;
      actor.pendingReply = null;
      if (reply.text) {
        actor.speech = {
          text: reply.text,
          timer: SPEECH_DURATION,
          maxTimer: SPEECH_DURATION,
        };
        actor.waveTimer = 0.5;
      }
      if (reply.emote) {
        actor.emote = {
          icon: reply.emote,
          timer: EMOTE_DURATION,
          maxTimer: EMOTE_DURATION,
        };
        actor.waveTimer = 0.5;
      }
    }
  }
}

/**
 * Species-flavored idle behavior for Attic roommates. Everything here reuses
 * existing animation state (jumpVel, waveTimer, emote, SQUAD_VIBES) so the
 * renderer stays untouched: a hop is just a jump arc, a sway is the existing
 * wave tilt, a sigh is a thought bubble.
 */
function updateSquadIdleFlourish(actor: Actor, room: RoomDef, dt: number): void {
  actor.flourishCooldown -= dt;
  if (actor.flourishCooldown > 0) return;

  // Reroll even when the critter is busy: the point is that the flourish is
  // occasional, not that it queues up behind a bubble.
  actor.flourishCooldown = randRange(12, 28);
  if (actor.isMoving || actor.speech || actor.emote) return;

  switch (actor.species) {
    case "pebblin":
      actor.jumpVel = -108; // little rock-hop
      break;
    case "mochibun":
      actor.jumpVel = -158; // doughy bounce
      break;
    case "sproutling":
      actor.waveTimer = 1.1; // leaves sway, no jump
      break;
    case "zappuff":
      actor.waveTimer = 0.5;
      actor.emote = {
        icon: pickRandom(SQUAD_EMOTES),
        timer: EMOTE_DURATION,
        maxTimer: EMOTE_DURATION,
      };
      break;
    case "mothling":
      // Drifts a few pixels toward the nearest glow instead of standing still.
      actor.targetX = clamp(
        actor.x + randRange(14, 26) * actor.facing,
        room.walkBounds.minX + 26,
        room.walkBounds.maxX - 26
      );
      actor.targetY = clamp(actor.y, room.walkBounds.minY + 18, room.walkBounds.maxY - 16);
      actor.aiState = "walk";
      actor.aiTimer = randRange(0.6, 1.2);
      break;
    case "scrawl":
      actor.waveTimer = 0.9; // slow head tilt
      break;
    case "static":
      actor.waveTimer = 0.45; // quick flicker
      break;
    case "vesper":
      actor.speech = {
        text: pickRandom(SQUAD_VIBES),
        timer: THOUGHT_DURATION,
        maxTimer: THOUGHT_DURATION,
        isThought: true,
      };
      break;
  }
}

function updateNpcActorAI(actor: Actor, room: RoomDef, dt: number): void {
  actor.chatCooldown = Math.max(0, actor.chatCooldown - dt);
  actor.aiTimer -= dt;
  if (actor.aiState === "idle") {
    if (actor.aiTimer <= 0) {
      actor.aiState = "walk";
      if (actor.kind === "local") {
        // Gentle pacing right around their local spot
        const tx = clamp(
          actor.homeX + randRange(-38, 38),
          room.walkBounds.minX + 16,
          room.walkBounds.maxX - 16
        );
        const ty = clamp(
          actor.homeY + randRange(-14, 14),
          room.walkBounds.minY + 12,
          room.walkBounds.maxY - 12
        );
        actor.targetX = tx;
        actor.targetY = ty;
        actor.aiTimer = randRange(3.2, 6.2);
      } else {
        // Squad critter lounging/wandering in the Attic Studio
        const tx = clamp(
          actor.x + randRange(-120, 120),
          room.walkBounds.minX + 26,
          room.walkBounds.maxX - 26
        );
        const ty = clamp(
          actor.y + randRange(-55, 55),
          room.walkBounds.minY + 18,
          room.walkBounds.maxY - 16
        );
        actor.targetX = tx;
        actor.targetY = ty;
        actor.aiTimer = randRange(3.0, 6.5);
      }
    }
  } else if (!actor.isMoving || actor.aiTimer <= 0) {
    actor.aiState = "idle";
    actor.aiTimer = actor.kind === "local" ? randRange(3.5, 8.0) : randRange(4.0, 9.5);
  }

  // Studio squad occasional quiet vibe / sigh
  if (actor.kind === "squad") {
    updateSquadIdleFlourish(actor, room, dt);

    actor.vibeCooldown -= dt;
    if (actor.vibeCooldown <= 0 && !actor.speech && !actor.emote) {
      actor.vibeCooldown = randRange(12, 24);
      if (Math.random() < 0.55) {
        actor.speech = {
          text: pickRandom(SQUAD_VIBES),
          timer: THOUGHT_DURATION,
          maxTimer: THOUGHT_DURATION,
          isThought: true,
        };
      } else {
        actor.emote = {
          icon: pickRandom(SQUAD_EMOTES),
          timer: EMOTE_DURATION,
          maxTimer: EMOTE_DURATION,
        };
      }
    }
  }
}

/**
 * Two idle townsfolk who are free to talk. Speech from a click, a vibe, or an
 * in-flight reply all disqualify a person, so a conversation never interrupts.
 */
function isFreeToChat(actor: Actor): boolean {
  return (
    actor.kind === "local" &&
    !actor.isMoving &&
    !actor.speech &&
    !actor.pendingReply &&
    actor.chatCooldown <= 0
  );
}

function speakerIsActor(speaker: string, actor: Actor): boolean {
  return speaker === actor.id || speaker.toLowerCase() === actor.name.toLowerCase();
}

/** Line 0 lands immediately; the reply routes through pendingReply so it trails. */
function startOverheardExchange(
  opener: Actor,
  responder: Actor,
  lines: readonly ConversationLine[]
): void {
  const [firstLine, replyLine, followUpLine] = lines;
  if (!firstLine || !replyLine) return;

  // Turn toward each other before speaking, so the bystander reads it as a chat.
  opener.facing = responder.x >= opener.x ? 1 : -1;
  responder.facing = opener.x >= responder.x ? 1 : -1;

  opener.speech = {
    text: firstLine.text,
    timer: SPEECH_DURATION,
    maxTimer: SPEECH_DURATION,
  };
  opener.waveTimer = 0.5;

  const replyDelay = randRange(
    CONVERSATION_REPLY_DELAY.min,
    CONVERSATION_REPLY_DELAY.max
  );
  responder.pendingReply = { delay: replyDelay, text: replyLine.text };

  // A third beat parks behind the opener's own bubble (which lasts
  // SPEECH_DURATION) so the lines land in order instead of stacking.
  if (followUpLine) {
    opener.pendingReply = {
      delay: replyDelay + SPEECH_DURATION * 0.75,
      text: followUpLine.text,
    };
  }

  const cooldown = randRange(CONVERSATION_COOLDOWN.min, CONVERSATION_COOLDOWN.max);
  opener.chatCooldown = cooldown;
  responder.chatCooldown = cooldown;
}

/** At most one exchange per room; the scan timer outside keeps it incidental. */
function tryOverheardConversation(actors: Actor[]): void {
  if (actors.some((actor) => actor.pendingReply)) return;

  for (const opener of actors) {
    if (!isFreeToChat(opener)) continue;
    for (const partner of actors) {
      if (partner === opener || !isFreeToChat(partner)) continue;
      if (
        Math.hypot(partner.x - opener.x, partner.y - opener.y) > CONVERSATION_RADIUS
      ) {
        continue;
      }
      const conversation = findConversation(opener.id, partner.id);
      if (!conversation) continue;

      // The data decides who opens; proximity decides who noticed first.
      const firstSpeaker = conversation.lines[0]?.speaker;
      if (!firstSpeaker) continue;
      if (speakerIsActor(firstSpeaker, opener)) {
        startOverheardExchange(opener, partner, conversation.lines);
        return;
      }
      if (speakerIsActor(firstSpeaker, partner)) {
        startOverheardExchange(partner, opener, conversation.lines);
        return;
      }
    }
  }
}

export function updateActors(
  player: Actor,
  actors: Actor[],
  room: RoomDef,
  dt: number,
  particles: Particle[],
  stepRecordAccum: number
): number {
  const accumRef = { value: stepRecordAccum };
  const surface = surfaceForRoom(room.id);

  // Emotional speed modifier for player
  const playerLow = isActorLowNeed(player);
  const playerThriving =
    player.hunger >= 70 && player.happiness >= 70 && player.energy >= 70;
  const playerSpeed = playerLow
    ? PLAYER_SPEED * 0.68
    : playerThriving
      ? PLAYER_SPEED * 1.06
      : PLAYER_SPEED;

  updateSingleActor(player, dt, playerSpeed, particles, accumRef, surface);

  // Occasional moody thought bubble when active critter has a low need
  if (playerLow && !player.speech && !player.isMoving) {
    player.thoughtCooldown -= dt;
    if (player.thoughtCooldown <= 0) {
      player.thoughtCooldown = randRange(15, 24);
      const pool =
        player.energy < 35
          ? TIRED_THOUGHTS
          : player.hunger < 35
            ? HUNGRY_THOUGHTS
            : SAD_THOUGHTS;
      player.speech = {
        text: pickRandom(pool),
        timer: THOUGHT_DURATION,
        maxTimer: THOUGHT_DURATION,
        isThought: true,
      };
    }
  }

  // Update Local Townsperson / Den Squad
  for (const actor of actors) {
    updateNpcActorAI(actor, room, dt);
    const speed =
      actor.kind === "local"
        ? LOCAL_SPEED
        : isActorLowNeed(actor)
          ? SQUAD_SPEED * 0.7
          : SQUAD_SPEED;
    updateSingleActor(actor, dt, speed, particles, accumRef, surface);
  }

  // Overheard town conversation: slow scan so it feels incidental, never staged.
  conversationScanTimer -= dt;
  if (conversationScanTimer <= 0) {
    conversationScanTimer = randRange(
      CONVERSATION_SCAN_DELAY.min,
      CONVERSATION_SCAN_DELAY.max
    );
    tryOverheardConversation(actors);
  }

  return accumRef.value;
}

function getActorDrawSize(actor: Actor, room?: RoomDef): number {
  if (!room) return 78;
  const depthT = clamp(
    (actor.y - room.walkBounds.minY) / Math.max(1, room.walkBounds.maxY - room.walkBounds.minY),
    0,
    1
  );
  return Math.round(68 + depthT * 18);
}

function renderLowNeedIndicator(
  ctx: CanvasRenderingContext2D,
  actor: Actor,
  drawY: number,
  elapsedTime: number,
  drawSize: number
): void {
  const topY = drawY - drawSize * 0.88 - 8;
  ctx.save();

  if (actor.energy < 35) {
    // Animated drifting sleepy zZz
    ctx.font = "italic 700 12px Georgia, serif";
    ctx.fillStyle = "#c4b5fd";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const phase = (elapsedTime * 0.75 + i * 0.33 + actor.idleSeed) % 1;
      const zx = actor.x + 14 + phase * 16;
      const zy = topY - phase * 22;
      ctx.globalAlpha = Math.sin(phase * Math.PI);
      const ch = i === 1 ? "Z" : "z";
      ctx.strokeText(ch, zx, zy);
      ctx.fillText(ch, zx, zy);
    }
  } else {
    // Animated tiny grey emotional raincloud
    const bob = Math.sin(elapsedTime * 2.8 + actor.idleSeed) * 2.5;
    const cx = actor.x;
    const cy = topY - 6 + bob;
    ctx.fillStyle = "#64748b";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx - 8, cy + 2, 6, 0, Math.PI * 2);
    ctx.arc(cx, cy - 1, 7.5, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy + 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) {
      const p = (elapsedTime * 2.2 + i * 0.33) % 1;
      const dx = cx - 5 + i * 5;
      const dy = cy + 7 + p * 10;
      ctx.globalAlpha = 1 - p;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 1, dy + 3.5);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function renderNameplate(ctx: CanvasRenderingContext2D, actor: Actor): void {
  ctx.save();
  ctx.font = "700 11px ui-monospace, 'Courier New', monospace";
  const nameW = ctx.measureText(actor.name).width;
  const pillW = Math.max(54, nameW + 22);
  const pillH = 20;
  const px = actor.x - pillW / 2;
  const py = actor.y + 11;

  ctx.fillStyle = "rgba(24, 21, 29, 0.88)";
  ctx.strokeStyle =
    actor.kind === "player"
      ? "rgba(244, 238, 223, 0.75)"
      : actor.kind === "local"
        ? "rgba(45, 212, 191, 0.65)"
        : "rgba(244, 238, 223, 0.45)";
  ctx.lineWidth = 1.2;
  roundedRectPath(ctx, px, py, pillW, pillH, 10);
  ctx.fill();
  ctx.stroke();

  // Accent dot
  ctx.fillStyle = actor.badgeColor;
  ctx.beginPath();
  ctx.arc(px + 9, py + pillH / 2, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Name
  ctx.fillStyle = "#f4eedf";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(actor.name, px + 16, py + pillH / 2 + 0.5);

  // Subtle moody role tag underneath for locals ("LOCAL • <role>") or squad ("LV.X")
  if (actor.roleTag) {
    ctx.font = "700 8.5px ui-monospace, 'Courier New', monospace";
    const tagText = actor.roleTag.toUpperCase();
    const tagW = ctx.measureText(tagText).width + 12;
    const tx = actor.x - tagW / 2;
    const ty = py + pillH + 3;
    ctx.fillStyle = "rgba(24, 21, 29, 0.76)";
    roundedRectPath(ctx, tx, ty, tagW, 14, 7);
    ctx.fill();
    ctx.fillStyle = actor.kind === "local" ? "#2dd4bf" : "#d6cfc2";
    ctx.textAlign = "center";
    ctx.fillText(tagText, actor.x, ty + 7.5);
  }

  ctx.restore();
}

export function renderActor(
  ctx: CanvasRenderingContext2D,
  actor: Actor,
  room: RoomDef,
  hoveredActorId: string | null,
  elapsedTime: number
): void {
  const low = isActorLowNeed(actor);
  const drawSize = getActorDrawSize(actor, room);
  const sizeRatio = drawSize / 96;

  // Ground shadow
  const shadowScale = clamp(1 + actor.jumpOffset / 120, 0.55, 1.05);
  ctx.save();
  ctx.fillStyle = "rgba(10, 8, 16, 0.36)";
  ctx.beginPath();
  ctx.ellipse(
    actor.x,
    actor.y + 3,
    28 * sizeRatio * shadowScale,
    10 * sizeRatio * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Subtle hover ring for clickable locals / squad
  if (hoveredActorId === actor.id) {
    ctx.strokeStyle = actor.kind === "local" ? "#2dd4bf" : "#e11d48";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 3, 34 * sizeRatio, 12.5 * sizeRatio, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // Motion / emotional squash, stretch, bob & tilt
  let hopY = 0;
  let walkTilt = 0;
  let squashX = 1;
  let squashY = 1;

  if (actor.isMoving) {
    const s = Math.sin(actor.walkPhase);
    hopY = -Math.abs(s) * (low ? 4.2 : 9.5);
    walkTilt = s * (low ? 0.045 : 0.085);
    squashX = 1 + Math.abs(s) * 0.05;
    squashY = 1 - Math.abs(s) * 0.05;
  } else {
    const breathe = Math.sin(elapsedTime * (low ? 1.8 : 2.8) + actor.idleSeed);
    squashX = 1 + breathe * 0.025;
    squashY = 1 - breathe * 0.025;
    if (actor.waveTimer > 0) {
      walkTilt = Math.sin(elapsedTime * 22) * 0.1;
    }
  }

  if (low) {
    hopY += 2.5;
  }

  const drawY = actor.y + actor.jumpOffset + hopY;

  ctx.save();
  ctx.translate(actor.x, drawY);
  drawCritterAt(ctx, {
    species: actor.species,
    paintBrush: actor.paintBrush,
    hat: actor.hat,
    eyewear: actor.eyewear,
    top: actor.top,
    neck: actor.neck,
    x: 0,
    y: 0,
    drawSize,
    facing: actor.facing,
    time: elapsedTime,
    slump: low ? 0.55 : 0,
    tilt: walkTilt,
    squashX,
    squashY,
  });
  ctx.restore();

  // Emotional low-need indicator floating above head (tiny raincloud or sleepy zZz)
  if (low) {
    renderLowNeedIndicator(ctx, actor, drawY, elapsedTime, drawSize);
  }

  // Moody nameplate
  renderNameplate(ctx, actor);
}

export function renderActorOverlays(
  ctx: CanvasRenderingContext2D,
  actor: Actor,
  cameraX = 0,
  canvasW = CANVAS_W,
  room?: RoomDef
): void {
  const drawSize = getActorDrawSize(actor, room);
  const headY = actor.y + actor.jumpOffset - drawSize * 0.88 - 14;

  // Floating Emote
  if (actor.emote) {
    const progress = 1 - actor.emote.timer / actor.emote.maxTimer;
    const alpha = progress > 0.75 ? (1 - progress) / 0.25 : 1;
    const floatY = headY - 8 - progress * 22;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = "#18151d";
    ctx.strokeStyle = "#f4eedf";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(actor.x, floatY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(actor.emote.icon, actor.x, floatY + 1);
    ctx.restore();
  }

  // Speech or Thought Bubble (zine / comic-ink style)
  if (actor.speech) {
    const sp = actor.speech;
    const alpha = sp.timer < 0.45 ? sp.timer / 0.45 : 1;
    const isThought = Boolean(sp.isThought);

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = isThought
      ? "italic 600 11.5px Georgia, serif"
      : "600 12px Georgia, 'Times New Roman', serif";

    // Word-wrap to max 195px
    const words = sp.text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > 188 && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineH = 15.5;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 46);
    const boxW = maxLineW + 22;
    const boxH = lines.length * lineH + 14;
    const bx = clamp(actor.x - boxW / 2, cameraX + 10, cameraX + canvasW - boxW - 10);
    const by = Math.max(10, headY - boxH - (actor.emote ? 28 : 8));

    // Offset ink drop shadow
    ctx.fillStyle = "rgba(12, 9, 18, 0.55)";
    roundedRectPath(ctx, bx + 2.5, by + 2.5, boxW, boxH, isThought ? 14 : 8);
    ctx.fill();

    // Bubble body
    ctx.fillStyle = isThought ? "#ebe6f4" : "#f4eedf";
    ctx.strokeStyle = "#18151d";
    ctx.lineWidth = 1.8;
    roundedRectPath(ctx, bx, by, boxW, boxH, isThought ? 14 : 8);
    ctx.fill();
    ctx.stroke();

    // Tail or thought dots
    const tailX = clamp(actor.x, bx + 14, bx + boxW - 14);
    if (isThought) {
      ctx.fillStyle = "#ebe6f4";
      ctx.beginPath();
      ctx.arc(tailX, by + boxH + 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tailX - 2, by + boxH + 10, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#f4eedf";
      ctx.beginPath();
      ctx.moveTo(tailX - 6, by + boxH - 1);
      ctx.lineTo(tailX, by + boxH + 8);
      ctx.lineTo(tailX + 6, by + boxH - 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tailX - 6, by + boxH);
      ctx.lineTo(tailX, by + boxH + 8);
      ctx.lineTo(tailX + 6, by + boxH);
      ctx.stroke();
    }

    // Text
    ctx.fillStyle = "#18151d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx + boxW / 2, by + 13 + idx * lineH);
    });

    ctx.restore();
  }
}
