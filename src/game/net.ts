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

export interface Presence {
  onlineCount: number;
  totalJoined: number;
  names: string[];
}

type Handler = {
  welcome?: (id: string, players: RemotePlayer[], presence: Presence) => void;
  snap?: (players: RemotePlayer[], presence?: Presence) => void;
  chat?: (line: ChatLine) => void;
  join?: (id: string, name: string) => void;
  leave?: (id: string, name: string) => void;
  presence?: (presence: Presence) => void;
};

const PRODUCTION_WS = 'wss://solaris-vice-production.up.railway.app/ws';

function socketUrl(): string {
  const host = location.hostname;
  if (host === '127.0.0.1' || host === 'localhost') {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${location.host}/ws`;
  }
  if (location.host.includes('solaris-vice') || location.protocol === 'https:') return PRODUCTION_WS;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

function readPresence(msg: Record<string, unknown>): Presence {
  const names = Array.isArray(msg.names) ? msg.names.map((n) => sanitizeName(String(n))) : [];
  return {
    onlineCount: Math.max(0, Number(msg.onlineCount ?? names.length) || 0),
    totalJoined: Math.max(0, Number(msg.totalJoined ?? 0) || 0),
    names,
  };
}

export class NetClient {
  id = '';
  name = 'Rider';
  connected = false;
  onlineCount = 0;
  totalJoined = 0;
  names: string[] = [];
  private ws: WebSocket | null = null;
  private handler: Handler = {};
  private lastSend = 0;

  on(handler: Handler): void {
    this.handler = handler;
  }

  connect(name: string): void {
    this.name = sanitizeName(name);
    try {
      this.ws = new WebSocket(socketUrl());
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
      this.onlineCount = 0;
      this.names = [];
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
        const presence = readPresence(msg);
        this.applyPresence(presence);
        this.handler.welcome?.(this.id, (msg.players as RemotePlayer[]) ?? [], presence);
      } else if (t === 'snap') {
        const presence = msg.onlineCount != null ? readPresence(msg) : undefined;
        if (presence) this.applyPresence(presence);
        this.handler.snap?.((msg.players as RemotePlayer[]) ?? [], presence);
      } else if (t === 'presence') {
        const presence = readPresence(msg);
        this.applyPresence(presence);
        this.handler.presence?.(presence);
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

  private applyPresence(presence: Presence): void {
    this.onlineCount = presence.onlineCount;
    this.totalJoined = presence.totalJoined;
    this.names = presence.names;
  }
}
