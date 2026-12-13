/**
 * Procedural Web Audio SFX & low-level synthesis primitives.
 *
 * Zero-dependency, self-cleaning Web Audio node lifecycle.
 */

const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

/** Cached 0.5s white noise buffer for percussion & SFX */
export function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(ctx);
  if (cached && cached.sampleRate === ctx.sampleRate) {
    return cached;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

/** Disconnect a list of AudioNodes cleanly once playback finishes */
export function cleanupNodes(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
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

export interface ToneOptions {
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

/** Play a single tone with smooth envelope and automatic cleanup */
export function playTone(ctx: AudioContext, dest: AudioNode, opts: ToneOptions): void {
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

  cleanupNodes(osc, [osc, gain]);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.01);
}

export interface NoiseOptions {
  startTime: number;
  duration: number;
  filterType: BiquadFilterType;
  freq: number;
  endFreq?: number;
  q?: number;
  volume?: number;
  attack?: number;
}

/** Play a filtered noise burst with automatic cleanup */
export function playNoise(ctx: AudioContext, dest: AudioNode, opts: NoiseOptions): void {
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
  src.buffer = getNoiseBuffer(ctx);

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

  cleanupNodes(src, [src, filter, gain]);
  src.start(startTime);
  src.stop(startTime + duration + 0.01);
}

/** Warm indie electric-guitar power-chord voice (used for stamp fanfare) */
function playIndieGuitarChord(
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

  cleanupNodes(osc1, [osc1, osc2, filter, gain]);
  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.015);
  osc2.stop(startTime + duration + 0.015);
}

/** Cozy woody marimba voice used by catch SFX */
function playMarimba(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number
): void {
  playTone(ctx, dest, {
    type: "sine",
    freq,
    startTime,
    duration,
    attack: 0.005,
    volume,
  });
  playTone(ctx, dest, {
    type: "triangle",
    freq: freq * 4,
    startTime,
    duration: Math.min(0.045, duration * 0.35),
    attack: 0.002,
    volume: volume * 0.22,
  });
}

// ---------------------------------------------------------------------------
// Sound Effects
// ---------------------------------------------------------------------------

/** Tactile indie UI click */
export function playClick(ctx: AudioContext, out: AudioNode, now: number): void {
  playTone(ctx, out, {
    type: "sine",
    freq: 460,
    endFreq: 840,
    startTime: now,
    duration: 0.05,
    attack: 0.003,
    volume: 0.3,
  });
  playTone(ctx, out, {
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
export function playStep(ctx: AudioContext, out: AudioNode, now: number): void {
  const jitter = 0.9 + Math.random() * 0.2;
  playTone(ctx, out, {
    type: "sine",
    freq: 160 * jitter,
    endFreq: 68 * jitter,
    startTime: now,
    duration: 0.064,
    attack: 0.005,
    volume: 0.24,
  });
  playTone(ctx, out, {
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
export function playCoin(ctx: AudioContext, out: AudioNode, now: number): void {
  playTone(ctx, out, {
    type: "triangle",
    freq: 987.77, // B5
    startTime: now,
    duration: 0.085,
    attack: 0.003,
    volume: 0.3,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: 1318.51, // E6
    startTime: now + 0.07,
    duration: 0.26,
    attack: 0.004,
    volume: 0.34,
  });
  playTone(ctx, out, {
    type: "triangle",
    freq: 2637.02, // E7 sparkle
    startTime: now + 0.07,
    duration: 0.15,
    attack: 0.003,
    volume: 0.12,
  });
}

/** Happy crunch-crunch-ding */
export function playFeed(ctx: AudioContext, out: AudioNode, now: number): void {
  playNoise(ctx, out, {
    startTime: now,
    duration: 0.075,
    filterType: "bandpass",
    freq: 1450,
    endFreq: 900,
    q: 2.2,
    volume: 0.32,
  });
  playTone(ctx, out, {
    type: "triangle",
    freq: 320,
    endFreq: 180,
    startTime: now,
    duration: 0.06,
    volume: 0.2,
  });

  playNoise(ctx, out, {
    startTime: now + 0.11,
    duration: 0.075,
    filterType: "bandpass",
    freq: 1650,
    endFreq: 1050,
    q: 2.2,
    volume: 0.32,
  });
  playTone(ctx, out, {
    type: "triangle",
    freq: 380,
    endFreq: 210,
    startTime: now + 0.11,
    duration: 0.06,
    volume: 0.2,
  });

  playTone(ctx, out, {
    type: "sine",
    freq: 1046.5, // C6
    startTime: now + 0.23,
    duration: 0.11,
    volume: 0.26,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: 1567.98, // G6
    startTime: now + 0.31,
    duration: 0.24,
    volume: 0.3,
  });
}

/** Warm ascending purr/chirp arpeggio */
export function playPet(ctx: AudioContext, out: AudioNode, now: number): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = now + i * 0.065;
    playTone(ctx, out, {
      type: "sine",
      freq: freq * 0.96,
      endFreq: freq,
      startTime: t,
      duration: 0.16,
      attack: 0.012,
      volume: 0.24,
    });
    playTone(ctx, out, {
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
export function playPop(ctx: AudioContext, out: AudioNode, now: number): void {
  const base = 270 + Math.random() * 190;
  playTone(ctx, out, {
    type: "sine",
    freq: base,
    endFreq: base * 2.55,
    startTime: now,
    duration: 0.062,
    attack: 0.003,
    volume: 0.36,
  });
  playTone(ctx, out, {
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
export function playSplat(ctx: AudioContext, out: AudioNode, now: number): void {
  playNoise(ctx, out, {
    startTime: now,
    duration: 0.16,
    filterType: "lowpass",
    freq: 1350,
    endFreq: 260,
    q: 0.9,
    volume: 0.4,
    attack: 0.005,
  });
  playTone(ctx, out, {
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
export function playCatch(ctx: AudioContext, out: AudioNode, now: number): void {
  playMarimba(ctx, out, 783.99, now, 0.14, 0.34); // G5
  playMarimba(ctx, out, 1046.5, now + 0.06, 0.22, 0.38); // C6
}

/** Lo-fi descending muted wah */
export function playBad(ctx: AudioContext, out: AudioNode, now: number): void {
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

    cleanupNodes(osc, [osc, filter, gain]);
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
export function playStamp(ctx: AudioContext, out: AudioNode, now: number): void {
  const arp = [
    { freq: 329.63, time: 0.0, dur: 0.55, vol: 0.24 }, // E4
    { freq: 493.88, time: 0.08, dur: 0.52, vol: 0.24 }, // B4
    { freq: 659.25, time: 0.16, dur: 0.55, vol: 0.26 }, // E5
    { freq: 830.61, time: 0.24, dur: 0.62, vol: 0.26 }, // G#5
    { freq: 987.77, time: 0.31, dur: 0.68, vol: 0.24 }, // B5
  ];

  for (const n of arp) {
    playIndieGuitarChord(ctx, out, n.freq, now + n.time, n.dur, n.vol);
  }

  // Subtle warm low root sustain (E3)
  playTone(ctx, out, {
    type: "triangle",
    freq: 164.81,
    startTime: now,
    duration: 0.72,
    attack: 0.01,
    volume: 0.22,
  });
}

/** Whoosh / chime room transition */
export function playDoor(ctx: AudioContext, out: AudioNode, now: number): void {
  playNoise(ctx, out, {
    startTime: now,
    duration: 0.22,
    filterType: "bandpass",
    freq: 380,
    endFreq: 1400,
    q: 1.4,
    volume: 0.22,
    attack: 0.04,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: 880, // A5
    startTime: now + 0.07,
    duration: 0.16,
    attack: 0.008,
    volume: 0.22,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: 1318.51, // E6
    startTime: now + 0.15,
    duration: 0.26,
    attack: 0.008,
    volume: 0.24,
  });
}

/** Cute sparkling chirp */
export function playEmote(ctx: AudioContext, out: AudioNode, now: number): void {
  const chirpNotes = [783.99, 987.77, 1318.51]; // G5 -> B5 -> E6
  chirpNotes.forEach((freq, i) => {
    const t = now + i * 0.048;
    playTone(ctx, out, {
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
export function playShutter(ctx: AudioContext, out: AudioNode, now: number): void {
  // 1. Crisp mechanical shutter click (double leaf snap)
  playNoise(ctx, out, {
    startTime: now,
    duration: 0.022,
    filterType: "highpass",
    freq: 2200,
    q: 1.2,
    volume: 0.42,
    attack: 0.001,
  });
  playTone(ctx, out, {
    type: "triangle",
    freq: 1900,
    endFreq: 520,
    startTime: now,
    duration: 0.026,
    attack: 0.001,
    volume: 0.26,
  });
  playNoise(ctx, out, {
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

  cleanupNodes(motor, [motor, motorFilter, motorGain]);
  motor.start(whirrStart);
  motor.stop(whirrStart + whirrDur + 0.012);

  // Subtle papery roller hiss alongside the motor
  playNoise(ctx, out, {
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
  playNoise(ctx, out, {
    startTime: whirrStart + whirrDur - 0.01,
    duration: 0.016,
    filterType: "highpass",
    freq: 1800,
    q: 1.0,
    volume: 0.22,
    attack: 0.001,
  });
}
