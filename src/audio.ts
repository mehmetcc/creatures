/**
 * Early-2000s Flash game & chiptune Web Audio API synthesizer.
 * Zero-dependency, SSR-safe, self-cleaning node lifecycle.
 */

type AudioContextCtor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  AudioContext?: AudioContextCtor;
  webkitAudioContext?: AudioContextCtor;
}

const BGM_VOLUME = 0.07;
const SFX_VOLUME = 0.35;

/** MIDI note number to frequency in Hz */
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 32-step (2-bar x 2 phrases = 4 bars in 8th notes) cozy Town Square / Pizza Parlor melody.
 * Progression: Cmaj7 -> Am7 -> Fmaj7 -> G6 (warm, bouncy, never harsh).
 * null = rest.
 */
const BGM_MELODY: ReadonlyArray<number | null> = [
  // Bar 1 (C)
  72, null, 76, 79, 84, null, 79, 76,
  // Bar 2 (Am)
  76, null, 72, 76, 79, null, 76, null,
  // Bar 3 (F)
  77, null, 81, 84, 81, null, 77, 76,
  // Bar 4 (G7 -> resolve)
  74, null, 79, 76, 74, null, 71, null,
  // Bar 5 (C)
  72, 76, 79, null, 84, null, 83, 79,
  // Bar 6 (Am)
  81, null, 79, 76, 72, null, 76, null,
  // Bar 7 (F -> Dm7)
  77, null, 76, 74, 72, null, 74, 77,
  // Bar 8 (G -> C turnaround)
  79, null, 74, 71, 72, null, null, null,
];

const BGM_BASS: ReadonlyArray<number | null> = [
  // Bar 1 (C)
  48, null, null, 55, 48, null, 55, null,
  // Bar 2 (Am)
  45, null, null, 52, 45, null, 52, null,
  // Bar 3 (F)
  41, null, null, 48, 41, null, 48, null,
  // Bar 4 (G)
  43, null, null, 50, 43, null, 47, null,
  // Bar 5 (C)
  48, null, null, 55, 48, null, 55, null,
  // Bar 6 (Am)
  45, null, null, 52, 45, null, 52, null,
  // Bar 7 (F -> Dm)
  41, null, null, 48, 50, null, 45, null,
  // Bar 8 (G -> C)
  43, null, null, 47, 48, null, 55, null,
];

const BGM_CHORDS: ReadonlyArray<ReadonlyArray<number> | null> = [
  // Subtle off-beat cozy ukulele/marimba comping
  null, null, [64, 67], null, null, null, [64, 67], null,
  null, null, [60, 64], null, null, null, [60, 64], null,
  null, null, [60, 65], null, null, null, [60, 65], null,
  null, null, [62, 67], null, null, null, [59, 65], null,
  null, null, [64, 67], null, null, null, [64, 67], null,
  null, null, [60, 64], null, null, null, [60, 64], null,
  null, null, [60, 65], null, null, null, [62, 65], null,
  null, null, [62, 67], null, null, null, [60, 64], null,
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmEnabled = true;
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
        this.sfxGain = ctx.createGain();
        this.sfxGain.gain.value = this.muted ? 0 : SFX_VOLUME;
        this.sfxGain.connect(ctx.destination);

        this.bgmGain = ctx.createGain();
        this.bgmGain.gain.value = this.muted || !this.bgmEnabled ? 0 : BGM_VOLUME;
        this.bgmGain.connect(ctx.destination);
      } catch {
        return null;
      }
    }

    return this.ctx;
  }

  /** Cached 0.5s white noise buffer for crunches, snow splats, and whooshes */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /** Disconnect a list of AudioNodes cleanly once playback finishes */
  private cleanupNodes(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    source.onended = () => {
      source.onended = null;
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    };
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

  /** Play a single tone with smooth envelope and automatic cleanup */
  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      type: OscillatorType;
      freq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      attack?: number;
      volume?: number;
      exponentialPitch?: boolean;
    }
  ): void {
    const {
      type,
      freq,
      endFreq,
      startTime,
      duration,
      attack = 0.006,
      volume = 0.35,
      exponentialPitch = true,
    } = opts;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), startTime);
    if (endFreq !== undefined) {
      const safeEnd = Math.max(20, endFreq);
      if (exponentialPitch) {
        osc.frequency.exponentialRampToValueAtTime(safeEnd, startTime + duration);
      } else {
        osc.frequency.linearRampToValueAtTime(safeEnd, startTime + duration);
      }
    }

    const peakTime = startTime + Math.min(attack, duration * 0.4);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    gain.gain.setValueAtTime(0, startTime + duration + 0.004);

    osc.connect(gain);
    gain.connect(dest);

    this.cleanupNodes(osc, [osc, gain]);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  /** Play a filtered noise burst with automatic cleanup */
  private playNoise(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      startTime: number;
      duration: number;
      filterType: BiquadFilterType;
      freq: number;
      endFreq?: number;
      q?: number;
      volume?: number;
      attack?: number;
    }
  ): void {
    const {
      startTime,
      duration,
      filterType,
      freq,
      endFreq,
      q = 1.0,
      volume = 0.3,
      attack = 0.008,
    } = opts;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freq), startTime);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }

    const gain = ctx.createGain();
    const peakTime = startTime + Math.min(attack, duration * 0.4);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    gain.gain.setValueAtTime(0, startTime + duration + 0.004);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this.cleanupNodes(src, [src, filter, gain]);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  /** Cozy woody marimba voice used by BGM & catch SFX */
  private playMarimba(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    // Warm fundamental
    this.playTone(ctx, dest, {
      type: "sine",
      freq,
      startTime,
      duration,
      attack: 0.005,
      volume,
    });
    // Soft woody overtone (4th harmonic, fast decay)
    this.playTone(ctx, dest, {
      type: "triangle",
      freq: freq * 4,
      startTime,
      duration: Math.min(0.045, duration * 0.35),
      attack: 0.002,
      volume: volume * 0.22,
    });
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.sfxGain && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(muted ? 0 : SFX_VOLUME, now, 0.02);
      this.bgmGain.gain.setTargetAtTime(
        muted || !this.bgmEnabled ? 0 : BGM_VOLUME,
        now,
        0.04
      );
    }
    if (muted) {
      this.clearBgmTimer();
    } else if (this.bgmWanted && this.bgmEnabled) {
      this.startBgmScheduler();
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

  public unlock(): void {
    if (!this.isBrowser()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      void ctx.resume().then(() => {
        if (this.bgmWanted && this.bgmEnabled && !this.muted) {
          this.startBgmScheduler();
        }
      }).catch(() => {});
    } else if (this.bgmWanted && this.bgmEnabled && !this.muted && this.bgmTimer === null) {
      this.startBgmScheduler();
    }
  }

  // ---------------------------------------------------------------------------
  // Sound Effects
  // ---------------------------------------------------------------------------

  /** Bouncy Y2K UI pop */
  public click(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playTone(ctx, out, {
      type: "sine",
      freq: 440,
      endFreq: 860,
      startTime: now,
      duration: 0.055,
      attack: 0.004,
      volume: 0.34,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 1180,
      endFreq: 960,
      startTime: now + 0.012,
      duration: 0.032,
      attack: 0.002,
      volume: 0.14,
    });
  }

  /** Soft cute waddle thump */
  public step(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone(ctx, out, {
      type: "sine",
      freq: 165 * jitter,
      endFreq: 72 * jitter,
      startTime: now,
      duration: 0.068,
      attack: 0.005,
      volume: 0.26,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 260 * jitter,
      endFreq: 110 * jitter,
      startTime: now,
      duration: 0.035,
      attack: 0.003,
      volume: 0.09,
    });
  }

  /** Bright two-tone gold pebble chime */
  public coin(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    // B5 -> E6 classic sparkly coin chime
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 987.77,
      startTime: now,
      duration: 0.09,
      attack: 0.003,
      volume: 0.32,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1318.51,
      startTime: now + 0.075,
      duration: 0.28,
      attack: 0.004,
      volume: 0.36,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 2637.02,
      startTime: now + 0.075,
      duration: 0.16,
      attack: 0.003,
      volume: 0.14,
    });
  }

  /** Happy crunch-crunch-ding */
  public feed(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    // Crunch 1
    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.075,
      filterType: "bandpass",
      freq: 1450,
      endFreq: 900,
      q: 2.2,
      volume: 0.34,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 320,
      endFreq: 180,
      startTime: now,
      duration: 0.06,
      volume: 0.22,
    });

    // Crunch 2
    this.playNoise(ctx, out, {
      startTime: now + 0.11,
      duration: 0.075,
      filterType: "bandpass",
      freq: 1650,
      endFreq: 1050,
      q: 2.2,
      volume: 0.34,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 380,
      endFreq: 210,
      startTime: now + 0.11,
      duration: 0.06,
      volume: 0.22,
    });

    // Happy ding!
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1046.5, // C6
      startTime: now + 0.23,
      duration: 0.11,
      volume: 0.28,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1567.98, // G6
      startTime: now + 0.31,
      duration: 0.24,
      volume: 0.32,
    });
  }

  /** Warm ascending purr/chirp arpeggio */
  public pet(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      this.playTone(ctx, out, {
        type: "sine",
        freq: freq * 0.96,
        endFreq: freq,
        startTime: t,
        duration: 0.16,
        attack: 0.012,
        volume: 0.24,
      });
      this.playTone(ctx, out, {
        type: "triangle",
        freq: freq * 0.5,
        startTime: t,
        duration: 0.12,
        attack: 0.01,
        volume: 0.1,
      });
    });
  }

  /** Snappy bubble pop with pitch variation */
  public pop(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const base = 270 + Math.random() * 190;
    this.playTone(ctx, out, {
      type: "sine",
      freq: base,
      endFreq: base * 2.55,
      startTime: now,
      duration: 0.062,
      attack: 0.003,
      volume: 0.38,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: base * 1.5,
      endFreq: base * 3.1,
      startTime: now + 0.01,
      duration: 0.036,
      attack: 0.002,
      volume: 0.15,
    });
  }

  /** Soft snowy noise burst + thud */
  public splat(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    // Fluffy snow puff
    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.16,
      filterType: "lowpass",
      freq: 1350,
      endFreq: 260,
      q: 0.9,
      volume: 0.42,
      attack: 0.005,
    });
    // Soft squishy thud
    this.playTone(ctx, out, {
      type: "sine",
      freq: 195,
      endFreq: 58,
      startTime: now,
      duration: 0.12,
      attack: 0.004,
      volume: 0.36,
    });
  }

  /** Bright marimba catch ding */
  public catch(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playMarimba(ctx, out, 783.99, now, 0.14, 0.34); // G5
    this.playMarimba(ctx, out, 1046.5, now + 0.06, 0.22, 0.38); // C6
  }

  /** Cartoon descending wah-wah boing */
  public bad(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const wah = (start: number, f1: number, f2: number, dur: number) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f1, start);
      osc.frequency.exponentialRampToValueAtTime(f2, start + dur);

      filter.type = "lowpass";
      filter.Q.setValueAtTime(4.5, start);
      filter.frequency.setValueAtTime(1100, start);
      filter.frequency.exponentialRampToValueAtTime(320, start + dur);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      gain.gain.setValueAtTime(0, start + dur + 0.004);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      this.cleanupNodes(osc, [osc, filter, gain]);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    };

    wah(now, 349.23, 311.13, 0.16); // F4 -> Eb4
    wah(now + 0.17, 293.66, 207.65, 0.28); // D4 -> Ab3
  }

  /** Celebratory 4-note major fanfare! */
  public stamp(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const melody = [
      { freq: 523.25, time: 0.0, dur: 0.12 },   // C5
      { freq: 659.25, time: 0.11, dur: 0.12 },  // E5
      { freq: 783.99, time: 0.22, dur: 0.12 },  // G5
      { freq: 1046.5, time: 0.34, dur: 0.48 },  // C6!
    ];

    for (const note of melody) {
      this.playTone(ctx, out, {
        type: "triangle",
        freq: note.freq,
        startTime: now + note.time,
        duration: note.dur,
        attack: 0.006,
        volume: 0.34,
      });
      this.playTone(ctx, out, {
        type: "square",
        freq: note.freq,
        startTime: now + note.time,
        duration: note.dur * 0.85,
        attack: 0.008,
        volume: 0.1,
      });
    }

    // Sparkle harmony chord on the final held C6
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1318.51, // E6
      startTime: now + 0.36,
      duration: 0.42,
      attack: 0.01,
      volume: 0.2,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1567.98, // G6
      startTime: now + 0.41,
      duration: 0.38,
      attack: 0.01,
      volume: 0.18,
    });
  }

  /** Whoosh / chime room transition */
  public door(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    // Gentle breezy whoosh
    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.22,
      filterType: "bandpass",
      freq: 380,
      endFreq: 1400,
      q: 1.4,
      volume: 0.24,
      attack: 0.04,
    });
    // Welcoming shop/room chime
    this.playTone(ctx, out, {
      type: "sine",
      freq: 880, // A5
      startTime: now + 0.07,
      duration: 0.16,
      attack: 0.008,
      volume: 0.24,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1318.51, // E6
      startTime: now + 0.15,
      duration: 0.26,
      attack: 0.008,
      volume: 0.26,
    });
  }

  /** Cute sparkling chirp */
  public emote(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const chirpNotes = [783.99, 987.77, 1318.51]; // G5 -> B5 -> E6
    chirpNotes.forEach((freq, i) => {
      const t = now + i * 0.048;
      this.playTone(ctx, out, {
        type: "sine",
        freq: freq * 0.92,
        endFreq: freq * 1.04,
        startTime: t,
        duration: 0.095,
        attack: 0.004,
        volume: 0.26,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Cozy Looping BGM Scheduler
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

    // 112 BPM -> 8th note = 60 / 112 / 2 ≈ 0.2678s
    const stepDuration = 60 / 112 / 2;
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
        this.scheduleBgmStep(this.ctx, this.bgmGain, this.bgmStep, this.bgmNextNoteTime, stepDuration);
        this.bgmNextNoteTime += stepDuration;
        this.bgmStep = (this.bgmStep + 1) % BGM_MELODY.length;
      }
    };

    schedule();
    this.bgmTimer = window.setInterval(schedule, 80);
  }

  private scheduleBgmStep(
    ctx: AudioContext,
    dest: GainNode,
    step: number,
    time: number,
    stepDuration: number
  ): void {
    const mel = BGM_MELODY[step];
    if (mel !== null && mel !== undefined) {
      this.playMarimba(ctx, dest, midiToFreq(mel), time, stepDuration * 1.35, 0.52);
    }

    const bass = BGM_BASS[step];
    if (bass !== null && bass !== undefined) {
      this.playTone(ctx, dest, {
        type: "triangle",
        freq: midiToFreq(bass),
        startTime: time,
        duration: stepDuration * 1.4,
        attack: 0.01,
        volume: 0.42,
      });
    }

    const chord = BGM_CHORDS[step];
    if (chord) {
      for (const midi of chord) {
        this.playTone(ctx, dest, {
          type: "sine",
          freq: midiToFreq(midi),
          startTime: time,
          duration: stepDuration * 0.9,
          attack: 0.008,
          volume: 0.16,
        });
      }
    }
  }
}

export const sfx = new SoundEngine();
