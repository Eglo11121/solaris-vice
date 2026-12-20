import { sanitizeChat, sanitizeName } from '../sim/chat';

export interface RemotePlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  vehicle: string;
  paint: number;
  speed: number;
}

export interface ChatLine {
  id: string;
  name: string;
  text: string;
  system?: boolean;
  ts: number;
}

type Handler = {
  welcome?: (id: string, players: RemotePlayer[]) => void;
  snap?: (players: RemotePlayer[]) => void;
  chat?: (line: ChatLine) => void;
  join?: (id: string, name: string) => void;
  leave?: (id: string, name: string) => void;
};

export class NetClient {
  id = '';
  name = 'Rider';
  connected = false;
  private ws: WebSocket | null = null;
  private handler: Handler = {};
  private lastSend = 0;

  on(handler: Handler): void {
    this.handler = handler;
  }

  connect(name: string): void {
    this.name = sanitizeName(name);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${location.host}/ws`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.connected = false;
      return;
    }
    this.ws.addEventListener('open', () => {
      this.connected = true;
      this.ws?.send(JSON.stringify({ t: 'hello', name: this.name }));
    });
    this.ws.addEventListener('close', () => {
      this.connected = false;
    });
    this.ws.addEventListener('message', (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const t = msg.t;
      if (t === 'welcome') {
        this.id = String(msg.id ?? '');
        this.handler.welcome?.(this.id, (msg.players as RemotePlayer[]) ?? []);
      } else if (t === 'snap') {
        this.handler.snap?.((msg.players as RemotePlayer[]) ?? []);
      } else if (t === 'chatmsg') {
        this.handler.chat?.({
          id: String(msg.id ?? ''),
          name: sanitizeName(String(msg.name ?? 'Rider')),
          text: sanitizeChat(String(msg.text ?? '')),
          ts: Number(msg.ts ?? Date.now()),
        });
      } else if (t === 'join') {
        this.handler.join?.(String(msg.id ?? ''), sanitizeName(String(msg.name ?? 'Rider')));
      } else if (t === 'leave') {
        this.handler.leave?.(String(msg.id ?? ''), sanitizeName(String(msg.name ?? 'Rider')));
      }
    });
  }

  sendState(state: Omit<RemotePlayer, 'id' | 'name'>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - this.lastSend < 80) return;
    this.lastSend = now;
    this.ws.send(JSON.stringify({ t: 'state', ...state }));
  }

  sendChat(text: string): void {
    const clean = sanitizeChat(text);
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ t: 'chat', text: clean }));
  }

  disconnect(): void {
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }
}
