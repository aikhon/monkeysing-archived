/**
 * Demo track synthesized in the browser: "Twinkle, Twinkle, Little Star"
 * (lyrics by Jane Taylor, 1806, public domain). No audio files shipped.
 */
const C4 = 261.63;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392.0;
const A4 = 440.0;
const C2 = 65.41;
const F2 = 87.31;
const G2 = 98.0;

type Phrase = { text: string; notes: number[]; bass: number[] };

const TWINKLE: Phrase = {
  text: "Twinkle, twinkle, little star,",
  notes: [C4, C4, G4, G4, A4, A4, G4],
  bass: [C2, C2, F2, C2],
};
const WONDER: Phrase = {
  text: "How I wonder what you are!",
  notes: [F4, F4, E4, E4, D4, D4, C4],
  bass: [F2, C2, G2, C2],
};
const PHRASES: Phrase[] = [
  TWINKLE,
  WONDER,
  {
    text: "Up above the world so high,",
    notes: [G4, G4, F4, F4, E4, E4, D4],
    bass: [C2, F2, C2, G2],
  },
  {
    text: "Like a diamond in the sky!",
    notes: [G4, G4, F4, F4, E4, E4, D4],
    bass: [C2, F2, C2, G2],
  },
  TWINKLE,
  WONDER,
];

function formatLrcTime(t: number): string {
  const minutes = Math.floor(t / 60);
  const seconds = (t - minutes * 60).toFixed(2).padStart(5, "0");
  return `${String(minutes).padStart(2, "0")}:${seconds}`;
}

export async function makeKaraokeDemo(): Promise<{
  buffer: AudioBuffer;
  lrc: string;
}> {
  const beat = 0.5; // 120 bpm
  const intro = 4 * beat;
  const sampleRate = 44100;
  const duration = intro + PHRASES.length * 8 * beat + 2.5;
  const ctx = new OfflineAudioContext(
    2,
    Math.ceil(sampleRate * duration),
    sampleRate,
  );

  const compressor = ctx.createDynamicsCompressor();
  compressor.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(compressor);

  const tone = (
    frequency: number,
    t: number,
    length: number,
    type: OscillatorType,
    volume: number,
  ): void => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(volume * 0.4, t + length * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  };

  const noise = ctx.createBuffer(1, sampleRate, sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const kick = (t: number): void => {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.9, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.3);
  };

  const hat = (t: number, volume: number): void => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    source.connect(highpass).connect(gain).connect(master);
    source.start(t, Math.random() * 0.5);
    source.stop(t + 0.06);
  };

  const beats = Math.floor((duration - 1.5) / beat);
  for (let b = 0; b < beats; b++) {
    kick(b * beat);
    hat(b * beat + beat / 2, 0.18);
    if (b % 2 === 1) hat(b * beat, 0.08);
  }

  const lrc = ["[ti:Twinkle, Twinkle, Little Star]", "[ar:monkeysing demo]"];
  let t = intro;
  for (const phrase of PHRASES) {
    lrc.push(`[${formatLrcTime(t)}]${phrase.text}`);
    phrase.bass.forEach((frequency, i) =>
      tone(frequency, t + i * 2 * beat, 2 * beat * 0.9, "triangle", 0.45),
    );
    phrase.notes.forEach((frequency, i) => {
      const length = i === phrase.notes.length - 1 ? 2 * beat : beat;
      tone(frequency, t, length * 0.95, "triangle", 0.3);
      tone(frequency * 2, t, length * 0.6, "sine", 0.07);
      t += length;
    });
  }
  lrc.push(`[${formatLrcTime(t)}]`);

  return { buffer: await ctx.startRendering(), lrc: lrc.join("\n") };
}
