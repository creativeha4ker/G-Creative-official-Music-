// Synthesizes genuine 16-bit PCM WAV studio instrumentals for G-Best Sound preview catalog tracks
// so streaming, seeking, and free WAV downloads work smoothly out of the box.

export interface SynthPreset {
  bpm: number;
  rootMidi: number;
  scaleIntervals: number[];
  progression: number[];
  grooveStyle: 'afrobeats' | 'amapiano' | 'highlife' | 'afrosoul' | 'gospel';
  durationSeconds: number;
}

const PRESETS: Record<string, SynthPreset> = {
  'lagos-gold': {
    bpm: 108,
    rootMidi: 55, // G3
    scaleIntervals: [0, 2, 4, 7, 9],
    progression: [0, 3, 4, 2],
    grooveStyle: 'afrobeats',
    durationSeconds: 36,
  },
  'midnight-ekko': {
    bpm: 94,
    rootMidi: 52, // E3
    scaleIntervals: [0, 3, 5, 7, 10],
    progression: [0, 2, 3, 1],
    grooveStyle: 'afrosoul',
    durationSeconds: 40,
  },
  'royal-talking-drums': {
    bpm: 114,
    rootMidi: 57, // A3
    scaleIntervals: [0, 2, 4, 7, 9],
    progression: [0, 4, 3, 0],
    grooveStyle: 'highlife',
    durationSeconds: 34,
  },
  'crown-frequency': {
    bpm: 112,
    rootMidi: 50, // D3
    scaleIntervals: [0, 2, 3, 7, 9],
    progression: [0, 3, 1, 4],
    grooveStyle: 'amapiano',
    durationSeconds: 38,
  },
  'sanctuary-dawn': {
    bpm: 88,
    rootMidi: 53, // F3
    scaleIntervals: [0, 2, 4, 7, 9],
    progression: [0, 3, 4, 0],
    grooveStyle: 'gospel',
    durationSeconds: 42,
  },
  'gbest-anthem': {
    bpm: 106,
    rootMidi: 57, // A3
    scaleIntervals: [0, 3, 5, 7, 10],
    progression: [0, 4, 2, 3],
    grooveStyle: 'afrobeats',
    durationSeconds: 36,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const wavCache = new Map<string, Buffer>();

export function getDemoWavBuffer(presetKey: string): Buffer {
  const cached = wavCache.get(presetKey);
  if (cached) return cached;

  const preset = PRESETS[presetKey] ?? PRESETS['lagos-gold'];
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const totalSamples = Math.floor(sampleRate * preset.durationSeconds);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF/WAV header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const beatDuration = 60 / preset.bpm;
  const stepDuration = beatDuration / 4; // 16th-note grid

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepFloat = t / stepDuration;
    const stepIndex = Math.floor(stepFloat);
    const stepTime = (stepFloat - stepIndex) * stepDuration;
    const stepInBar = stepIndex % 16;
    const barIndex = Math.floor(stepIndex / 16) % preset.progression.length;

    const chordDegree = preset.progression[barIndex];
    const rootNote = preset.rootMidi + preset.scaleIntervals[chordDegree % preset.scaleIntervals.length];
    const fifthNote = rootNote + 7;
    const thirdNote = rootNote + (preset.grooveStyle === 'afrosoul' || preset.grooveStyle === 'amapiano' ? 3 : 4);

    let sample = 0;

    // 1. Warm Rhodes / Pad chord foundation
    const chordPhase = (t % (beatDuration * 4)) / (beatDuration * 4);
    const padEnv = Math.min(1, chordPhase * 8) * Math.exp(-chordPhase * 1.4);
    const f1 = midiToFreq(rootNote + 12);
    const f2 = midiToFreq(thirdNote + 12);
    const f3 = midiToFreq(fifthNote + 12);
    sample +=
      0.14 *
      padEnv *
      (Math.sin(2 * Math.PI * f1 * t) +
        0.75 * Math.sin(2 * Math.PI * f2 * t) +
        0.65 * Math.sin(2 * Math.PI * f3 * t));

    // 2. Syncopated African rhythm kick / log drum
    const isKick =
      preset.grooveStyle === 'amapiano'
        ? stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14
        : stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 10 || stepInBar === 12;

    if (isKick && stepTime < 0.16) {
      const env = Math.exp(-stepTime * 26);
      const pitchSweep = 135 * Math.exp(-stepTime * 34) + 52;
      sample += 0.36 * env * Math.sin(2 * Math.PI * pitchSweep * stepTime);
    }

    // 3. Rimshot / Shaker percussion on offbeats
    const isRim = stepInBar === 4 || stepInBar === 7 || stepInBar === 11 || stepInBar === 14;
    if (isRim && stepTime < 0.06) {
      const env = Math.exp(-stepTime * 68);
      const tone = Math.sin(2 * Math.PI * 820 * stepTime) + 0.5 * Math.sin(2 * Math.PI * 1240 * stepTime);
      sample += 0.11 * env * tone;
    }

    // 4. Melodic kalimba / plucked guitar arpeggio
    const melodyPattern = [0, -1, 2, 4, -1, 3, 1, -1, 4, 2, -1, 0, 3, -1, 2, 1];
    const melDegree = melodyPattern[stepInBar];
    if (melDegree >= 0 && stepTime < 0.28) {
      const noteMidi =
        preset.rootMidi +
        24 +
        preset.scaleIntervals[(chordDegree + melDegree) % preset.scaleIntervals.length];
      const freq = midiToFreq(noteMidi);
      const pluckEnv = Math.exp(-stepTime * 11);
      sample +=
        0.16 *
        pluckEnv *
        (Math.sin(2 * Math.PI * freq * stepTime) + 0.3 * Math.sin(2 * Math.PI * freq * 2 * stepTime));
    }

    // 5. Sub bass on root movement
    if ((stepInBar === 0 || stepInBar === 6 || stepInBar === 10) && stepTime < 0.35) {
      const bassFreq = midiToFreq(rootNote - 12);
      const bassEnv = Math.exp(-stepTime * 6);
      sample += 0.24 * bassEnv * Math.sin(2 * Math.PI * bassFreq * stepTime);
    }

    // Smooth fade in/out at loop boundaries
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, (preset.durationSeconds - t) / 0.5);
    sample *= fadeIn * fadeOut;

    // Soft limiter
    const clamped = Math.max(-0.95, Math.min(0.95, Math.tanh(sample)));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  wavCache.set(presetKey, buffer);
  return buffer;
}
