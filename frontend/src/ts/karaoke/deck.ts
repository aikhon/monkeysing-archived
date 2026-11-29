/**
 * Web Audio "deck": plays an AudioBuffer and does DJ-style scratches on it.
 * Framework-free.
 */
export class KaraokeDeck {
  readonly ctx = new AudioContext();
  private readonly main = this.ctx.createGain();
  private source: AudioBufferSourceNode | undefined;
  private startAt = 0;
  private offset = 0;
  private lastScratch = 0;
  buffer: AudioBuffer | undefined;
  playing = false;
  volume = 0.8;

  constructor() {
    this.main.connect(this.ctx.destination);
  }

  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.ctx.decodeAudioData(data);
  }

  load(buffer: AudioBuffer): void {
    this.stop();
    this.buffer = buffer;
  }

  get duration(): number {
    return this.buffer?.duration ?? 0;
  }

  /** current playback position, seconds */
  time(): number {
    return this.playing ? this.ctx.currentTime - this.startAt : this.offset;
  }

  /** must run from a user gesture the first time (autoplay policy) */
  async play(): Promise<void> {
    await this.ctx.resume();
    if (this.buffer === undefined || this.playing) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.main);
    this.main.gain.cancelScheduledValues(this.ctx.currentTime);
    this.main.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.startAt = this.ctx.currentTime - this.offset;
    source.start(0, this.offset);
    this.source = source;
    this.playing = true;
  }

  pause(): void {
    if (!this.playing) return;
    this.offset = this.time();
    this.source?.stop();
    this.source?.disconnect();
    this.source = undefined;
    this.playing = false;
  }

  stop(): void {
    this.pause();
    this.offset = 0;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.main.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
  }

  /**
   * Takes the last ~0.26s before the playhead and plays it reversed, then
   * forward, with a wobbling playbackRate: the record gets yanked back.
   * Returns false when throttled (at most once per 90ms).
   */
  scratch(volume = 0.9): boolean {
    const buffer = this.buffer;
    if (buffer === undefined || !this.playing) return false;
    const nowMs = performance.now();
    if (nowMs - this.lastScratch < 90) return false;

    const ctx = this.ctx;
    const rate = buffer.sampleRate;
    const end = Math.min(buffer.length, Math.floor(this.time() * rate));
    const n = Math.min(end, Math.floor(0.26 * rate));
    if (n < rate * 0.04) return false;
    this.lastScratch = nowMs;

    const start = end - n;
    const chunk = ctx.createBuffer(buffer.numberOfChannels, n * 2, rate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c).subarray(start, end);
      const dst = chunk.getChannelData(c);
      for (let i = 0; i < n; i++) dst[i] = src[n - 1 - i] ?? 0;
      dst.set(src, n);
    }

    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = chunk;
    const playbackRate = source.playbackRate;
    playbackRate.setValueAtTime(0.35, t);
    playbackRate.linearRampToValueAtTime(2.0, t + 0.08);
    playbackRate.linearRampToValueAtTime(0.55, t + 0.16);
    playbackRate.linearRampToValueAtTime(1.7, t + 0.24);
    playbackRate.linearRampToValueAtTime(1.0, t + 0.32);

    const filter = ctx.createBiquadFilter();
    filter.type = "peaking";
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    filter.gain.value = 5;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + 0.012);
    envelope.gain.setValueAtTime(volume, t + 0.3);
    envelope.gain.linearRampToValueAtTime(0, t + 0.42);

    source.connect(filter).connect(envelope).connect(ctx.destination);
    source.start(t);
    source.stop(t + 0.5);
    source.onended = () => source.disconnect();

    // duck the music under the scratch
    const gain = this.main.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(this.volume * 0.12, t + 0.03);
    gain.linearRampToValueAtTime(this.volume, t + 0.45);
    return true;
  }
}
