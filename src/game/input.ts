export interface InputState {
  throttle: number;
  brake: number;
  steer: number;
  boost: boolean;
  fourWdToggle: boolean;
  reset: boolean;
  camera: boolean;
  pause: boolean;
}

export class Input {
  readonly state: InputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    boost: false,
    fourWdToggle: false,
    reset: false,
    camera: false,
    pause: false,
  };

  private keys = new Set<string>();
  private touch = { left: false, right: false, gas: false, brake: false, boost: false };
  fourWd = false;

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    this.bindTouch();
  }

  consumePulses(): void {
    this.state.fourWdToggle = false;
    this.state.reset = false;
    this.state.camera = false;
    this.state.pause = false;
  }

  sample(): InputState {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space') || this.touch.brake;
    this.state.steer = (right ? 1 : 0) - (left ? 1 : 0);
    this.state.throttle = gas ? 1 : 0;
    this.state.brake = brake ? 1 : 0;
    this.state.boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.boost;
    return this.state;
  }

  setTouch( partial: Partial<typeof this.touch>): void {
    Object.assign(this.touch, partial);
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (!down) return;
    if (e.code === 'KeyQ') {
      this.fourWd = !this.fourWd;
      this.state.fourWdToggle = true;
    }
    if (e.code === 'KeyR') this.state.reset = true;
    if (e.code === 'KeyC') this.state.camera = true;
    if (e.code === 'Escape' || e.code === 'KeyP') this.state.pause = true;
  }

  private bindTouch(): void {
    this.root.addEventListener('pointerdown', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-hold]');
      if (!btn) return;
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      this.hold(btn.dataset.hold ?? '', true);
    });
    const end = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-hold]');
      if (!btn) return;
      this.hold(btn.dataset.hold ?? '', false);
    };
    this.root.addEventListener('pointerup', end);
    this.root.addEventListener('pointercancel', end);
  }

  private hold(name: string, on: boolean): void {
    if (name === 'left') this.touch.left = on;
    if (name === 'right') this.touch.right = on;
    if (name === 'gas') this.touch.gas = on;
    if (name === 'brake') this.touch.brake = on;
    if (name === 'boost') this.touch.boost = on;
  }
}
