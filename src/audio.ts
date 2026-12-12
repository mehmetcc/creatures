/**
 * 2003 Indie-Punk / Midwest-Emo / Lo-Fi Web Audio Mixtape Synthesizer
 * + Ambient Windowpane Rain Engine + Tactile SFX.
 *
 * Zero-dependency, SSR-safe, self-cleaning Web Audio node lifecycle.
 */

type AudioContextCtor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  AudioContext?: AudioContextCtor;
  webkitAudioContext?: AudioContextCtor;
}

const BGM_VOLUME = 0.08;
const RAIN_VOLUME = 0.035;
const SFX_VOLUME = 0.35;

/** MIDI note number to frequency in Hz */
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Normalize track index cleanly into 0 | 1 | 2 */
function normalizeTrackIndex(index: number): 0 | 1 | 2 {
  const n = ((Math.floor(index) % 3) + 3) % 3;
  return n as 0 | 1 | 2;
}

// ---------------------------------------------------------------------------
// Mixtape Track Sequences (64 steps = 8 bars in 8th notes)
// ---------------------------------------------------------------------------

/**
 * Track 0: "01. Rain on the Windshield" (~96 BPM)
 * Midwest Emo clean chorus guitar arpeggio: Em9 -> Cmaj7 -> Gmaj7 -> D6
 */
const TRACK0_ARP: ReadonlyArray<number | null> = [
  // Bar 1: Em9
  52, 59, 66, 67, 62, 59, 66, 64,
  // Bar 2: Cmaj7
  48, 55, 59, 64, 62, 59, 55, 59,
  // Bar 3: Gmaj7
  55, 62, 66, 71, 69, 66, 62, 59,
  // Bar 4: D6
  50, 57, 59, 66, 64, 62, 59, 57,
  // Bar 5: Em9 (twinkle upper variation)
  52, 59, 66, 71, 67, 66, 64, 62,
  // Bar 6: Cmaj7
  48, 55, 64, 67, 66, 64, 59, 55,
  // Bar 7: Gmaj7
  55, 62, 66, 74, 71, 69, 66, 62,
  // Bar 8: D6 -> gentle turnaround
  50, 57, 66, 64, 62, 59, 57, null,
];

const TRACK0_BASS: ReadonlyArray<number | null> = [
  // Em9
  40, null, null, null, 40, null, 47, null,
  // Cmaj7
  36, null, null, null, 36, null, 43, null,
  // Gmaj7
  43, null, null, null, 43, null, 50, null,
  // D6
  38, null, null, null, 38, null, 45, null,
  // Em9
  40, null, null, 47, 40, null, 43, null,
  // Cmaj7
  36, null, null, 43, 36, null, 40, null,
  // Gmaj7
  43, null, null, 50, 43, null, 47, null,
  // D6
  38, null, null, 45, 38, null, null, null,
];

const TRACK0_PAD: ReadonlyArray<ReadonlyArray<number> | null> = [
  [59, 64, 66], null, null, null, null, null, null, null,
  [55, 59, 64], null, null, null, null, null, null, null,
  [59, 62, 66], null, null, null, null, null, null, null,
  [57, 59, 66], null, null, null, null, null, null, null,
  [59, 66, 67], null, null, null, null, null, null, null,
  [55, 59, 64], null, null, null, null, null, null, null,
  [59, 66, 71], null, null, null, null, null, null, null,
  [57, 62, 66], null, null, null, null, null, null, null,
];

/**
 * Track 1: "02. Basement Show '03" (~122 BPM)
 * Post-Punk / Indie Rock driving bassline: Am -> F -> C -> G
 */
const TRACK1_BASS: ReadonlyArray<number | null> = [
  // Bar 1: Am
  45, 45, 52, 45, 43, 45, 48, 47,
  // Bar 2: F
  41, 41, 48, 41, 43, 45, 43, 41,
  // Bar 3: C
  48, 48, 43, 48, 50, 52, 50, 48,
  // Bar 4: G
  43, 43, 50, 43, 47, 50, 47, 45,
  // Bar 5: Am (octave push)
  45, 57, 52, 45, 48, 52, 55, 52,
  // Bar 6: F
  41, 53, 48, 41, 45, 48, 52, 48,
  // Bar 7: C
  48, 60, 55, 48, 50, 52, 55, 52,
  // Bar 8: G -> turnaround
  43, 55, 50, 47, 45, 43, 47, 50,
];

const TRACK1_LEAD: ReadonlyArray<number | null> = [
  // Shimmering chorus post-punk lead notes
  76, null, null, 72, null, 71, 69, null,
  72, null, null, 69, null, 67, 64, null,
  76, null, 79, null, 76, null, 72, null,
  74, null, null, 71, null, 67, null, null,
  76, null, 81, null, 79, null, 76, 74,
  72, null, 76, null, 72, null, 69, null,
  79, null, 76, 74, 72, null, 74, 76,
  74, null, 71, null, 69, null, null, null,
];

/**
 * Track 2: "03. 2AM Sketchbook" (~76 BPM)
 * Lo-Fi Attic Electric Piano & Tape Warmth: Dm9 -> Bbmaj7 -> Gm7 -> A7
 */
const TRACK2_CHORDS: ReadonlyArray<ReadonlyArray<number> | null> = [
  // Bar 1: Dm9
  [50, 57, 60, 64, 65], null, null, null, null, [57, 60, 64], null, null,
  // Bar 2: Bbmaj7
  [46, 53, 57, 60, 62], null, null, null, null, [53, 57, 62], null, null,
  // Bar 3: Gm7
  [43, 50, 53, 58, 62], null, null, null, null, [50, 53, 58], null, null,
  // Bar 4: A7
  [45, 52, 55, 61, 64], null, null, null, null, [52, 55, 61], null, null,
  // Bar 5: Dm9
  [50, 57, 60, 64, 69], null, null, null, null, [57, 60, 64], null, null,
  // Bar 6: Bbmaj7
  [46, 53, 57, 62, 65], null, null, null, null, [53, 57, 60], null, null,
  // Bar 7: Gm7
  [43, 50, 53, 58, 65], null, null, null, null, [50, 53, 58], null, null,
  // Bar 8: A7 -> gentle resolve
  [45, 52, 55, 61, 64], null, null, null, [45, 52, 58, 61], null, null, null,
];

const TRACK2_TOP: ReadonlyArray<number | null> = [
  null, null, 76, null, null, null, 74, 72,
  null, null, 69, null, null, null, 72, null,
  null, null, 70, null, 69, null, 67, null,
  null, null, 69, null, null, null, 64, null,
  null, null, 77, null, 76, null, 74, null,
  null, null, 72, null, null, null, 69, 70,
  null, null, 74, null, 72, null, 70, 69,
  null, null, 67, null, 64, null, null, null,
];

const TRACK2_BASS: ReadonlyArray<number | null> = [
  38, null, null, null, null, null, 45, null,
  34, null, null, null, null, null, 41, null,
  43, null, null, null, null, null, 38, null,
  45, null, null, null, null, null, 40, null,
  38, null, null, null, null, null, 45, null,
  34, null, null, null, null, null, 41, null,
  43, null, null, null, null, null, 38, null,
  45, null, null, null, 33, null, null, null,
];

const TRACK_BPMS: readonly [number, number, number] = [96, 122, 76];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmToneFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private rainBuffer: AudioBuffer | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainNodes: AudioNode[] = [];
  private rainStopTimer: number | null = null;

  private muted = false;
  private bgmEnabled = true;
  private rainEnabled = false;
  private currentTrack: 0 | 1 | 2 = 0;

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
      } catch {
        return null;
      }
    }

    return this.ctx;
  }

  /** Cached 0.5s white noise buffer for percussion & SFX */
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
      detune?: number;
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
      detune = 0,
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
    if (detune !== 0) {
      osc.detune.setValueAtTime(detune, startTime);
    }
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

  // ---------------------------------------------------------------------------
  // Musical Synth Voices (Midwest Emo / Post-Punk / Lo-Fi)
  // ---------------------------------------------------------------------------

  /** Clean chorus guitar voice: detuned triangle + sine pair through warm lowpass */
  private playChorusGuitar(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    bright = false
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = "triangle";
    oscA.frequency.setValueAtTime(freq, startTime);
    oscA.detune.setValueAtTime(-7, startTime);

    oscB.type = bright ? "triangle" : "sine";
    oscB.frequency.setValueAtTime(freq, startTime);
    oscB.detune.setValueAtTime(8, startTime);

    filter.type = "lowpass";
    filter.Q.setValueAtTime(1.1, startTime);
    filter.frequency.setValueAtTime(bright ? 3400 : 2400, startTime);
    filter.frequency.exponentialRampToValueAtTime(bright ? 1200 : 760, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    gain.gain.setValueAtTime(0, startTime + duration + 0.005);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    // Cleanup triggered by oscA (same stop time as oscB)
    this.cleanupNodes(oscA, [oscA, oscB, filter, gain]);
    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + duration + 0.012);
    oscB.stop(startTime + duration + 0.012);
  }

  /** Driving post-punk filtered sawtooth bassline voice */
  private playPostPunkBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, startTime);

    sub.type = "triangle";
    sub.frequency.setValueAtTime(freq, startTime);

    filter.type = "lowpass";
    filter.Q.setValueAtTime(3.0, startTime);
    filter.frequency.setValueAtTime(820, startTime);
    filter.frequency.exponentialRampToValueAtTime(240, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    gain.gain.setValueAtTime(0, startTime + duration + 0.005);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this.cleanupNodes(osc, [osc, sub, filter, gain]);
    osc.start(startTime);
    sub.start(startTime);
    osc.stop(startTime + duration + 0.012);
    sub.stop(startTime + duration + 0.012);
  }

  /** Dusty lo-fi Rhodes / electric piano chord voice with tape warmth */
  private playLoFiElectricPiano(
    ctx: AudioContext,
    dest: AudioNode,
    midiNotes: ReadonlyArray<number>,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const filter = ctx.createBiquadFilter();
    const bus = ctx.createGain();

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1450, startTime);
    filter.frequency.exponentialRampToValueAtTime(680, startTime + duration);
    filter.Q.setValueAtTime(0.7, startTime);

    bus.gain.setValueAtTime(0.0001, startTime);
    bus.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    bus.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    bus.gain.setValueAtTime(0, startTime + duration + 0.01);

    filter.connect(bus);
    bus.connect(dest);

    const perNoteGain = 1 / Math.max(1, midiNotes.length);
    const createdNodes: AudioNode[] = [filter, bus];
    let lastOsc: OscillatorNode | null = null;

    midiNotes.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const stagger = idx * 0.012; // subtle human roll
      const t = startTime + stagger;
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();

      // Gentle tape pitch drift per voice
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.setValueAtTime((idx % 2 === 0 ? -4 : 5), t);
      noteGain.gain.setValueAtTime(perNoteGain, t);

      osc.connect(noteGain);
      noteGain.connect(filter);

      createdNodes.push(osc, noteGain);
      osc.start(t);
      osc.stop(startTime + duration + 0.02);
      lastOsc = osc;

      // Soft Rhodes tine overtone on upper notes
      if (idx >= midiNotes.length - 2) {
        const tine = ctx.createOscillator();
        const tineGain = ctx.createGain();
        tine.type = "triangle";
        tine.frequency.setValueAtTime(freq * 2, t);
        tineGain.gain.setValueAtTime(perNoteGain * 0.25, t);
        tineGain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.22, duration * 0.4));
        tine.connect(tineGain);
        tineGain.connect(filter);
        createdNodes.push(tine, tineGain);
        tine.start(t);
        tine.stop(startTime + duration + 0.02);
      }
    });

    if (lastOsc) {
      this.cleanupNodes(lastOsc, createdNodes);
    }
  }

  /** Warm indie electric-guitar power-chord voice (used for stamp fanfare) */
  private playIndieGuitarChord(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(freq, startTime);
    osc1.detune.setValueAtTime(-6, startTime);

    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 1.002, startTime);
    osc2.detune.setValueAtTime(7, startTime);

    filter.type = "lowpass";
    filter.Q.setValueAtTime(1.4, startTime);
    filter.frequency.setValueAtTime(2800, startTime);
    filter.frequency.exponentialRampToValueAtTime(1050, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    gain.gain.setValueAtTime(0, startTime + duration + 0.008);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this.cleanupNodes(osc1, [osc1, osc2, filter, gain]);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.015);
    osc2.stop(startTime + duration + 0.015);
  }

  /** Cozy woody marimba voice used by catch SFX */
  private playMarimba(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    this.playTone(ctx, dest, {
      type: "sine",
      freq,
      startTime,
      duration,
      attack: 0.005,
      volume,
    });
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
    }
    if (muted) {
      this.clearBgmTimer();
      this.stopRainLoop();
    } else {
      if (this.bgmWanted && this.bgmEnabled) {
        this.startBgmScheduler();
      }
      if (this.rainEnabled) {
        this.startRainLoop();
      }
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
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(onRunning).catch(() => {});
    } else {
      onRunning();
    }
  }

  // ---------------------------------------------------------------------------
  // Sound Effects
  // ---------------------------------------------------------------------------

  /** Tactile indie UI click */
  public click(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playTone(ctx, out, {
      type: "sine",
      freq: 460,
      endFreq: 840,
      startTime: now,
      duration: 0.05,
      attack: 0.003,
      volume: 0.3,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 1120,
      endFreq: 900,
      startTime: now + 0.01,
      duration: 0.028,
      attack: 0.002,
      volume: 0.13,
    });
  }

  /** Soft sneaker / waddle step */
  public step(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone(ctx, out, {
      type: "sine",
      freq: 160 * jitter,
      endFreq: 68 * jitter,
      startTime: now,
      duration: 0.064,
      attack: 0.005,
      volume: 0.24,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 250 * jitter,
      endFreq: 105 * jitter,
      startTime: now,
      duration: 0.032,
      attack: 0.003,
      volume: 0.08,
    });
  }

  /** Bright two-tone gold pebble chime */
  public coin(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playTone(ctx, out, {
      type: "triangle",
      freq: 987.77, // B5
      startTime: now,
      duration: 0.085,
      attack: 0.003,
      volume: 0.3,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1318.51, // E6
      startTime: now + 0.07,
      duration: 0.26,
      attack: 0.004,
      volume: 0.34,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 2637.02, // E7 sparkle
      startTime: now + 0.07,
      duration: 0.15,
      attack: 0.003,
      volume: 0.12,
    });
  }

  /** Happy crunch-crunch-ding */
  public feed(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.075,
      filterType: "bandpass",
      freq: 1450,
      endFreq: 900,
      q: 2.2,
      volume: 0.32,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 320,
      endFreq: 180,
      startTime: now,
      duration: 0.06,
      volume: 0.2,
    });

    this.playNoise(ctx, out, {
      startTime: now + 0.11,
      duration: 0.075,
      filterType: "bandpass",
      freq: 1650,
      endFreq: 1050,
      q: 2.2,
      volume: 0.32,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 380,
      endFreq: 210,
      startTime: now + 0.11,
      duration: 0.06,
      volume: 0.2,
    });

    this.playTone(ctx, out, {
      type: "sine",
      freq: 1046.5, // C6
      startTime: now + 0.23,
      duration: 0.11,
      volume: 0.26,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1567.98, // G6
      startTime: now + 0.31,
      duration: 0.24,
      volume: 0.3,
    });
  }

  /** Warm ascending purr/chirp arpeggio */
  public pet(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const notes = [523.25, 659.25, 783.99, 1046.5];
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
      volume: 0.36,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: base * 1.5,
      endFreq: base * 3.1,
      startTime: now + 0.01,
      duration: 0.036,
      attack: 0.002,
      volume: 0.14,
    });
  }

  /** Soft snowy / ink-blot splat + thud */
  public splat(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.16,
      filterType: "lowpass",
      freq: 1350,
      endFreq: 260,
      q: 0.9,
      volume: 0.4,
      attack: 0.005,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 195,
      endFreq: 58,
      startTime: now,
      duration: 0.12,
      attack: 0.004,
      volume: 0.34,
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

  /** Lo-fi descending muted wah */
  public bad(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const wah = (start: number, f1: number, f2: number, dur: number): void => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f1, start);
      osc.frequency.exponentialRampToValueAtTime(f2, start + dur);

      filter.type = "lowpass";
      filter.Q.setValueAtTime(4.0, start);
      filter.frequency.setValueAtTime(1050, start);
      filter.frequency.exponentialRampToValueAtTime(300, start + dur);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.015);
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

  /**
   * Stamp Fanfare: Warm indie electric-guitar power-chord arpeggio!
   * (E4 -> B4 -> E5 -> G#5/B5 ringing indie rock chord)
   */
  public stamp(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    const arp = [
      { freq: 329.63, time: 0.0, dur: 0.55, vol: 0.24 },  // E4
      { freq: 493.88, time: 0.08, dur: 0.52, vol: 0.24 }, // B4
      { freq: 659.25, time: 0.16, dur: 0.55, vol: 0.26 }, // E5
      { freq: 830.61, time: 0.24, dur: 0.62, vol: 0.26 }, // G#5
      { freq: 987.77, time: 0.31, dur: 0.68, vol: 0.24 }, // B5
    ];

    for (const n of arp) {
      this.playIndieGuitarChord(ctx, out, n.freq, now + n.time, n.dur, n.vol);
    }

    // Subtle warm low root sustain (E3)
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 164.81,
      startTime: now,
      duration: 0.72,
      attack: 0.01,
      volume: 0.22,
    });
  }

  /** Whoosh / chime room transition */
  public door(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.22,
      filterType: "bandpass",
      freq: 380,
      endFreq: 1400,
      q: 1.4,
      volume: 0.22,
      attack: 0.04,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 880, // A5
      startTime: now + 0.07,
      duration: 0.16,
      attack: 0.008,
      volume: 0.22,
    });
    this.playTone(ctx, out, {
      type: "sine",
      freq: 1318.51, // E6
      startTime: now + 0.15,
      duration: 0.26,
      attack: 0.008,
      volume: 0.24,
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
        volume: 0.24,
      });
    });
  }

  /** Polaroid camera shutter click + mechanical film-ejection whirr (for saving a zine sketch!) */
  public shutter(): void {
    const s = this.prepareSfx();
    if (!s) return;
    const { ctx, out, now } = s;

    // 1. Crisp mechanical shutter click (double leaf snap)
    this.playNoise(ctx, out, {
      startTime: now,
      duration: 0.022,
      filterType: "highpass",
      freq: 2200,
      q: 1.2,
      volume: 0.42,
      attack: 0.001,
    });
    this.playTone(ctx, out, {
      type: "triangle",
      freq: 1900,
      endFreq: 520,
      startTime: now,
      duration: 0.026,
      attack: 0.001,
      volume: 0.26,
    });
    this.playNoise(ctx, out, {
      startTime: now + 0.032,
      duration: 0.018,
      filterType: "bandpass",
      freq: 3100,
      q: 2.0,
      volume: 0.34,
      attack: 0.001,
    });

    // 2. Polaroid motor whirr ejecting the print (0.07s -> 0.41s)
    const whirrStart = now + 0.07;
    const whirrDur = 0.34;

    const motor = ctx.createOscillator();
    const motorFilter = ctx.createBiquadFilter();
    const motorGain = ctx.createGain();

    motor.type = "sawtooth";
    motor.frequency.setValueAtTime(175, whirrStart);
    motor.frequency.exponentialRampToValueAtTime(295, whirrStart + 0.09);
    motor.frequency.linearRampToValueAtTime(255, whirrStart + whirrDur);

    motorFilter.type = "bandpass";
    motorFilter.frequency.setValueAtTime(720, whirrStart);
    motorFilter.Q.setValueAtTime(2.6, whirrStart);

    motorGain.gain.setValueAtTime(0.0001, whirrStart);
    motorGain.gain.linearRampToValueAtTime(0.2, whirrStart + 0.03);
    motorGain.gain.setValueAtTime(0.18, whirrStart + whirrDur - 0.05);
    motorGain.gain.exponentialRampToValueAtTime(0.0001, whirrStart + whirrDur);
    motorGain.gain.setValueAtTime(0, whirrStart + whirrDur + 0.006);

    motor.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(out);

    this.cleanupNodes(motor, [motor, motorFilter, motorGain]);
    motor.start(whirrStart);
    motor.stop(whirrStart + whirrDur + 0.012);

    // Subtle papery roller hiss alongside the motor
    this.playNoise(ctx, out, {
      startTime: whirrStart,
      duration: whirrDur,
      filterType: "bandpass",
      freq: 1400,
      endFreq: 1850,
      q: 1.6,
      volume: 0.14,
      attack: 0.025,
    });

    // 3. Soft plastic stop-tick as the Polaroid clears the rollers
    this.playNoise(ctx, out, {
      startTime: whirrStart + whirrDur - 0.01,
      duration: 0.016,
      filterType: "highpass",
      freq: 1800,
      q: 1.0,
      volume: 0.22,
      attack: 0.001,
    });
  }

  // ---------------------------------------------------------------------------
  // 3-Track Indie Mixtape BGM Scheduler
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

        this.scheduleStep(this.ctx, this.bgmGain, this.bgmStep, this.bgmNextNoteTime, stepDuration);
        this.bgmNextNoteTime += stepDuration;
        this.bgmStep = (this.bgmStep + 1) % 64;
      }
    };

    schedule();
    this.bgmTimer = window.setInterval(schedule, 75);
  }

  private scheduleStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    if (this.currentTrack === 0) {
      this.scheduleTrack0(ctx, dest, step, time, stepDur);
    } else if (this.currentTrack === 1) {
      this.scheduleTrack1(ctx, dest, step, time, stepDur);
    } else {
      this.scheduleTrack2(ctx, dest, step, time, stepDur);
    }
  }

  /** Track 0: "01. Rain on the Windshield" — Midwest Emo Clean Chorus Guitar (~96 BPM) */
  private scheduleTrack0(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const barStep = step % 8;

    // Clean chorus guitar arpeggio
    const arpMidi = TRACK0_ARP[step];
    if (arpMidi !== null) {
      const accent = barStep === 0 || barStep === 3 ? 0.42 : 0.34;
      this.playChorusGuitar(ctx, dest, midiToFreq(arpMidi), time, stepDur * 2.1, accent, false);
    }

    // Warm resonant bassline
    const bassMidi = TRACK0_BASS[step];
    if (bassMidi !== null) {
      this.playTone(ctx, dest, {
        type: "triangle",
        freq: midiToFreq(bassMidi),
        startTime: time,
        duration: stepDur * 2.6,
        attack: 0.014,
        volume: 0.44,
      });
    }

    // Soft sustained chord swell on bar downbeats
    const padNotes = TRACK0_PAD[step];
    if (padNotes) {
      for (const midi of padNotes) {
        this.playTone(ctx, dest, {
          type: "sine",
          freq: midiToFreq(midi),
          startTime: time,
          duration: stepDur * 5.2,
          attack: 0.08,
          volume: 0.085,
        });
      }
    }

    // Soft lo-fi brushed kick & rim pulse
    if (barStep === 0 || barStep === 5) {
      this.playTone(ctx, dest, {
        type: "sine",
        freq: 92,
        endFreq: 42,
        startTime: time,
        duration: 0.11,
        attack: 0.004,
        volume: barStep === 0 ? 0.34 : 0.22,
      });
    }
    if (barStep === 2 || barStep === 6) {
      this.playNoise(ctx, dest, {
        startTime: time,
        duration: 0.042,
        filterType: "bandpass",
        freq: 1900,
        q: 2.2,
        volume: 0.12,
        attack: 0.002,
      });
    }
  }

  /** Track 1: "02. Basement Show '03" — Post-Punk / Indie Rock (~122 BPM) */
  private scheduleTrack1(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const barStep = step % 8;

    // Driving Joy Division / Cure-style filtered sawtooth bass
    const bassMidi = TRACK1_BASS[step];
    if (bassMidi !== null) {
      const accent = barStep === 0 || barStep === 4 ? 0.42 : 0.34;
      this.playPostPunkBass(ctx, dest, midiToFreq(bassMidi), time, stepDur * 0.92, accent);
    }

    // Shimmering chorus post-punk lead notes
    const leadMidi = TRACK1_LEAD[step];
    if (leadMidi !== null) {
      this.playChorusGuitar(ctx, dest, midiToFreq(leadMidi), time, stepDur * 2.2, 0.3, true);
    }

    // Crisp 8th-note hi-hat ticks
    this.playNoise(ctx, dest, {
      startTime: time,
      duration: barStep % 2 === 1 ? 0.048 : 0.026,
      filterType: "highpass",
      freq: 6800,
      q: 1.0,
      volume: barStep % 2 === 1 ? 0.14 : 0.09,
      attack: 0.001,
    });

    // Punchy garage kick (1 & 3) and crisp snare (2 & 4)
    if (barStep === 0 || barStep === 4) {
      this.playTone(ctx, dest, {
        type: "sine",
        freq: 118,
        endFreq: 46,
        startTime: time,
        duration: 0.095,
        attack: 0.003,
        volume: 0.36,
      });
    }
    if (barStep === 2 || barStep === 6) {
      this.playNoise(ctx, dest, {
        startTime: time,
        duration: 0.085,
        filterType: "bandpass",
        freq: 2100,
        endFreq: 1200,
        q: 1.1,
        volume: 0.2,
        attack: 0.002,
      });
      this.playTone(ctx, dest, {
        type: "triangle",
        freq: 185,
        endFreq: 110,
        startTime: time,
        duration: 0.05,
        attack: 0.002,
        volume: 0.16,
      });
    }
  }

  /** Track 2: "03. 2AM Sketchbook" — Lo-Fi Attic Electric Piano (~76 BPM) */
  private scheduleTrack2(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const barStep = step % 8;

    // Dusty Rhodes chords
    const chord = TRACK2_CHORDS[step];
    if (chord) {
      const dur = barStep === 0 ? stepDur * 4.6 : stepDur * 2.6;
      const vol = barStep === 0 ? 0.44 : 0.28;
      this.playLoFiElectricPiano(ctx, dest, chord, time, dur, vol);
    }

    // Intimate sparse top bell-notes
    const topMidi = TRACK2_TOP[step];
    if (topMidi !== null) {
      this.playTone(ctx, dest, {
        type: "sine",
        freq: midiToFreq(topMidi),
        detune: (step % 2 === 0 ? -3 : 4),
        startTime: time,
        duration: stepDur * 1.9,
        attack: 0.012,
        volume: 0.22,
      });
    }

    // Deep warm sub-bass
    const bassMidi = TRACK2_BASS[step];
    if (bassMidi !== null) {
      this.playTone(ctx, dest, {
        type: "sine",
        freq: midiToFreq(bassMidi),
        startTime: time,
        duration: stepDur * 3.8,
        attack: 0.025,
        volume: 0.42,
      });
    }

    // Soft muffled late-night lo-fi pulse
    if (barStep === 0 || barStep === 5) {
      this.playTone(ctx, dest, {
        type: "sine",
        freq: 78,
        endFreq: 38,
        startTime: time,
        duration: 0.12,
        attack: 0.006,
        volume: barStep === 0 ? 0.28 : 0.16,
      });
    }
    if (barStep === 2 || barStep === 6) {
      this.playNoise(ctx, dest, {
        startTime: time,
        duration: 0.045,
        filterType: "lowpass",
        freq: 1400,
        q: 0.8,
        volume: 0.1,
        attack: 0.004,
      });
    }
  }
}

export const sfx = new SoundEngine();
