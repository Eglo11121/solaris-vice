const GAME_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

export class Input {
  readonly down = new Set<string>();
  readonly pressed = new Set<string>();
  dragX = 0;
  dragY = 0;
  wheel = 0;
  typing = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private virtual = new Set<string>();

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', (event) => {
      if (this.typing) return;
      if (event.repeat) return;
      this.down.add(event.code);
      this.pressed.add(event.code);
      if (GAME_CODES.has(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.down.delete(event.code);
      if (GAME_CODES.has(event.code) && !this.typing) event.preventDefault();
    });
    window.addEventListener('blur', () => this.releaseAll());
    target.addEventListener('pointerdown', (event) => {
      if (this.typing) return;
      this.dragging = true;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    window.addEventListener('pointermove', (event) => {
      if (!this.dragging || this.typing) return;
      this.dragX += event.clientX - this.lastX;
      this.dragY += event.clientY - this.lastY;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
    });
    target.addEventListener(
      'wheel',
      (event) => {
        this.wheel += Math.sign(event.deltaY);
        event.preventDefault();
      },
      { passive: false },
    );
  }

  setTyping(on: boolean): void {
    this.typing = on;
    if (on) this.releaseAll();
  }

  holdVirtual(code: string, held: boolean): void {
    if (held) {
      if (!this.virtual.has(code)) this.pressed.add(code);
      this.virtual.add(code);
      this.down.add(code);
    } else {
      this.virtual.delete(code);
      this.down.delete(code);
    }
  }

  releaseAll(): void {
    this.down.clear();
    this.virtual.clear();
    this.dragging = false;
  }

  held(code: string): boolean {
    if (this.typing) return false;
    return this.down.has(code);
  }

  consume(code: string): boolean {
    if (this.typing && code !== 'Escape') return false;
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  endFrame(): void {
    this.pressed.clear();
    this.dragX = 0;
    this.dragY = 0;
    this.wheel = 0;
  }

  axis(): { throttle: number; steer: number } {
    if (this.typing) return { throttle: 0, steer: 0 };
    const throttle = (this.held('KeyW') || this.held('ArrowUp') ? 1 : 0) - (this.held('KeyS') || this.held('ArrowDown') ? 1 : 0);
    const steer = (this.held('KeyD') || this.held('ArrowRight') ? 1 : 0) - (this.held('KeyA') || this.held('ArrowLeft') ? 1 : 0);
    return { throttle, steer };
  }

  climb(): number {
    if (this.typing) return 0;
    const up = this.held('Space') ? 1 : 0;
    const down = this.held('ControlLeft') || this.held('ControlRight') ? 1 : 0;
    return up - down;
  }
}
