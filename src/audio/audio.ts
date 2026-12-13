import type { Snapshot } from "../engine/session";

/**
 * Procedural synthwave radio and gameplay SFX. Nothing is fetched.
 * The context is created on the first gesture (the Play button).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screech: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;
  private sirenA: OscillatorNode | null = null;
  private sirenB: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private step = 0;
  private nextTime = 0;
  private started = false;
  muted = false;
  radioOn = true;
  private lastSfx = -1;

  get active(): boolean {
    return this.started;
  }

  start(): void {
    if (this.started) {
      if (this.ctx?.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = 0.22;
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);

    const seconds = 2;
    this.noise = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 240;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfx);
    this.engineOsc.start();

    this.screech = ctx.createBufferSource();
    this.screech.buffer = this.noise;
    this.screech.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1400;
    band.Q.value = 0.7;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    this.screech.connect(band);
    band.connect(this.screechGain);
    this.screechGain.connect(this.sfx);
    this.screech.start();

    this.sirenA = ctx.createOscillator();
    this.sirenB = ctx.createOscillator();
    this.sirenA.type = "sawtooth";
    this.sirenB.type = "square";
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = "lowpass";
    sirenFilter.frequency.value = 1800;
    this.sirenA.connect(sirenFilter);
    this.sirenB.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.sfx);
    this.sirenA.start();
    this.sirenB.start();

    this.nextTime = ctx.currentTime + 0.05;
    this.started = true;
    if (ctx.state === "suspended") void ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  toggleRadio(): boolean {
    this.radioOn = !this.radioOn;
    if (this.music && this.ctx) this.music.gain.setTargetAtTime(this.radioOn ? 0.22 : 0, this.ctx.currentTime, 0.08);
    return this.radioOn;
  }

  update(snap: Snapshot): void {
    if (!this.ctx || !this.engineOsc || !this.engineFilter || !this.engineGain || !this.screechGain || !this.sirenA || !this.sirenB || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    const driving = !snap.player.onFoot;
    const speed = snap.player.speed;
    const throttle = driving ? Math.max(0.15, Math.min(1, speed / 28)) : 0;
    this.engineOsc.frequency.setTargetAtTime(42 + speed * 2.4 + (driving ? 18 : 0), now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(180 + speed * 16 + throttle * 420, now, 0.08);
    this.engineGain.gain.setTargetAtTime(driving ? 0.08 + throttle * 0.12 : 0, now, 0.05);
    this.screechGain.gain.setTargetAtTime(driving && snap.player.speed > 8 ? Math.min(0.25, (vehiclesSkid(snap)) * 0.35) : 0, now, 0.05);

    const siren = snap.wanted.stars > 0;
    const nearest = nearestSiren(snap);
    const dist = Math.max(8, nearest);
    const sirenLevel = siren ? Math.min(0.18, 18 / dist) : 0;
    this.sirenGain.gain.setTargetAtTime(sirenLevel, now, 0.1);
    const wobble = (Math.sin(now * 7.5) + 1) / 2;
    this.sirenA.frequency.setTargetAtTime(640 + wobble * 260, now, 0.04);
    this.sirenB.frequency.setTargetAtTime(820 + (1 - wobble) * 300, now, 0.04);

    if (snap.sfx.nonce !== this.lastSfx) {
      this.lastSfx = snap.sfx.nonce;
      if (snap.sfx.name === "crash") this.burst(0.4, 180);
      if (snap.sfx.name === "theft") this.chime([523, 659, 784]);
      if (snap.sfx.name === "chime") this.chime([392, 494, 587, 784]);
      if (snap.sfx.name === "fail") this.chime([311, 247, 196]);
    }

    if (!this.radioOn || !this.music) return;
    while (this.nextTime < now + 0.25) {
      this.scheduleStep(this.step, this.nextTime);
      this.step = (this.step + 1) % 32;
      this.nextTime += 60 / 102 / 4;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.music) return;
    const scale = [0, 3, 7, 10, 12, 15];
    const bass = [0, 0, 10, 0, 7, 3, 0, 12];
    if (step % 2 === 0) this.tone(time, midi(36 + bass[(step / 2) % bass.length]), 0.18, "sawtooth", 0.2, this.music);
    const arp = scale[step % scale.length];
    this.tone(time, midi(72 + arp), 0.12, "square", 0.045, this.music);
    if (step % 8 === 0) this.kick(time);
    if (step % 8 === 4) this.noiseHit(time, 0.12, 0.16, 1800);
    if (step % 2 === 1) this.noiseHit(time, 0.03, 0.04, 7000);
    if (step % 16 === 0) {
      this.tone(time, midi(60), 1.2, "sine", 0.04, this.music);
      this.tone(time, midi(67), 1.2, "sine", 0.03, this.music);
    }
  }

  private tone(time: number, freq: number, dur: number, type: OscillatorType, gain: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), time + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(amp);
    amp.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
    osc.onended = () => {
      osc.disconnect();
      amp.disconnect();
    };
  }

  private kick(time: number): void {
    if (!this.ctx || !this.sfx) return;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.12);
    amp.gain.setValueAtTime(0.34, time);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(amp);
    amp.connect(this.sfx);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private noiseHit(time: number, dur: number, gain: number, freq: number): void {
    if (!this.ctx || !this.noise || !this.music) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = freq;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, time);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.music);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private burst(dur: number, freq: number): void {
    if (!this.ctx || !this.noise || !this.sfx) return;
    const time = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(freq, time);
    filter.frequency.exponentialRampToValueAtTime(80, time + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.45, time);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.sfx);
    src.start(time);
    src.stop(time + dur + 0.05);
  }

  private chime(freqs: number[]): void {
    if (!this.ctx || !this.sfx) return;
    const t0 = this.ctx.currentTime;
    freqs.forEach((freq, index) => this.tone(t0 + index * 0.09, freq, 0.28, "sine", 0.12, this.sfx!));
  }
}

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function vehiclesSkid(snap: Snapshot): number {
  const car = snap.vehicles.find((item) => item.occupied);
  return car?.skid ?? 0;
}

function nearestSiren(snap: Snapshot): number {
  let best = 999;
  for (const car of snap.vehicles) {
    if (!car.siren || !car.active) continue;
    best = Math.min(best, Math.hypot(car.x - snap.player.x, car.z - snap.player.z));
  }
  return best;
}
