export interface RawInput {
  forward: number;
  strafe: number;
  sprint: boolean;
  space: boolean;
  nitro: boolean;
  enter: boolean;
  acceptMission: boolean;
  cycleTime: boolean;
  inspector: boolean;
  mute: boolean;
  radio: boolean;
  help: boolean;
  orbitLeft: boolean;
  orbitRight: boolean;
  mouseYaw: number;
}

const BLOCKED = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"]);

export class Input {
  private keys = new Set<string>();
  private edges = new Set<string>();
  private mouse = 0;
  private dragging = false;
  private lastX = 0;

  attach(): void {
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (!this.keys.has(key)) this.edges.add(key);
      this.keys.add(key);
      if (BLOCKED.has(key)) event.preventDefault();
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.dragging = false;
    });
    window.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.button !== 2) return;
      this.dragging = true;
      this.lastX = event.clientX;
    });
    window.addEventListener("pointerup", () => {
      this.dragging = false;
    });
    window.addEventListener("pointermove", (event) => {
      if (!this.dragging) return;
      this.mouse += event.clientX - this.lastX;
      this.lastX = event.clientX;
    });
    window.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  consume(): RawInput {
    const down = (...names: string[]) => names.some((name) => this.keys.has(name));
    const edge = (...names: string[]) => names.some((name) => this.edges.has(name));
    const axis = (pos: string[], neg: string[]) => (down(...pos) ? 1 : 0) - (down(...neg) ? 1 : 0);
    const frame: RawInput = {
      forward: axis(["w", "arrowup"], ["s", "arrowdown"]),
      strafe: axis(["d", "arrowright"], ["a", "arrowleft"]),
      sprint: down("shift"),
      space: down(" "),
      nitro: down("shift"),
      enter: edge("e", "f"),
      acceptMission: edge("g"),
      cycleTime: edge("t"),
      inspector: edge("tab", "i"),
      mute: edge("m"),
      radio: edge("r"),
      help: edge("h"),
      orbitLeft: down("q"),
      orbitRight: down("c"),
      mouseYaw: this.mouse,
    };
    this.mouse = 0;
    this.edges.clear();
    return frame;
  }
}
