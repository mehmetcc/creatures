/**
 * Procedural room ambience, surface-aware footsteps & room-transition cue.
 *
 * Every layer is built from oscillators, looping filtered-noise beds, LFOs and
 * gain envelopes — no samples, no fetches. A scene owns its own node graph and
 * timers; `destroy()` is the single teardown path so the engine can crossfade
 * rooms without leaking scheduled voices or timeouts.
 */

import type { RoomId, WeatherKind } from "../types";
import { playNoise, playStep, playTone } from "./sfx";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type AmbiencePhase = "dawn" | "day" | "golden" | "night";

export type FootstepSurface =
  | "wood"
  | "stone"
  | "gravel"
  | "water"
  | "carpet"
  | "tile";

export interface AmbienceRequest {
  roomId: RoomId;
  weather: WeatherKind;
  phase: AmbiencePhase;
}

/**
 * A live ambience graph. `gain` is a 0..1 crossfade handle: it starts silent
 * and the engine ramps it, so callers must not treat it as a mix level.
 */
export interface AmbienceScene {
  gain: GainNode;
  destroy(): void;
}

/** Cheap scene identity used to skip redundant rebuilds. */
export function ambienceKey(request: AmbienceRequest): string {
  return `${request.roomId}|${request.weather}|${request.phase}`;
}

/**
 * Local-clock phase helper for callers that only know the wall clock.
 * Mirrors the town's day-phase boundaries so audio and lighting agree.
 */
export function ambiencePhaseForHour(hour: number): AmbiencePhase {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "golden";
  return "night";
}

// ---------------------------------------------------------------------------
// Shared noise texture
// ---------------------------------------------------------------------------

const textureCache = new WeakMap<AudioContext, AudioBuffer>();

/** Cached ~3s pink-noise texture; loops seamlessly because noise is dense. */
function getTextureBuffer(ctx: AudioContext): AudioBuffer {
  const cached = textureCache.get(ctx);
  if (cached && cached.sampleRate === ctx.sampleRate) return cached;

  const length = Math.floor(ctx.sampleRate * 3);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Paul Kellet pink-noise approximation — softer than white for beds.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }

  textureCache.set(ctx, buffer);
  return buffer;
}

// ---------------------------------------------------------------------------
// Weather / phase shaping
// ---------------------------------------------------------------------------

interface WeatherShape {
  cutoff: number;
  level: number;
}

/**
 * Rain & storm already own the foreground through the engine's rain layer, so
 * ambience ducks and closes down instead of competing with it.
 */
function weatherShape(weather: WeatherKind): WeatherShape {
  switch (weather) {
    case "rain":
      return { cutoff: 900, level: 0.62 };
    case "storm":
      return { cutoff: 640, level: 0.48 };
    case "snow":
      return { cutoff: 1500, level: 0.85 };
    case "overcast":
      return { cutoff: 1900, level: 0.92 };
    default:
      return { cutoff: 2800, level: 1 };
  }
}

function birdPhaseWeight(phase: AmbiencePhase): number {
  switch (phase) {
    case "dawn":
      return 1;
    case "day":
      return 0.85;
    case "golden":
      return 0.5;
    default:
      return 0.12;
  }
}

function birdWeatherFactor(weather: WeatherKind): number {
  switch (weather) {
    case "sunny":
      return 1;
    case "clear":
      return 0.85;
    case "overcast":
      return 0.65;
    case "snow":
      return 0.3;
    case "rain":
      return 0.25;
    default:
      return 0.15;
  }
}

function cricketPhaseWeight(phase: AmbiencePhase): number {
  switch (phase) {
    case "night":
      return 1;
    case "golden":
      return 0.4;
    case "dawn":
      return 0.25;
    default:
      return 0;
  }
}

function cricketWeatherFactor(weather: WeatherKind): number {
  if (weather === "rain") return 0.5;
  if (weather === "storm") return 0.3;
  if (weather === "snow") return 0;
  return 1;
}

/** Rooms that can hear the outdoors leaking in. */
const BIRD_WEIGHT_BY_ROOM: Partial<Record<RoomId, number>> = {
  plaza: 1,
  overlook: 0.55,
  cove: 0.45,
  greenhouse: 0.5,
  drivein: 0.6,
};

const CRICKET_WEIGHT_BY_ROOM: Partial<Record<RoomId, number>> = {
  plaza: 0.9,
  overlook: 0.8,
  cove: 0.9,
  greenhouse: 1,
  drivein: 1,
};

// ---------------------------------------------------------------------------
// Scene builder
// ---------------------------------------------------------------------------

function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

interface NoiseBedOptions {
  filterType: BiquadFilterType;
  freq: number;
  q?: number;
  volume: number;
  /** Slow LFO on the bed's own gain (breathing). */
  wobbleRate?: number;
  wobbleDepth?: number;
  /** Slow LFO on the filter cutoff (gusts, lapping, flutter). */
  sweepRate?: number;
  sweepDepth?: number;
}

/**
 * Owns the node graph and timers for one room scene. All layers feed a shared
 * lowpass so weather ducking is one change, not per-layer bookkeeping.
 */
class SceneBuilder {
  public readonly gain: GainNode;

  private readonly ctx: AudioContext;
  private readonly filter: BiquadFilterNode;
  private readonly master: GainNode;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly timers = new Set<number>();
  private readonly browser = typeof window !== "undefined";
  private destroyed = false;

  constructor(ctx: AudioContext, dest: AudioNode, request: AmbienceRequest) {
    this.ctx = ctx;
    const shape = weatherShape(request.weather);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = shape.cutoff;
    this.filter.Q.value = 0.4;

    this.master = ctx.createGain();
    this.master.gain.value = shape.level;

    // Starts silent by design; the engine owns the crossfade ramp.
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;

    this.filter.connect(this.master);
    this.master.connect(this.gain);
    this.gain.connect(dest);
  }

  // -- layer vocabulary -----------------------------------------------------
  // These are intentionally module-public (the class is not exported): room
  // composers below build scenes by naming layers, not by touching nodes.

  private keep(...nodes: AudioNode[]): void {
    this.nodes.push(...nodes);
  }

  private startSource(source: AudioScheduledSourceNode): void {
    source.start();
    this.sources.push(source);
  }

  /** One sine/triangle oscillator through its own lowpass cushion. */
  drone(
    type: OscillatorType,
    freq: number,
    volume: number,
    cutoff = 600,
    detune = 0
  ): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = cutoff;
    lp.Q.value = 0.5;

    const g = this.ctx.createGain();
    g.gain.value = volume;

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.filter);

    this.keep(osc, lp, g);
    this.startSource(osc);
    return osc;
  }

  /** Mains-style hum: fundamental plus a quiet octave. */
  hum(freq: number, volume: number): void {
    this.drone("sine", freq, volume, 420);
    this.drone("sine", freq * 2, volume * 0.45, 700);
    this.drone("sine", freq * 3, volume * 0.16, 900);
  }

  private modulate(param: AudioParam, rate: number, depth: number): void {
    const lfo = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = rate;
    gain.gain.value = depth;
    lfo.connect(gain);
    gain.connect(param);
    this.keep(lfo, gain);
    this.startSource(lfo);
  }

  /** Looping filtered-noise bed, optionally breathing or sweeping. */
  noiseBed(opts: NoiseBedOptions): void {
    const src = this.ctx.createBufferSource();
    src.buffer = getTextureBuffer(this.ctx);
    src.loop = true;

    const band = this.ctx.createBiquadFilter();
    band.type = opts.filterType;
    band.frequency.value = opts.freq;
    band.Q.value = opts.q ?? 0.8;

    const gain = this.ctx.createGain();
    gain.gain.value = opts.volume;

    src.connect(band);
    band.connect(gain);
    gain.connect(this.filter);

    this.keep(src, band, gain);
    this.startSource(src);

    if (opts.wobbleRate && opts.wobbleDepth) {
      this.modulate(gain.gain, opts.wobbleRate, opts.wobbleDepth);
    }
    if (opts.sweepRate && opts.sweepDepth) {
      this.modulate(band.frequency, opts.sweepRate, opts.sweepDepth);
    }
  }

  /** Recursive randomized timer; every id is tracked for teardown. */
  private every(minMs: number, maxMs: number, fire: () => void): void {
    if (!this.browser) return;

    const schedule = (): void => {
      if (this.destroyed) return;
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        if (this.destroyed) return;
        // Skip silently while suspended so no voices pile up.
        if (this.ctx.state === "running") fire();
        schedule();
      }, randBetween(minMs, maxMs));
      this.timers.add(id);
    };

    schedule();
  }

  // -- one-shot voices ------------------------------------------------------

  crackle(minMs: number, maxMs: number, volume: number): void {
    this.every(minMs, maxMs, () => {
      playNoise(this.ctx, this.filter, {
        startTime: this.ctx.currentTime + 0.02,
        duration: randBetween(0.006, 0.02),
        filterType: "bandpass",
        freq: randBetween(2200, 5200),
        q: 2.4,
        volume,
        attack: 0.001,
      });
    });
  }

  hangerTick(minMs: number, maxMs: number, volume: number): void {
    this.every(minMs, maxMs, () => {
      const t = this.ctx.currentTime + 0.02;
      playNoise(this.ctx, this.filter, {
        startTime: t,
        duration: 0.012,
        filterType: "bandpass",
        freq: randBetween(3200, 4100),
        q: 3,
        volume,
        attack: 0.001,
      });
      playTone(this.ctx, this.filter, {
        type: "triangle",
        freq: randBetween(2300, 2600),
        endFreq: randBetween(1750, 2000),
        startTime: t,
        duration: 0.035,
        attack: 0.002,
        volume: volume * 0.55,
      });
    });
  }

  birds(weight: number): void {
    this.every(2400, 7200, () => {
      if (Math.random() > weight) return;
      const t = this.ctx.currentTime + 0.02;
      const base = randBetween(1800, 3100);
      const notes = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) {
        playTone(this.ctx, this.filter, {
          type: "sine",
          freq: base * randBetween(0.94, 1.06),
          endFreq: base * randBetween(1.16, 1.42),
          startTime: t + i * randBetween(0.055, 0.1),
          duration: randBetween(0.045, 0.085),
          attack: 0.012,
          volume: randBetween(0.0026, 0.0052),
        });
      }
    });
  }

  crickets(weight: number): void {
    this.every(900, 2600, () => {
      if (Math.random() > weight) return;
      const t = this.ctx.currentTime + 0.02;
      const freq = randBetween(4200, 5200);
      const pulses = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < pulses; i++) {
        playTone(this.ctx, this.filter, {
          type: "sine",
          freq,
          endFreq: freq * 0.97,
          startTime: t + i * 0.032,
          duration: 0.017,
          attack: 0.002,
          volume: 0.0032,
        });
      }
    });
  }

  waterLap(volume: number): void {
    this.noiseBed({
      filterType: "bandpass",
      freq: 470,
      q: 0.7,
      volume,
      wobbleRate: 0.11,
      wobbleDepth: volume * 0.55,
    });
    this.noiseBed({
      filterType: "bandpass",
      freq: 1150,
      q: 0.9,
      volume: volume * 0.4,
      wobbleRate: 0.17,
      wobbleDepth: volume * 0.22,
    });
  }

  drips(volume: number): void {
    this.every(1400, 4200, () => {
      const t = this.ctx.currentTime + 0.02;
      playTone(this.ctx, this.filter, {
        type: "sine",
        freq: randBetween(1100, 1500),
        endFreq: randBetween(480, 640),
        startTime: t,
        duration: 0.07,
        attack: 0.002,
        volume,
      });
      playNoise(this.ctx, this.filter, {
        startTime: t + 0.004,
        duration: 0.02,
        filterType: "bandpass",
        freq: 1500,
        q: 2,
        volume: volume * 0.5,
        attack: 0.001,
      });
    });
  }

  projector(volume: number): void {
    // Motor flutter under the clatter.
    this.noiseBed({
      filterType: "lowpass",
      freq: 620,
      q: 0.7,
      volume: volume * 0.55,
      wobbleRate: 9.5,
      wobbleDepth: volume * 0.22,
    });
    this.every(130, 240, () => {
      playNoise(this.ctx, this.filter, {
        startTime: this.ctx.currentTime + 0.02,
        duration: 0.012,
        filterType: "highpass",
        freq: 1900,
        q: 1.1,
        volume: volume * 0.35,
        attack: 0.001,
      });
    });
  }

  dryer(minMs: number, maxMs: number, volume: number): void {
    this.every(minMs, maxMs, () => {
      const t = this.ctx.currentTime + 0.02;
      playTone(this.ctx, this.filter, {
        type: "sine",
        freq: 62,
        endFreq: 36,
        startTime: t,
        duration: 0.34,
        attack: 0.02,
        volume,
      });
      playNoise(this.ctx, this.filter, {
        startTime: t,
        duration: 0.3,
        filterType: "lowpass",
        freq: 190,
        q: 0.7,
        volume: volume * 0.45,
        attack: 0.03,
      });
    });
  }

  drums(volume: number): void {
    this.every(360, 620, () => {
      if (Math.random() < 0.14) return; // Leave gaps so it feels distant.
      const t = this.ctx.currentTime + 0.02;
      playTone(this.ctx, this.filter, {
        type: "sine",
        freq: randBetween(64, 74),
        endFreq: 40,
        startTime: t,
        duration: 0.24,
        attack: 0.006,
        volume,
      });
      playNoise(this.ctx, this.filter, {
        startTime: t,
        duration: 0.16,
        filterType: "lowpass",
        freq: 220,
        q: 0.7,
        volume: volume * 0.35,
        attack: 0.008,
      });
    });
  }

  buoy(volume: number): void {
    this.every(6500, 12000, () => {
      const t = this.ctx.currentTime + 0.02;
      const freq = randBetween(178, 218);
      playTone(this.ctx, this.filter, {
        type: "sine",
        freq,
        startTime: t,
        duration: 1.6,
        attack: 0.03,
        volume,
      });
      playTone(this.ctx, this.filter, {
        type: "sine",
        freq: freq * 2.01,
        startTime: t,
        duration: 1.05,
        attack: 0.03,
        volume: volume * 0.35,
      });
    });
  }

  gulls(volume: number): void {
    this.every(9000, 18000, () => {
      const t = this.ctx.currentTime + 0.02;
      const base = randBetween(1050, 1450);
      playTone(this.ctx, this.filter, {
        type: "triangle",
        freq: base,
        endFreq: base * 1.24,
        startTime: t,
        duration: 0.12,
        attack: 0.01,
        volume,
      });
      playTone(this.ctx, this.filter, {
        type: "triangle",
        freq: base * 1.1,
        endFreq: base * 0.7,
        startTime: t + 0.14,
        duration: 0.18,
        attack: 0.012,
        volume: volume * 0.8,
      });
    });
  }

  // -- teardown -------------------------------------------------------------

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.browser) {
      for (const id of this.timers) window.clearTimeout(id);
    }
    this.timers.clear();

    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
    this.sources.length = 0;

    for (const node of this.nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.nodes.length = 0;

    for (const node of [this.filter, this.master, this.gain]) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Room scenes
// ---------------------------------------------------------------------------

function buildRoomLayers(builder: SceneBuilder, request: AmbienceRequest): void {
  switch (request.roomId) {
    case "den":
      // Warm room tone + faint lamp hum (the Attic never fully goes quiet).
      builder.drone("triangle", 74, 0.0055, 420, -4);
      builder.drone("sine", 111, 0.0022, 520, 5);
      builder.hum(120, 0.0018);
      builder.noiseBed({ filterType: "lowpass", freq: 720, q: 0.6, volume: 0.0022 });
      break;

    case "shop":
      builder.drone("triangle", 90, 0.0048, 460, -3);
      builder.drone("sine", 135, 0.002, 560, 4);
      builder.hum(60, 0.0014);
      builder.crackle(340, 1150, 0.0035);
      break;

    case "thrift":
      builder.drone("triangle", 108, 0.0046, 480);
      builder.drone("sine", 162, 0.0018, 620, 6);
      builder.noiseBed({ filterType: "lowpass", freq: 950, q: 0.6, volume: 0.0018 });
      builder.hangerTick(4500, 9000, 0.0038);
      break;

    case "plaza":
      builder.noiseBed({
        filterType: "bandpass",
        freq: 380,
        q: 0.7,
        volume: 0.008,
        sweepRate: 0.05,
        sweepDepth: 190,
      });
      builder.drone("sine", 58, 0.002, 260);
      break;

    case "cove":
      builder.waterLap(0.0095);
      builder.drone("sine", 66, 0.0022, 300);
      builder.buoy(0.0042);
      builder.gulls(0.0032);
      break;

    case "arcade":
      builder.hum(60, 0.0052);
      // Amp stack plus CRT cabinet buzz: two soft saws, heavily low-passed.
      builder.drone("sawtooth", 120, 0.0016, 560);
      builder.drone("sawtooth", 240, 0.001, 900, 7);
      builder.noiseBed({ filterType: "lowpass", freq: 880, q: 0.6, volume: 0.0018 });
      builder.drums(0.011);
      break;

    case "overlook":
      builder.noiseBed({
        filterType: "bandpass",
        freq: 470,
        q: 0.8,
        volume: 0.0085,
        sweepRate: 0.06,
        sweepDepth: 230,
      });
      builder.drone("sine", 52, 0.0022, 260);
      builder.drone("triangle", 78, 0.0016, 320);
      break;

    case "laundromat":
      builder.hum(120, 0.0032);
      builder.noiseBed({
        filterType: "bandpass",
        freq: 2600,
        q: 1.4,
        volume: 0.0012,
        wobbleRate: 0.5,
        wobbleDepth: 0.0006,
      });
      builder.dryer(7000, 13000, 0.012);
      break;

    case "greenhouse":
      builder.noiseBed({
        filterType: "bandpass",
        freq: 2200,
        q: 0.9,
        volume: 0.0045,
        wobbleRate: 0.23,
        wobbleDepth: 0.0022,
      });
      builder.drone("sine", 96, 0.0018, 380);
      builder.drips(0.0038);
      break;

    case "drivein":
      builder.projector(0.0028);
      builder.drone("triangle", 88, 0.0028, 400);
      builder.noiseBed({ filterType: "lowpass", freq: 760, q: 0.6, volume: 0.0016 });
      break;
  }
}

/** Weather + time-of-day dressing shared by every room. */
function buildSharedLayers(builder: SceneBuilder, request: AmbienceRequest): void {
  const birdWeight =
    birdPhaseWeight(request.phase) *
    birdWeatherFactor(request.weather) *
    (BIRD_WEIGHT_BY_ROOM[request.roomId] ?? 0);
  if (birdWeight > 0.1) {
    builder.birds(Math.min(1, birdWeight));
  }

  const cricketWeight =
    cricketPhaseWeight(request.phase) *
    cricketWeatherFactor(request.weather) *
    (CRICKET_WEIGHT_BY_ROOM[request.roomId] ?? 0);
  if (cricketWeight > 0.1) {
    builder.crickets(Math.min(1, cricketWeight));
  }
}

/**
 * Build a room scene. The returned gain starts at 0 so the engine can ramp it
 * in; leaving it untouched means silence, never a jump-scare.
 */
export function createAmbience(
  ctx: AudioContext,
  dest: AudioNode,
  request: AmbienceRequest
): AmbienceScene {
  const builder = new SceneBuilder(ctx, dest, request);
  buildRoomLayers(builder, request);
  buildSharedLayers(builder, request);
  return builder;
}

// ---------------------------------------------------------------------------
// Surface-aware footsteps
// ---------------------------------------------------------------------------

/**
 * One footfall colored by the floor. Unknown surfaces degrade to the neutral
 * waddle step so callers can feed data-driven surface strings safely.
 */
export function playFootstep(
  ctx: AudioContext,
  out: AudioNode,
  now: number,
  surface: FootstepSurface
): void {
  const jitter = 0.94 + Math.random() * 0.12;

  switch (surface) {
    case "wood":
      playTone(ctx, out, {
        type: "sine",
        freq: 150 * jitter,
        endFreq: 68 * jitter,
        startTime: now,
        duration: 0.075,
        attack: 0.004,
        volume: 0.2,
      });
      playNoise(ctx, out, {
        startTime: now,
        duration: 0.05,
        filterType: "bandpass",
        freq: 620 * jitter,
        endFreq: 420 * jitter,
        q: 2.4,
        volume: 0.09,
        attack: 0.003,
      });
      playTone(ctx, out, {
        type: "triangle",
        freq: 300 * jitter,
        endFreq: 182 * jitter,
        startTime: now,
        duration: 0.03,
        attack: 0.002,
        volume: 0.05,
      });
      break;

    case "stone":
      playNoise(ctx, out, {
        startTime: now,
        duration: 0.026,
        filterType: "bandpass",
        freq: 2100 * jitter,
        q: 1.6,
        volume: 0.15,
        attack: 0.001,
      });
      playTone(ctx, out, {
        type: "triangle",
        freq: 420 * jitter,
        endFreq: 260 * jitter,
        startTime: now,
        duration: 0.035,
        attack: 0.002,
        volume: 0.1,
      });
      playTone(ctx, out, {
        type: "sine",
        freq: 128 * jitter,
        endFreq: 70 * jitter,
        startTime: now,
        duration: 0.05,
        attack: 0.003,
        volume: 0.14,
      });
      break;

    case "gravel": {
      // Loose grit: a cluster of tiny grains over a soft body thud.
      for (let i = 0; i < 5; i++) {
        playNoise(ctx, out, {
          startTime: now + i * 0.009 + Math.random() * 0.006,
          duration: 0.012,
          filterType: "highpass",
          freq: randBetween(2600, 3600),
          q: 0.8,
          volume: 0.05,
          attack: 0.001,
        });
      }
      playTone(ctx, out, {
        type: "sine",
        freq: 122 * jitter,
        endFreq: 58 * jitter,
        startTime: now,
        duration: 0.055,
        attack: 0.004,
        volume: 0.12,
      });
      break;
    }

    case "water":
      playNoise(ctx, out, {
        startTime: now,
        duration: 0.15,
        filterType: "bandpass",
        freq: 1800 * jitter,
        endFreq: 620 * jitter,
        q: 1.1,
        volume: 0.16,
        attack: 0.004,
      });
      playTone(ctx, out, {
        type: "sine",
        freq: 430 * jitter,
        endFreq: 180 * jitter,
        startTime: now,
        duration: 0.08,
        attack: 0.003,
        volume: 0.08,
      });
      playTone(ctx, out, {
        type: "sine",
        freq: 1180 * jitter,
        endFreq: 760 * jitter,
        startTime: now + 0.06,
        duration: 0.045,
        attack: 0.002,
        volume: 0.04,
      });
      break;

    case "carpet":
      playTone(ctx, out, {
        type: "sine",
        freq: 118 * jitter,
        endFreq: 58 * jitter,
        startTime: now,
        duration: 0.06,
        attack: 0.006,
        volume: 0.12,
      });
      playNoise(ctx, out, {
        startTime: now,
        duration: 0.05,
        filterType: "lowpass",
        freq: 480,
        q: 0.7,
        volume: 0.05,
        attack: 0.005,
      });
      break;

    case "tile":
      playNoise(ctx, out, {
        startTime: now,
        duration: 0.018,
        filterType: "highpass",
        freq: 2400 * jitter,
        q: 1.0,
        volume: 0.14,
        attack: 0.001,
      });
      playTone(ctx, out, {
        type: "triangle",
        freq: 900 * jitter,
        endFreq: 600 * jitter,
        startTime: now,
        duration: 0.02,
        attack: 0.001,
        volume: 0.06,
      });
      playTone(ctx, out, {
        type: "sine",
        freq: 160 * jitter,
        endFreq: 80 * jitter,
        startTime: now,
        duration: 0.05,
        attack: 0.003,
        volume: 0.14,
      });
      break;

    default:
      // Defensive fallback for future surfaces not yet voiced here.
      playStep(ctx, out, now);
      break;
  }
}

// ---------------------------------------------------------------------------
// Room transition cue
// ---------------------------------------------------------------------------

/** Soft door-hinge whoosh + room bloom; quieter sibling of `door()`. */
export function playRoomTransition(ctx: AudioContext, out: AudioNode, now: number): void {
  // Air moving past the doorframe.
  playNoise(ctx, out, {
    startTime: now,
    duration: 0.42,
    filterType: "bandpass",
    freq: 300,
    endFreq: 1150,
    q: 1.2,
    volume: 0.1,
    attack: 0.07,
  });
  // Low room bloom as the new space opens up.
  playTone(ctx, out, {
    type: "sine",
    freq: 110,
    endFreq: 82,
    startTime: now + 0.02,
    duration: 0.5,
    attack: 0.04,
    volume: 0.08,
  });
  // Faint latch tick in the middle of the move.
  playNoise(ctx, out, {
    startTime: now + 0.05,
    duration: 0.014,
    filterType: "bandpass",
    freq: 520,
    q: 2.2,
    volume: 0.05,
    attack: 0.001,
  });
  // Airy arrival chime, tucked back so it reads as a room, not a victory.
  playTone(ctx, out, {
    type: "sine",
    freq: 659.25,
    startTime: now + 0.16,
    duration: 0.34,
    attack: 0.02,
    volume: 0.045,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: 987.77,
    startTime: now + 0.22,
    duration: 0.3,
    attack: 0.02,
    volume: 0.035,
  });
}
