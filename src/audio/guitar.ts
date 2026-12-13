/**
 * Karplus-Strong Plucked Electric Guitar Synthesizer
 * + 4x-Oversampled WaveShaper Overdrive + Guitar Cabinet Lowpass Simulation.
 *
 * Pure synchronous Web Audio buffer synthesis — zero AudioWorklet URL dependencies,
 * sample-rate adaptive (44.1kHz / 48kHz+), self-cleaning node lifecycle.
 */

export type GuitarRiffVariant = 0 | 1 | 2;

interface GuitarNoteSpec {
  freq: number;
  offset: number;
  duration: number;
  damping: number;
  brightness: number;
  gain: number;
}

interface RiffConfig {
  drive: number;
  cabFreq: number;
  cabQ: number;
  masterGain: number;
  notes: readonly GuitarNoteSpec[];
}

/**
 * Synthesize a single plucked string note into a mono AudioBuffer using
 * Karplus-Strong circular delay-line synthesis.
 */
export function createKarplusStringBuffer(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  damping = 0.996,
  brightness = 0.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const safeFreq = Math.max(30, Math.min(sampleRate * 0.4, freq));
  const safeDuration = Math.max(0.05, durationSec);
  const totalSamples = Math.max(1, Math.floor(sampleRate * safeDuration));

  // Subtract 0.5 samples to compensate for the 2-point average half-sample phase delay
  const delayLen = Math.max(2, Math.round(sampleRate / safeFreq - 0.5));
  const delayLine = new Float32Array(delayLen);

  const safeDamping = Math.max(0.85, Math.min(0.9995, damping));
  const safeBrightness = Math.max(0.05, Math.min(1, brightness));

  // Seed delay line with a spectrally shaped noise burst (brightness controls initial tilt)
  const lpAlpha = 0.15 + safeBrightness * 0.85;
  let lpState = 0;
  let sum = 0;
  for (let i = 0; i < delayLen; i++) {
    const white = Math.random() * 2 - 1;
    lpState += lpAlpha * (white - lpState);
    delayLine[i] = lpState;
    sum += lpState;
  }

  // Remove DC bias from the short seed burst and normalize peak amplitude
  const mean = sum / delayLen;
  let peak = 0;
  for (let i = 0; i < delayLen; i++) {
    delayLine[i] -= mean;
    const abs = Math.abs(delayLine[i]);
    if (abs > peak) peak = abs;
  }
  if (peak > 0.0001) {
    const norm = 0.9 / peak;
    for (let i = 0; i < delayLen; i++) {
      delayLine[i] *= norm;
    }
  }

  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const output = buffer.getChannelData(0);

  let readIdx = 0;
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.012), Math.floor(totalSamples * 0.1));
  const fadeStart = totalSamples - fadeSamples;

  for (let i = 0; i < totalSamples; i++) {
    const nextIdx = (readIdx + 1) % delayLen;
    const curr = delayLine[readIdx];
    const next = delayLine[nextIdx];
    const averaged = 0.5 * (curr + next) * safeDamping;

    delayLine[readIdx] = averaged;
    readIdx = nextIdx;

    let sample = curr;
    if (fadeSamples > 0 && i >= fadeStart) {
      sample *= (totalSamples - i) / fadeSamples;
    }
    output[i] = Math.max(-1, Math.min(1, sample));
  }

  return buffer;
}

/**
 * Generate an asymmetric soft-clipping overdrive WaveShaper curve backed by an
 * explicit ArrayBuffer so strict TypeScript accepts WaveShaperNode.curve cleanly.
 */
export function makeOverdriveCurve(drive: number): Float32Array<ArrayBuffer> {
  // Odd sample count maps x = 0 exactly to the center sample for zero resting DC offset
  const nSamples = 4097;
  const curve = new Float32Array(new ArrayBuffer(nSamples * 4));
  const k = Math.max(0, drive);

  if (k < 0.01) {
    for (let i = 0; i < nSamples; i++) {
      curve[i] = (i * 2) / (nSamples - 1) - 1;
    }
    return curve;
  }

  const normPos = Math.tanh(k);
  const asym = k * 0.88;
  const normNeg = Math.tanh(asym);

  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / (nSamples - 1) - 1;
    curve[i] = x >= 0 ? Math.tanh(x * k) / normPos : Math.tanh(x * asym) / normNeg;
  }

  return curve;
}

function buildVariantConfig(variant: GuitarRiffVariant): RiffConfig {
  if (variant === 0) {
    // Grunge Power Chord Riff (Crimson Splatter LP):
    // E2+B2 -> G2+D3 -> A2+E3 -> G2+D3
    const chords: ReadonlyArray<{ root: number; fifth: number; offset: number; dur: number }> = [
      { root: 82.41, fifth: 123.47, offset: 0.0, dur: 0.24 },
      { root: 98.0, fifth: 146.83, offset: 0.24, dur: 0.24 },
      { root: 110.0, fifth: 164.81, offset: 0.48, dur: 0.32 },
      { root: 98.0, fifth: 146.83, offset: 0.8, dur: 0.68 },
    ];
    const notes: GuitarNoteSpec[] = [];
    for (const c of chords) {
      notes.push({
        freq: c.root,
        offset: c.offset,
        duration: c.dur,
        damping: 0.9975,
        brightness: 0.72,
        gain: 0.92,
      });
      notes.push({
        freq: c.fifth,
        offset: c.offset + 0.01,
        duration: c.dur - 0.01,
        damping: 0.997,
        brightness: 0.75,
        gain: 0.84,
      });
    }
    return {
      drive: 6.5,
      cabFreq: 3100,
      cabQ: 0.85,
      masterGain: 0.26,
      notes,
    };
  }

  if (variant === 1) {
    // Jangly 90s Indie Strum (Gold Bootleg 45):
    // Light warm crunch strummed arpeggio (Em -> C -> G -> D)
    const chords: ReadonlyArray<{ freqs: readonly number[]; offset: number; dur: number }> = [
      { freqs: [82.41, 123.47, 196.0, 329.63], offset: 0.0, dur: 0.52 }, // Em
      { freqs: [130.81, 164.81, 196.0, 261.63], offset: 0.35, dur: 0.52 }, // C
      { freqs: [98.0, 123.47, 146.83, 196.0, 246.94], offset: 0.7, dur: 0.52 }, // G
      { freqs: [146.83, 220.0, 293.66, 369.99], offset: 1.06, dur: 0.76 }, // D
    ];
    const notes: GuitarNoteSpec[] = [];
    for (const chord of chords) {
      chord.freqs.forEach((freq, idx) => {
        notes.push({
          freq,
          offset: chord.offset + idx * 0.036,
          duration: chord.dur,
          damping: 0.9965,
          brightness: 0.78,
          gain: 0.65,
        });
      });
    }
    return {
      drive: 2.0,
      cabFreq: 3450,
      cabQ: 0.7,
      masterGain: 0.28,
      notes,
    };
  }

  // Dreamy Post-Punk Chorus Arpeggio (Moon Phase Picture Disc):
  // Clean/chorus doubled twin-buffer arpeggio (Am9: A2, E3, B3, C4, G4)
  const arpFreqs = [110.0, 164.81, 246.94, 261.63, 392.0] as const;
  const notes: GuitarNoteSpec[] = [];
  arpFreqs.forEach((freq, idx) => {
    const start = idx * 0.145;
    const dur = idx === arpFreqs.length - 1 ? 1.15 : 1.05;
    // Twin A: slightly flat
    notes.push({
      freq: freq * 0.9965,
      offset: start,
      duration: dur,
      damping: 0.9975,
      brightness: 0.68,
      gain: 0.58,
    });
    // Twin B: independent seed, slightly sharp + 9ms micro-delay for lush chorus shimmer
    notes.push({
      freq: freq * 1.0035,
      offset: start + 0.009,
      duration: dur,
      damping: 0.9975,
      brightness: 0.64,
      gain: 0.56,
    });
  });

  return {
    drive: 0.9,
    cabFreq: 3300,
    cabQ: 0.65,
    masterGain: 0.28,
    notes,
  };
}

/**
 * Play a Karplus-Strong electric guitar riff routed through a 4x-oversampled
 * WaveShaper overdrive, a guitar cabinet lowpass filter (~3200Hz), and a gain bus.
 */
export function playGuitarRiff(
  ctx: AudioContext,
  dest: AudioNode,
  variant: GuitarRiffVariant
): void {
  const config = buildVariantConfig(variant);
  const now = ctx.currentTime;

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeOverdriveCurve(config.drive);
  shaper.oversample = "4x";

  const cabFilter = ctx.createBiquadFilter();
  cabFilter.type = "lowpass";
  cabFilter.frequency.setValueAtTime(config.cabFreq, now);
  cabFilter.Q.setValueAtTime(config.cabQ, now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(config.masterGain, now);

  shaper.connect(cabFilter);
  cabFilter.connect(masterGain);
  masterGain.connect(dest);

  let remainingSources = config.notes.length;

  const releaseBusIfDone = (): void => {
    remainingSources -= 1;
    if (remainingSources <= 0) {
      for (const node of [shaper, cabFilter, masterGain]) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    }
  };

  for (const n of config.notes) {
    const noteStart = now + n.offset;
    const buffer = createKarplusStringBuffer(ctx, n.freq, n.duration, n.damping, n.brightness);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(n.gain, noteStart);
    noteGain.gain.setValueAtTime(n.gain, noteStart + n.duration * 0.72);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + n.duration);

    src.connect(noteGain);
    noteGain.connect(shaper);

    src.onended = () => {
      src.onended = null;
      try {
        src.disconnect();
      } catch {
        // Already disconnected
      }
      try {
        noteGain.disconnect();
      } catch {
        // Already disconnected
      }
      releaseBusIfDone();
    };

    src.start(noteStart);
    src.stop(noteStart + n.duration + 0.015);
  }
}
