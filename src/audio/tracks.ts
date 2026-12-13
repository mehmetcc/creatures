/**
 * 2003 Indie-Punk / Midwest-Emo / Lo-Fi Mixtape Track Definitions & Synth Voices.
 */

import { cleanupNodes, playNoise, playTone } from "./sfx";

export type TrackIndex = 0 | 1 | 2;

export interface TrackDefinition {
  id: TrackIndex;
  title: string;
  bpm: number;
}

/** MIDI note number to frequency in Hz */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Normalize track index cleanly into 0 | 1 | 2 */
export function normalizeTrackIndex(index: number): TrackIndex {
  const n = ((Math.floor(index) % 3) + 3) % 3;
  return n as TrackIndex;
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

export const TRACK_DEFS: readonly [TrackDefinition, TrackDefinition, TrackDefinition] = [
  { id: 0, title: "01. Rain on the Windshield", bpm: 96 },
  { id: 1, title: "02. Basement Show '03", bpm: 122 },
  { id: 2, title: "03. 2AM Sketchbook", bpm: 76 },
];

export const TRACK_BPMS: readonly [number, number, number] = [
  TRACK_DEFS[0].bpm,
  TRACK_DEFS[1].bpm,
  TRACK_DEFS[2].bpm,
];

// ---------------------------------------------------------------------------
// Musical Synth Voices (Midwest Emo / Post-Punk / Lo-Fi)
// ---------------------------------------------------------------------------

/** Clean chorus guitar voice: detuned triangle + sine pair through warm lowpass */
export function playChorusGuitar(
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
  cleanupNodes(oscA, [oscA, oscB, filter, gain]);
  oscA.start(startTime);
  oscB.start(startTime);
  oscA.stop(startTime + duration + 0.012);
  oscB.stop(startTime + duration + 0.012);
}

/** Driving post-punk filtered sawtooth bassline voice */
export function playPostPunkBass(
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

  cleanupNodes(osc, [osc, sub, filter, gain]);
  osc.start(startTime);
  sub.start(startTime);
  osc.stop(startTime + duration + 0.012);
  sub.stop(startTime + duration + 0.012);
}

/** Dusty lo-fi Rhodes / electric piano chord voice with tape warmth */
export function playLoFiElectricPiano(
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
    osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 5, t);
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
    cleanupNodes(lastOsc, createdNodes);
  }
}

// ---------------------------------------------------------------------------
// Drum & Track Step Schedulers
// ---------------------------------------------------------------------------

/** Track 0: "01. Rain on the Windshield" — Midwest Emo Clean Chorus Guitar (~96 BPM) */
function scheduleTrack0(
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
    playChorusGuitar(ctx, dest, midiToFreq(arpMidi), time, stepDur * 2.1, accent, false);
  }

  // Warm resonant bassline
  const bassMidi = TRACK0_BASS[step];
  if (bassMidi !== null) {
    playTone(ctx, dest, {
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
      playTone(ctx, dest, {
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
    playTone(ctx, dest, {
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
    playNoise(ctx, dest, {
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
function scheduleTrack1(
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
    playPostPunkBass(ctx, dest, midiToFreq(bassMidi), time, stepDur * 0.92, accent);
  }

  // Shimmering chorus post-punk lead notes
  const leadMidi = TRACK1_LEAD[step];
  if (leadMidi !== null) {
    playChorusGuitar(ctx, dest, midiToFreq(leadMidi), time, stepDur * 2.2, 0.3, true);
  }

  // Crisp 8th-note hi-hat ticks
  playNoise(ctx, dest, {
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
    playTone(ctx, dest, {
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
    playNoise(ctx, dest, {
      startTime: time,
      duration: 0.085,
      filterType: "bandpass",
      freq: 2100,
      endFreq: 1200,
      q: 1.1,
      volume: 0.2,
      attack: 0.002,
    });
    playTone(ctx, dest, {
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
function scheduleTrack2(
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
    playLoFiElectricPiano(ctx, dest, chord, time, dur, vol);
  }

  // Intimate sparse top bell-notes
  const topMidi = TRACK2_TOP[step];
  if (topMidi !== null) {
    playTone(ctx, dest, {
      type: "sine",
      freq: midiToFreq(topMidi),
      detune: step % 2 === 0 ? -3 : 4,
      startTime: time,
      duration: stepDur * 1.9,
      attack: 0.012,
      volume: 0.22,
    });
  }

  // Deep warm sub-bass
  const bassMidi = TRACK2_BASS[step];
  if (bassMidi !== null) {
    playTone(ctx, dest, {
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
    playTone(ctx, dest, {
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
    playNoise(ctx, dest, {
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

/** Schedule a single 8th-note step for the given track */
export function scheduleTrackStep(
  track: TrackIndex,
  ctx: AudioContext,
  dest: AudioNode,
  step: number,
  time: number,
  stepDur: number
): void {
  if (track === 0) {
    scheduleTrack0(ctx, dest, step, time, stepDur);
  } else if (track === 1) {
    scheduleTrack1(ctx, dest, step, time, stepDur);
  } else {
    scheduleTrack2(ctx, dest, step, time, stepDur);
  }
}
