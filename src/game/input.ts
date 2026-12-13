export class Input {
  readonly down = new Set<string>();
  readonly pressed = new Set<string>();
  dragX = 0;
  dragY = 0;
  wheel = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.down.add(event.code);
      this.pressed.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.down.delete(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    });
    target.addEventListener('pointerdown', (event) => {
      this.dragging = true;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    window.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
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

  held(code: string): boolean {
    return this.down.has(code);
  }

  consume(code: string): boolean {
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
    const throttle = (this.held('KeyW') || this.held('ArrowUp') ? 1 : 0) - (this.held('KeyS') || this.held('ArrowDown') ? 1 : 0);
    const steer = (this.held('KeyD') || this.held('ArrowRight') ? 1 : 0) - (this.held('KeyA') || this.held('ArrowLeft') ? 1 : 0);
    return { throttle, steer };
  }
}
