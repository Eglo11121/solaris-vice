import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8787);
const WS_ONLY = process.env.WS_ONLY === '1';
const MAX_LEN = 160;
const NAME_MAX = 16;
const RATE_WINDOW = 4000;
const RATE_MAX = 5;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function sanitizeName(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, NAME_MAX);
  return cleaned || 'Rider';
}

function sanitizeChat(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LEN);
}

const players = new Map();
const rates = new Map();
let totalJoined = 0;

function presencePayload() {
  const names = [...players.values()].map((p) => p.name);
  return { t: 'presence', onlineCount: players.size, totalJoined, names };
}

function broadcastPresence() {
  broadcast(presencePayload(), null);
}

function allow(id) {
  const now = Date.now();
  const prev = (rates.get(id) ?? []).filter((t) => t >= now - RATE_WINDOW);
  if (prev.length >= RATE_MAX) {
    rates.set(id, prev);
    return false;
  }
  prev.push(now);
  rates.set(id, prev);
  return true;
}

function snapshot() {
  return [...players.values()].map((p) => ({
    id: p.id,
    name: p.name,
    x: p.x,
    y: p.y,
    z: p.z,
    heading: p.heading,
    vehicle: p.vehicle,
    paint: p.paint,
    speed: p.speed,
  }));
}

function broadcast(obj, except) {
  const data = JSON.stringify(obj);
  for (const p of players.values()) {
    if (p.ws !== except && p.ws.readyState === 1) p.ws.send(data);
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  let path = decodeURIComponent(url.pathname);
  if (path === '/') path = '/index.html';
  const file = normalize(join(DIST, path));
  if (!file.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  const target = existsSync(file) ? file : join(DIST, 'index.html');
  try {
    const body = await readFile(target);
    res.writeHead(200, { 'content-type': MIME[extname(target)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

const server = createServer((req, res) => {
  if (WS_ONLY) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('Solaris Vice websocket');
    return;
  }
  void serveStatic(req, res);
});

const wss = new WebSocketServer({ server, path: '/ws' });
let nextId = 1;

wss.on('connection', (ws) => {
  const id = `p${nextId++}`;
  const player = {
    id,
    name: 'Rider',
    ws,
    x: 78,
    y: 0,
    z: 120,
    heading: -Math.PI / 2,
    vehicle: 'gt-x',
    paint: 0,
    speed: 0,
  };
  players.set(id, player);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.t === 'hello') {
      player.name = sanitizeName(msg.name);
      if (!player.counted) {
        player.counted = true;
        totalJoined += 1;
      }
      const names = [...players.values()].map((p) => p.name);
      ws.send(JSON.stringify({
        t: 'welcome',
        id,
        players: snapshot().filter((p) => p.id !== id),
        onlineCount: players.size,
        totalJoined,
        names,
      }));
      broadcast({ t: 'join', id, name: player.name }, ws);
      broadcast({ t: 'chatmsg', id: 'sys', name: 'Bay', text: `${player.name} joined Solaris Bay`, ts: Date.now() }, null);
      broadcastPresence();
    } else if (msg.t === 'state') {
      player.x = Number(msg.x) || 0;
      player.y = Number(msg.y) || 0;
      player.z = Number(msg.z) || 0;
      player.heading = Number(msg.heading) || 0;
      player.vehicle = String(msg.vehicle || 'gt-x').slice(0, 24);
      player.paint = Number(msg.paint) || 0;
      player.speed = Number(msg.speed) || 0;
    } else if (msg.t === 'chat') {
      if (!allow(id)) return;
      const text = sanitizeChat(msg.text);
      if (!text) return;
      broadcast({ t: 'chatmsg', id, name: player.name, text, ts: Date.now() }, null);
    }
  });

  ws.on('close', () => {
    players.delete(id);
    rates.delete(id);
    broadcast({ t: 'leave', id, name: player.name }, null);
    broadcast({ t: 'chatmsg', id: 'sys', name: 'Bay', text: `${player.name} left the bay`, ts: Date.now() }, null);
    broadcastPresence();
  });
});

setInterval(() => {
  if (!players.size) return;
  const payload = JSON.stringify({ t: 'snap', players: snapshot(), onlineCount: players.size, totalJoined, names: [...players.values()].map((p) => p.name) });
  for (const p of players.values()) {
    if (p.ws.readyState === 1) p.ws.send(payload);
  }
}, 90);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Solaris Vice ${WS_ONLY ? 'ws' : 'server'} on ${PORT}`);
});
