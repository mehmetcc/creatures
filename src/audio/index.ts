/**
 * 2003 Indie-Punk / Midwest-Emo / Lo-Fi Web Audio Mixtape Synthesizer
 * + Ambient Windowpane Rain Engine + Tactile SFX.
 *
 * Zero-dependency, SSR-safe, self-cleaning Web Audio node lifecycle.
 */

import type { RoomId, WeatherKind } from "../types";
import {
  ambienceKey,
  createAmbience,
  playFootstep,
  playRoomTransition,
  type AmbiencePhase,
  type AmbienceRequest,
  type AmbienceScene,
  type FootstepSurface,
} from "./ambience";
import { playGuitarRiff } from "./guitar";
import {
  playBad,
  playCatch,
  playClick,
  playCoin,
  playDoor,
  playEmote,
  playFeed,
  playPet,
  playPop,
  playShutter,
  playSplat,
  playStamp,
  playStep,
} from "./sfx";
import {
  normalizeTrackIndex,
  scheduleTrackStep,
  TRACK_BPMS,
  type TrackIndex,
} from "./tracks";

type AudioContextCtor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  AudioContext?: AudioContextCtor;
  webkitAudioContext?: AudioContextCtor;
}

const BGM_VOLUME = 0.08;
const RAIN_VOLUME = 0.035;
const SFX_VOLUME = 0.35;
/** Room ambience scenes carry their own low absolute levels; this bus is unity. */
const AMBIENCE_BUS_VOLUME = 1;
const AMBIENCE_FADE_SECONDS = 0.6;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmToneFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;

  private rainBuffer: AudioBuffer | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainNodes: AudioNode[] = [];
  private rainStopTimer: number | null = null;

  private ambienceScene: AmbienceScene | null = null;
  private ambienceRequest: AmbienceRequest | null = null;
  private ambienceKey: string | null = null;
  private ambienceResumePending = false;
  /** Scenes fading out after a room swap, keyed by their retire timer. */
  private readonly retiringScenes = new Map<number, AmbienceScene>();

  private muted = false;
  private bgmEnabled = true;
  private rainEnabled = false;
  private currentTrack: TrackIndex = 0;

  private bgmWanted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;

  /** Guard for SSR / environments without Web Audio */
  private isBrowser(): boolean {
    return typeof window !== "undefined";
  }

  /** Lazily initialize AudioContext and master buses */
  private ensureContext(): AudioContext | null {
    if (!this.isBrowser()) return null;

    if (!this.ctx) {
      const win = window as WindowWithWebkitAudio;
      const Ctor = win.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return null;

      try {
        const ctx = new Ctor();
        this.ctx = ctx;

        // SFX master bus
        this.sfxGain = ctx.createGain();
        this.sfxGain.gain.value = this.muted ? 0 : SFX_VOLUME;
        this.sfxGain.connect(ctx.destination);

        // BGM master bus with subtle analog tape warmth filter
        this.bgmToneFilter = ctx.createBiquadFilter();
        this.bgmToneFilter.type = "lowpass";
        this.bgmToneFilter.frequency.value = 5400;
        this.bgmToneFilter.Q.value = 0.5;

        this.bgmGain = ctx.createGain();
        this.bgmGain.gain.value = this.muted || !this.bgmEnabled ? 0 : BGM_VOLUME;
        this.bgmGain.connect(this.bgmToneFilter);
        this.bgmToneFilter.connect(ctx.destination);

        // Independent ambient rain master bus
        this.rainGain = ctx.createGain();
        this.rainGain.gain.value = this.muted || !this.rainEnabled ? 0 : RAIN_VOLUME;
        this.rainGain.connect(ctx.destination);

        // Unity room-ambience bus; each scene handles its own crossfade gain.
        this.ambienceGain = ctx.createGain();
        this.ambienceGain.gain.value = this.muted ? 0 : AMBIENCE_BUS_VOLUME;
        this.ambienceGain.connect(ctx.destination);
      } catch {
        return null;
      }
    }

    return this.ctx;
  }

  /**
   * Cached 3.5s seamless pink/brown rain texture buffer with gentle
   * soft windowpane droplet modulations.
   */
  private getRainBuffer(ctx: AudioContext): AudioBuffer {
    if (this.rainBuffer && this.rainBuffer.sampleRate === ctx.sampleRate) {
      return this.rainBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 3.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet pink-noise approximation blended with warm brownian drift
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let brown = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;

      brown = (brown + 0.02 * white) / 1.02;
      const droplet = Math.random() < 0.0007 ? (Math.random() * 2 - 1) * 0.38 : 0;

      // Crossfade loop edges slightly for seamless looping
      const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      let env = 1;
      if (i < fadeSamples) {
        env = i / fadeSamples;
      } else if (i > length - fadeSamples) {
        env = (length - i) / fadeSamples;
      }

      data[i] = Math.max(-1, Math.min(1, (pink * 0.65 + brown * 1.15 + droplet) * (0.85 + 0.15 * env)));
    }

    this.rainBuffer = buffer;
    return buffer;
  }

  /** Ready check for SFX playback */
  private prepareSfx(): { ctx: AudioContext; out: GainNode; now: number } | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return { ctx, out: this.sfxGain, now: ctx.currentTime };
  }

  // ---------------------------------------------------------------------------
  // Ambient Windowpane Rain Layer
  // ---------------------------------------------------------------------------

  private startRainLoop(): void {
    if (!this.isBrowser() || this.muted || !this.rainEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.rainGain) return;
    if (ctx.state !== "running") return;

    if (this.rainStopTimer !== null) {
      window.clearTimeout(this.rainStopTimer);
      this.rainStopTimer = null;
    }

    const now = ctx.currentTime;
    this.rainGain.gain.cancelScheduledValues(now);
    this.rainGain.gain.setTargetAtTime(RAIN_VOLUME, now, 0.25);

    if (this.rainSource) {
      // Already running; fade-in target above is sufficient
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.getRainBuffer(ctx);
    src.loop = true;

    // Warm windowpane rain shaping: remove sub-rumble and harsh upper fizz
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(210, now);
    hp.Q.setValueAtTime(0.6, now);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1650, now);
    lp.Q.setValueAtTime(0.5, now);

    // Subtle slow LFO modulating rain lowpass cutoff like passing gusts
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.14, now);
    lfoGain.gain.setValueAtTime(260, now);
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.rainGain);

    src.start(now);
    lfo.start(now);

    this.rainSource = src;
    this.rainNodes = [src, hp, lp, lfo, lfoGain];
  }

  private stopRainLoop(): void {
    if (!this.isBrowser()) return;

    if (this.rainStopTimer !== null) {
      window.clearTimeout(this.rainStopTimer);
      this.rainStopTimer = null;
    }

    const ctx = this.ctx;
    if (ctx && this.rainGain) {
      const now = ctx.currentTime;
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(0, now, 0.08);
    }

    if (!this.rainSource) return;

    const nodesToClean = this.rainNodes;
    const srcToStop = this.rainSource;
    this.rainSource = null;
    this.rainNodes = [];

    // Let gain fade out cleanly before stopping & disconnecting
    this.rainStopTimer = window.setTimeout(() => {
      this.rainStopTimer = null;
      try {
        srcToStop.stop();
      } catch {
        // Already stopped
      }
      for (const node of nodesToClean) {
        if (node instanceof OscillatorNode) {
          try {
            node.stop();
          } catch {
            // Already stopped
          }
        }
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    }, 320);
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.sfxGain && this.bgmGain && this.rainGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(muted ? 0 : SFX_VOLUME, now, 0.02);
      this.bgmGain.gain.setTargetAtTime(
        muted || !this.bgmEnabled ? 0 : BGM_VOLUME,
        now,
        0.04
      );
      this.rainGain.gain.setTargetAtTime(
        muted || !this.rainEnabled ? 0 : RAIN_VOLUME,
        now,
        0.08
      );
      if (this.ambienceGain) {
        this.ambienceGain.gain.setTargetAtTime(
          muted ? 0 : AMBIENCE_BUS_VOLUME,
          now,
          0.04
        );
      }
    }
    if (muted) {
      this.clearBgmTimer();
      this.stopRainLoop();
      this.stopAmbience();
    } else {
      if (this.bgmWanted && this.bgmEnabled) {
        this.startBgmScheduler();
      }
      if (this.rainEnabled) {
        this.startRainLoop();
      }
      this.ensureAmbiencePlaying();
    }
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(
        this.muted || !enabled ? 0 : BGM_VOLUME,
        now,
        0.05
      );
    }
    if (!enabled) {
      this.clearBgmTimer();
    } else if (this.bgmWanted && !this.muted) {
      this.startBgmScheduler();
    }
  }

  public setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled;
    if (!enabled) {
      this.stopRainLoop();
      return;
    }
    if (this.muted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "running") {
      this.startRainLoop();
    }
  }

  /**
   * Swap the procedural room scene. Identical scene keys are a no-op; real
   * changes crossfade over ~600ms so room hops never click or stack layers.
   */
  public setAmbience(
    roomId: RoomId,
    weather: WeatherKind,
    phase: AmbiencePhase
  ): void {
    const request: AmbienceRequest = { roomId, weather, phase };
    const key = ambienceKey(request);
    this.ambienceRequest = request;

    if (key === this.ambienceKey) {
      // Same scene: only recover it if it was never started (e.g. pre-unlock).
      this.ensureAmbiencePlaying();
      return;
    }

    this.ambienceKey = key;
    if (!this.isBrowser() || this.muted) return;
    this.swapAmbience();
  }

  public setTrack(index: number): void {
    const nextTrack = normalizeTrackIndex(index);
    if (nextTrack === this.currentTrack) return;
    this.currentTrack = nextTrack;
    this.bgmStep = 0;

    // Seamless live switch: align next note slightly ahead of now
    if (this.ctx && this.bgmTimer !== null) {
      this.bgmNextNoteTime = Math.max(this.ctx.currentTime + 0.05, this.bgmNextNoteTime);
    }
  }

  public unlock(): void {
    if (!this.isBrowser()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const onRunning = (): void => {
      if (this.bgmWanted && this.bgmEnabled && !this.muted && this.bgmTimer === null) {
        this.startBgmScheduler();
      }
      if (this.rainEnabled && !this.muted) {
        this.startRainLoop();
      }
      this.ensureAmbiencePlaying();
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(onRunning).catch(() => {});
    } else {
      onRunning();
    }
  }

  // ---------------------------------------------------------------------------
  // Sound Effects (delegated to ./sfx)
  // ---------------------------------------------------------------------------

  /** Tactile indie UI click */
  public click(): void {
    const s = this.prepareSfx();
    if (s) playClick(s.ctx, s.out, s.now);
  }

  /** Soft sneaker / waddle step */
  public step(): void {
    const s = this.prepareSfx();
    if (s) playStep(s.ctx, s.out, s.now);
  }

  /** Footfall colored by the floor the critter is walking on */
  public stepOn(surface: FootstepSurface): void {
    const s = this.prepareSfx();
    if (s) playFootstep(s.ctx, s.out, s.now, surface);
  }

  /** Bright two-tone gold pebble chime */
  public coin(): void {
    const s = this.prepareSfx();
    if (s) playCoin(s.ctx, s.out, s.now);
  }

  /** Happy crunch-crunch-ding */
  public feed(): void {
    const s = this.prepareSfx();
    if (s) playFeed(s.ctx, s.out, s.now);
  }

  /** Warm ascending purr/chirp arpeggio */
  public pet(): void {
    const s = this.prepareSfx();
    if (s) playPet(s.ctx, s.out, s.now);
  }

  /** Snappy bubble pop with pitch variation */
  public pop(): void {
    const s = this.prepareSfx();
    if (s) playPop(s.ctx, s.out, s.now);
  }

  /** Soft snowy / ink-blot splat + thud */
  public splat(): void {
    const s = this.prepareSfx();
    if (s) playSplat(s.ctx, s.out, s.now);
  }

  /** Bright marimba catch ding */
  public catch(): void {
    const s = this.prepareSfx();
    if (s) playCatch(s.ctx, s.out, s.now);
  }

  /** Lo-fi descending muted wah */
  public bad(): void {
    const s = this.prepareSfx();
    if (s) playBad(s.ctx, s.out, s.now);
  }

  /** Stamp Fanfare: Warm indie electric-guitar power-chord arpeggio */
  public stamp(): void {
    const s = this.prepareSfx();
    if (s) playStamp(s.ctx, s.out, s.now);
  }

  /** Whoosh / chime room transition */
  public door(): void {
    const s = this.prepareSfx();
    if (s) playDoor(s.ctx, s.out, s.now);
  }

  /** Soft door/whoosh cue for changing rooms */
  public roomTransition(): void {
    const s = this.prepareSfx();
    if (s) playRoomTransition(s.ctx, s.out, s.now);
  }

  /** Cute sparkling chirp */
  public emote(): void {
    const s = this.prepareSfx();
    if (s) playEmote(s.ctx, s.out, s.now);
  }

  /** Polaroid camera shutter click + mechanical film-ejection whirr */
  public shutter(): void {
    const s = this.prepareSfx();
    if (s) playShutter(s.ctx, s.out, s.now);
  }

  /** Karplus-Strong electric guitar riff preview (0: Grunge, 1: Indie Strum, 2: Post-Punk Chorus) */
  public guitarRiff(variant: 0 | 1 | 2 = 0): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const out = this.sfxGain;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (!this.muted) {
            playGuitarRiff(ctx, out, variant);
          }
        })
        .catch(() => {});
      return;
    }

    playGuitarRiff(ctx, out, variant);
  }

  // ---------------------------------------------------------------------------
  // Room Ambience (delegated to ./ambience)
  // ---------------------------------------------------------------------------

  /** Start the current scene if one is wanted, audible and not already live. */
  private ensureAmbiencePlaying(fadeSeconds = AMBIENCE_FADE_SECONDS): void {
    if (!this.isBrowser() || this.muted) return;
    if (!this.ambienceRequest || this.ambienceScene) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGain) return;

    if (ctx.state !== "running") {
      // Rebuild once the gesture-driven resume lands; guard against pile-up.
      if (!this.ambienceResumePending) {
        this.ambienceResumePending = true;
        void ctx
          .resume()
          .then(() => {
            this.ambienceResumePending = false;
            if (ctx.state === "running") this.ensureAmbiencePlaying(fadeSeconds);
          })
          .catch(() => {
            this.ambienceResumePending = false;
          });
      }
      return;
    }

    const scene = createAmbience(ctx, this.ambienceGain, this.ambienceRequest);
    this.fadeScene(scene, 1, fadeSeconds);
    this.ambienceScene = scene;
  }

  /** Crossfade to a freshly built scene for the current request. */
  private swapAmbience(): void {
    if (!this.isBrowser() || this.muted || !this.ambienceRequest) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGain) return;

    if (ctx.state !== "running") {
      // Silent context: drop the stale graph and rebuild on resume instead of
      // stacking a scene that would start at the wrong moment.
      this.stopAmbience();
      this.ensureAmbiencePlaying();
      return;
    }

    const previous = this.ambienceScene;
    const scene = createAmbience(ctx, this.ambienceGain, this.ambienceRequest);
    this.fadeScene(scene, 1, AMBIENCE_FADE_SECONDS);
    this.ambienceScene = scene;

    if (previous) this.retireScene(previous);
  }

  /** Fade out a replaced scene, then tear it down once it is inaudible. */
  private retireScene(scene: AmbienceScene): void {
    this.fadeScene(scene, 0, AMBIENCE_FADE_SECONDS);

    if (!this.isBrowser()) {
      scene.destroy();
      return;
    }

    const id = window.setTimeout(() => {
      this.retiringScenes.delete(id);
      scene.destroy();
    }, AMBIENCE_FADE_SECONDS * 1000 + 120);
    this.retiringScenes.set(id, scene);
  }

  /** Ramp a scene's own 0..1 handle; 0.0001 avoids clicks at the floor. */
  private fadeScene(scene: AmbienceScene, target: number, fadeSeconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const param = scene.gain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    param.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeSeconds);
  }

  /** Tear down live and retiring scenes; keeps the request for later restore. */
  private stopAmbience(): void {
    if (this.isBrowser()) {
      for (const [id, scene] of this.retiringScenes) {
        window.clearTimeout(id);
        scene.destroy();
      }
      this.retiringScenes.clear();
    }

    const scene = this.ambienceScene;
    this.ambienceScene = null;
    scene?.destroy();
    this.ambienceResumePending = false;
  }

  // ---------------------------------------------------------------------------
  // 3-Track Indie Mixtape BGM Scheduler (delegated to ./tracks)
  // ---------------------------------------------------------------------------

  public startBgm(): void {
    this.bgmWanted = true;
    if (!this.isBrowser() || this.muted || !this.bgmEnabled) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      // Will auto-start once unlock() resumes the context
      return;
    }

    this.startBgmScheduler();
  }

  public stopBgm(): void {
    this.bgmWanted = false;
    this.clearBgmTimer();
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null && this.isBrowser()) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmScheduler(): void {
    if (!this.isBrowser() || this.bgmTimer !== null) return;
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;

    const now = ctx.currentTime;
    this.bgmGain.gain.setTargetAtTime(
      this.muted || !this.bgmEnabled ? 0 : BGM_VOLUME,
      now,
      0.06
    );
    this.bgmNextNoteTime = now + 0.06;

    const lookaheadSec = 0.22;

    const schedule = (): void => {
      if (!this.ctx || !this.bgmGain || this.muted || !this.bgmEnabled || !this.bgmWanted) {
        this.clearBgmTimer();
        return;
      }
      if (this.ctx.state !== "running") return;

      // Catch up cleanly if tab was backgrounded
      if (this.bgmNextNoteTime < this.ctx.currentTime - 0.5) {
        this.bgmNextNoteTime = this.ctx.currentTime + 0.05;
      }

      while (this.bgmNextNoteTime < this.ctx.currentTime + lookaheadSec) {
        const bpm = TRACK_BPMS[this.currentTrack];
        const stepDuration = 60 / bpm / 2; // 8th-note grid

        scheduleTrackStep(
          this.currentTrack,
          this.ctx,
          this.bgmGain,
          this.bgmStep,
          this.bgmNextNoteTime,
          stepDuration
        );
        this.bgmNextNoteTime += stepDuration;
        this.bgmStep = (this.bgmStep + 1) % 64;
      }
    };

    schedule();
    this.bgmTimer = window.setInterval(schedule, 75);
  }
}

export const sfx = new SoundEngine();

// Ambient/footstep vocabulary lives in ./ambience; re-export for callers that
// only ever touch the engine singleton.
export type {
  AmbiencePhase,
  AmbienceRequest,
  FootstepSurface,
} from "./ambience";
