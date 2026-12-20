export class OffroadAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private rumble: OscillatorNode | null = null;
  muted = false;
  private unlocked = false;

  constructor() {
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.suspend();
      else if (!this.muted) this.resume();
    });
    window.addEventListener('blur', () => this.suspend());
    window.addEventListener('focus', () => {
      if (!this.muted && !document.hidden) this.resume();
    });
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.22;
    if (muted) this.suspend();
    else this.resume();
  }

  unlock(): void {
    if (this.unlocked) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.22;
    this.master.connect(this.ctx.destination);

    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 48;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engine.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();

    this.rumble = this.ctx.createOscillator();
    this.rumble.type = 'triangle';
    this.rumble.frequency.value = 28;
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.value = 0.04;
    this.rumble.connect(rumbleGain);
    rumbleGain.connect(this.master);
    this.rumble.start();

    this.unlocked = true;
    if (this.muted || document.hidden) this.suspend();
  }

  updateEngine(rpm: number, speed: number, surface: string, playing: boolean): void {
    if (!this.ctx || !this.engine || !this.engineGain || this.muted || document.hidden) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(42 + rpm * 78, t, 0.08);
    const load = playing ? 0.035 + Math.min(0.08, Math.abs(speed) * 0.003) : 0.0;
    this.engineGain.gain.setTargetAtTime(load, t, 0.1);
    if (this.rumble) this.rumble.frequency.setTargetAtTime(surface === 'wood' ? 36 : 26 + rpm * 10, t, 0.1);
  }

  splash(): void {
    this.noiseBurst(0.18, 280, 0.12);
  }

  chime(): void {
    this.tone(660, 0.12, 0.08);
    this.tone(880, 0.16, 0.07, 0.08);
  }

  coin(): void {
    this.tone(980, 0.08, 0.05);
  }

  fanfare(): void {
    this.tone(392, 0.16, 0.08);
    this.tone(523, 0.16, 0.08, 0.14);
    this.tone(659, 0.28, 0.09, 0.28);
  }

  private tone(freq: number, dur: number, gain: number, delay = 0): void {
    if (!this.ctx || !this.master || this.muted || document.hidden) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.value = freq;
    osc.type = 'triangle';
    g.gain.value = gain;
    osc.connect(g);
    g.connect(this.master);
    const t = this.ctx.currentTime + delay;
    osc.start(t);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.6, 0.05);
    osc.stop(t + dur + 0.05);
  }

  private noiseBurst(dur: number, freq: number, gain: number): void {
    if (!this.ctx || !this.master || this.muted || document.hidden) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  private suspend(): void {
    void this.ctx?.suspend();
  }

  private resume(): void {
    if (!this.muted && this.unlocked) void this.ctx?.resume();
  }
}
