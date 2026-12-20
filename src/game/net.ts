const PRODUCTION_WS = 'wss://solaris-vice-production.up.railway.app/ws';

function socketUrl(): string {
  const host = location.hostname;
  const cap = Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);
  if (host === '127.0.0.1' || host === 'localhost' || cap) {
    return PRODUCTION_WS;
  }
  if (location.host.includes('solaris-vice') || location.protocol === 'https:') return PRODUCTION_WS;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

export class PresenceClient {
  connected = false;
  onlineCount = 0;
  private ws: WebSocket | null = null;

  connect(): void {
    try {
      this.ws = new WebSocket(socketUrl());
    } catch {
      this.connected = false;
      return;
    }
    this.ws.addEventListener('open', () => {
      this.connected = true;
      this.ws?.send(JSON.stringify({ t: 'hello', name: 'Trail' }));
    });
    this.ws.addEventListener('close', () => {
      this.connected = false;
      this.onlineCount = 0;
    });
    this.ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as { onlineCount?: number };
        if (typeof msg.onlineCount === 'number') this.onlineCount = msg.onlineCount;
      } catch {
        /* ignore */
      }
    });
  }
}
