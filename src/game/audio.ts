const TRACKS = [
  { name: 'Bayglass', bpm: 100, root: 110, scale: [0, 3, 7, 10, 12, 15] },
  { name: 'Lumen Drift', bpm: 112, root: 98, scale: [0, 2, 7, 9, 12, 14] },
  { name: 'Vesper Heat', bpm: 122, root: 123.5, scale: [0, 3, 6, 10, 12, 17] },
];

export interface AudioFrame {
  speed: number;
  drift: number;
  chase: boolean;
  wind: boolean;
  playing: boolean;
  wrecked: boolean;
}

/**
 * Procedural radio, chase bed, engine, and siren.
 * Every looping node is owned here so chase audio can be hard-stopped.
 */
export class Soundscape {
  track = 0;
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private chaseBus: GainNode | null = null;
  private sfx: GainNode | null = null;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private screech: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private siren: { a: OscillatorNode; b: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private next = 0;
  private chaseNext = 0;
  private step = 0;
  private chaseStep = 0;
  private noiseBuf: AudioBuffer | null = null;
  private voices: AudioScheduledSourceNode[] = [];
  private hidden = false;
  private chaseLive = false;
  private mounted = false;

  get trackName(): string {
    return TRACKS[this.track].name;
  }

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => this.onVisibility());
      window.addEventListener('pagehide', () => this.suspendAll());
      window.addEventListener('blur', () => this.suspendAll());
      window.addEventListener('focus', () => this.onVisibility());
    }
  }

  resume(): void {
    if (!this.ctx) this.mount();
    if (this.hidden || this.muted) return;
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.applyMaster();
    if (this.muted) this.stopChase(true);
  }

  setMuted(on: boolean): void {
    this.muted = on;
    this.applyMaster();
    if (this.muted) this.stopChase(true);
  }

  nextTrack(): void {
    this.track = (this.track + 1) % TRACKS.length;
    this.step = 0;
  }

  setEngineKind(kind: 'combustion' | 'electric' | 'ufo'): void {
    if (!this.engine) return;
    this.engine.osc.type = kind === 'electric' ? 'sine' : kind === 'ufo' ? 'triangle' : 'sawtooth';
    this.engine.osc2.type = kind === 'ufo' ? 'sine' : 'triangle';
  }

  crash(intensity = 0.5): void {
    this.blip(90 + intensity * 40, 0.12, 0.08, 'triangle');
    this.noiseBurst(0.05 + intensity * 0.05, 0.14);
  }

  explode(): void {
    this.blip(52, 0.35, 0.12, 'sine');
    this.noiseBurst(0.14, 0.38);
    this.stopChase(true);
  }

  nitroWhoosh(): void {
    this.blip(380, 0.16, 0.06, 'triangle');
    this.noiseBurst(0.04, 0.16);
  }

  pickup(): void {
    this.blip(660, 0.12, 0.07, 'sine');
    this.blip(880, 0.16, 0.05, 'triangle');
  }

  missionFanfare(): void {
    this.blip(392, 0.18, 0.07, 'sine');
    this.blip(523, 0.22, 0.06, 'sine');
    this.blip(659, 0.28, 0.05, 'triangle');
  }

  stopChase(immediate = false): void {
    this.chaseLive = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.siren) {
      this.siren.gain.gain.cancelScheduledValues(now);
      if (immediate) this.siren.gain.gain.setValueAtTime(0, now);
      else this.siren.gain.gain.setTargetAtTime(0, now, 0.03);
    }
    if (this.chaseBus) {
      this.chaseBus.gain.cancelScheduledValues(now);
      if (immediate) this.chaseBus.gain.setValueAtTime(0, now);
      else this.chaseBus.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  haltAll(): void {
    this.stopChase(true);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engine?.gain.gain.setValueAtTime(0, now);
    this.screech?.gain.gain.setValueAtTime(0, now);
    this.wind?.gain.gain.setValueAtTime(0, now);
    this.music?.gain.setValueAtTime(0, now);
  }

  update(speed: number, drift: number, sirenOn: boolean, windOn: boolean, dt: number): void;
  update(frame: AudioFrame): void;
  update(speedOrFrame: number | AudioFrame, drift = 0, sirenOn = false, windOn = false, dt = 0): void {
    const frame: AudioFrame =
      typeof speedOrFrame === 'number'
        ? { speed: speedOrFrame, drift, chase: sirenOn, wind: windOn, playing: true, wrecked: false }
        : speedOrFrame;
    void dt;
    if (!this.ctx || !this.master) return;
    if (this.hidden) {
      this.haltAll();
      return;
    }
    const chase = frame.chase && frame.playing && !frame.wrecked && !this.muted;
    if (!chase) this.stopChase(true);
    else this.chaseLive = true;

    const silent = this.muted || !frame.playing || frame.wrecked;
    if (this.engine) {
      const rpm = 52 + Math.abs(frame.speed) * 2.6;
      this.engine.osc.frequency.setTargetAtTime(rpm, this.ctx.currentTime, 0.06);
      this.engine.osc2.frequency.setTargetAtTime(rpm * 0.5, this.ctx.currentTime, 0.06);
      this.engine.filter.frequency.setTargetAtTime(240 + Math.abs(frame.speed) * 12, this.ctx.currentTime, 0.08);
      const level = silent ? 0 : Math.min(0.035, 0.008 + Math.abs(frame.speed) / 1400);
      this.engine.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
    }
    if (this.screech) {
      const g = silent ? 0 : frame.drift > 0.4 ? Math.min(0.045, frame.drift * 0.04) : 0;
      this.screech.gain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.05);
    }
    if (this.wind) {
      this.wind.gain.gain.setTargetAtTime(frame.wind && !silent ? 0.025 : 0, this.ctx.currentTime, 0.08);
    }
    if (this.siren) {
      const now = this.ctx.currentTime;
      if (!chase) {
        this.siren.gain.gain.cancelScheduledValues(now);
        this.siren.gain.gain.setValueAtTime(0, now);
      } else {
        this.siren.gain.gain.setTargetAtTime(0.028, now, 0.05);
        const wob = 0.5 + 0.5 * Math.sin(now * 6.2);
        this.siren.a.frequency.setTargetAtTime(620 + wob * 90, now, 0.03);
        this.siren.b.frequency.setTargetAtTime(780 + (1 - wob) * 70, now, 0.03);
      }
    }
    if (this.music) {
      const radio = silent || this.chaseLive ? 0.045 : 0.07;
      this.music.gain.setTargetAtTime(this.muted || this.hidden ? 0 : radio, this.ctx.currentTime, 0.08);
    }
    if (this.chaseBus) {
      this.chaseBus.gain.setTargetAtTime(chase ? 0.08 : 0, this.ctx.currentTime, chase ? 0.06 : 0.02);
    }
    if (!this.muted && !this.hidden && frame.playing && !frame.wrecked) {
      this.scheduleRadio();
      if (chase) this.scheduleChase();
    }
  }

  private applyMaster(): void {
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted || this.hidden ? 0 : 0.85, now, 0.02);
  }

  private onVisibility(): void {
    this.hidden = typeof document !== 'undefined' && document.hidden;
    if (this.hidden) this.suspendAll();
    else if (!this.muted) this.resume();
  }

  private suspendAll(): void {
    this.hidden = true;
    this.haltAll();
    this.applyMaster();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  private mount(): void {
    if (this.mounted) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.85;
    master.connect(ctx.destination);
    this.master = master;
    const music = ctx.createGain();
    music.gain.value = 0.07;
    music.connect(master);
    this.music = music;
    const chaseBus = ctx.createGain();
    chaseBus.gain.value = 0;
    chaseBus.connect(master);
    this.chaseBus = chaseBus;
    const sfx = ctx.createGain();
    sfx.gain.value = 0.9;
    sfx.connect(master);
    this.sfx = sfx;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.7;
    const eg = ctx.createGain();
    eg.gain.value = 0;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(eg);
    eg.connect(sfx);
    osc.start();
    osc2.start();
    this.engine = { osc, osc2, gain: eg, filter };
    this.voices.push(osc, osc2);

    const noise = this.noiseBuffer();
    this.noiseBuf = noise;
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noise;
    screechSrc.loop = true;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 0.8;
    screechSrc.connect(bp);
    bp.connect(sg);
    sg.connect(sfx);
    screechSrc.start();
    this.screech = { src: screechSrc, gain: sg };
    this.voices.push(screechSrc);

    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = 'sine';
    b.type = 'triangle';
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 1.6;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1400;
    a.connect(sirenFilter);
    b.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(sfx);
    a.start();
    b.start();
    lfo.start();
    this.siren = { a, b, lfo, gain: sirenGain };
    this.voices.push(a, b, lfo);

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noise;
    windSrc.loop = true;
    const wg = ctx.createGain();
    wg.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    windSrc.connect(lp);
    lp.connect(wg);
    wg.connect(sfx);
    windSrc.start();
    this.wind = { src: windSrc, gain: wg };
    this.voices.push(windSrc);

    this.next = ctx.currentTime + 0.05;
    this.chaseNext = ctx.currentTime + 0.05;
    this.mounted = true;
  }

  private noiseBuffer(): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private scheduleRadio(): void {
    const ctx = this.ctx;
    const music = this.music;
    if (!ctx || !music) return;
    const spec = TRACKS[this.track];
    const eighth = 60 / spec.bpm / 2;
    while (this.next < ctx.currentTime + 0.22) {
      const step = this.step++;
      if (step % 4 === 0) this.tone(spec.root / 2, this.next, eighth * 1.5, 0.22, 'sine', music);
      const degree = spec.scale[step % spec.scale.length];
      const freq = spec.root * Math.pow(2, degree / 12) * (step % 8 > 5 ? 2 : 1);
      this.tone(freq, this.next, eighth * 0.65, 0.08, 'triangle', music);
      if (step % 2 === 0) this.noiseBlip(this.next, 0.025, music);
      this.next += eighth;
    }
  }

  private scheduleChase(): void {
    const ctx = this.ctx;
    const bus = this.chaseBus;
    if (!ctx || !bus || !this.chaseLive) return;
    const eighth = 60 / 132 / 2;
    while (this.chaseNext < ctx.currentTime + 0.22) {
      const step = this.chaseStep++;
      this.tone(82, this.chaseNext, eighth * 0.9, 0.2, 'sine', bus);
      if (step % 2 === 0) this.tone(164 + (step % 8) * 6, this.chaseNext, eighth * 0.4, 0.07, 'triangle', bus);
      if (step % 4 === 0) this.noiseBlip(this.chaseNext, 0.04, bus);
      this.chaseNext += eighth;
    }
  }

  private tone(freq: number, when: number, dur: number, amp: number, type: OscillatorType, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.03);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private blip(freq: number, dur: number, amp: number, type: OscillatorType): void {
    if (!this.ctx || !this.sfx || this.muted || this.hidden) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.5), now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfx);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private noiseBurst(amp: number, dur: number): void {
    if (!this.ctx || !this.sfx || !this.noiseBuf || this.muted || this.hidden) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(gain);
    gain.connect(this.sfx);
    src.start(now);
    src.stop(now + dur);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
  }

  private noiseBlip(when: number, dur: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4200;
    gain.gain.setValueAtTime(0.035, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(when);
    src.stop(when + dur);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }
}
