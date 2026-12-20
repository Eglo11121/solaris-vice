const TRACKS = [
  { name: 'Bayglass', bpm: 100, root: 110, scale: [0, 3, 7, 10, 12, 15] },
  { name: 'Lumen Drift', bpm: 118, root: 98, scale: [0, 2, 7, 9, 12, 14] },
  { name: 'Vesper Heat', bpm: 128, root: 123.5, scale: [0, 3, 6, 10, 12, 17] },
];

export class Soundscape {
  track = 0;
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private engine: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private screech: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private siren: { a: OscillatorNode; b: OscillatorNode; gain: GainNode } | null = null;
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private next = 0;
  private step = 0;
  private noiseBuf: AudioBuffer | null = null;

  get trackName(): string {
    return TRACKS[this.track].name;
  }

  resume(): void {
    if (!this.ctx) this.mount();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }

  nextTrack(): void {
    this.track = (this.track + 1) % TRACKS.length;
    this.step = 0;
  }

  setEngineKind(kind: 'combustion' | 'electric' | 'ufo'): void {
    if (!this.engine) return;
    this.engine.osc.type = kind === 'electric' ? 'sine' : kind === 'ufo' ? 'triangle' : 'sawtooth';
  }

  crash(intensity = 0.5): void {
    this.blip(90 + intensity * 40, 0.12, 0.12, 'square');
    this.noiseBurst(0.08 + intensity * 0.08, 0.16);
  }

  explode(): void {
    this.blip(48, 0.4, 0.2, 'sawtooth');
    this.noiseBurst(0.22, 0.45);
  }

  nitroWhoosh(): void {
    this.blip(420, 0.18, 0.08, 'triangle');
    this.noiseBurst(0.06, 0.2);
  }

  update(speed: number, drift: number, sirenOn: boolean, windOn: boolean, dt: number): void {
    if (!this.ctx || !this.master) return;
    if (this.engine) {
      const rpm = 48 + Math.abs(speed) * 3.4;
      this.engine.osc.frequency.setTargetAtTime(rpm, this.ctx.currentTime, 0.05);
      this.engine.filter.frequency.setTargetAtTime(280 + Math.abs(speed) * 18, this.ctx.currentTime, 0.08);
      this.engine.gain.gain.setTargetAtTime(Math.min(0.05, Math.abs(speed) / 900), this.ctx.currentTime, 0.05);
    }
    if (this.screech) this.screech.gain.gain.setTargetAtTime(drift > 0.4 ? Math.min(0.08, drift * 0.07) : 0, this.ctx.currentTime, 0.05);
    if (this.siren) this.siren.gain.gain.setTargetAtTime(sirenOn && !this.muted ? 0.03 : 0, this.ctx.currentTime, 0.1);
    if (this.wind) this.wind.gain.gain.setTargetAtTime(windOn && !this.muted ? 0.04 : 0, this.ctx.currentTime, 0.1);
    if (this.siren && sirenOn) {
      const wob = 0.5 + 0.5 * Math.sin(performance.now() / 140);
      this.siren.a.frequency.setTargetAtTime(640 + wob * 40, this.ctx.currentTime, 0.02);
      this.siren.b.frequency.setTargetAtTime(860 - wob * 50, this.ctx.currentTime, 0.02);
    }
    this.schedule();
    void dt;
  }

  private mount(): void {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1;
    master.connect(ctx.destination);
    this.master = master;
    const music = ctx.createGain();
    music.gain.value = 0.09;
    music.connect(master);
    this.music = music;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const eg = ctx.createGain();
    eg.gain.value = 0;
    osc.connect(filter);
    filter.connect(eg);
    eg.connect(master);
    osc.start();
    this.engine = { osc, gain: eg, filter };
    const noise = this.noiseBuffer();
    this.noiseBuf = noise;
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noise;
    screechSrc.loop = true;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    screechSrc.connect(bp);
    bp.connect(sg);
    sg.connect(master);
    screechSrc.start();
    this.screech = { src: screechSrc, gain: sg };
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = 'square';
    b.type = 'square';
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0;
    a.connect(sirenGain);
    b.connect(sirenGain);
    sirenGain.connect(master);
    a.start();
    b.start();
    this.siren = { a, b, gain: sirenGain };
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const wg = ctx.createGain();
    wg.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    windSrc.connect(lp);
    lp.connect(wg);
    wg.connect(master);
    windSrc.start();
    this.wind = { src: windSrc, gain: wg };
    this.next = ctx.currentTime + 0.05;
  }

  private noiseBuffer(): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private schedule(): void {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music) return;
    const spec = TRACKS[this.track];
    const eighth = 60 / spec.bpm / 2;
    while (this.next < ctx.currentTime + 0.25) {
      const step = this.step++;
      if (step % 4 === 0) this.tone(spec.root / 2, this.next, eighth * 1.6, 0.5, 'sine');
      const degree = spec.scale[step % spec.scale.length];
      const freq = spec.root * Math.pow(2, degree / 12) * (step % 8 > 5 ? 2 : 1);
      this.tone(freq, this.next, eighth * 0.7, 0.18, 'triangle');
      if (step % 2 === 0) this.noiseBlip(this.next, 0.03);
      this.next += eighth;
    }
  }

  private tone(freq: number, when: number, dur: number, amp: number, type: OscillatorType): void {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(amp, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain);
    gain.connect(music);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private blip(freq: number, dur: number, amp: number, type: OscillatorType): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.4), now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noiseBurst(amp: number, dur: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + dur);
  }

  private noiseBlip(when: number, dur: number): void {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4000;
    gain.gain.setValueAtTime(0.08, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(music);
    src.start(when);
    src.stop(when + dur);
  }
}
