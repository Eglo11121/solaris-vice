import { WebSocket } from 'ws';

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:4173/ws');
    const inbox = [];
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', name })));
    ws.on('message', (raw) => inbox.push(JSON.parse(String(raw))));
    ws.on('error', reject);
    setTimeout(() => resolve({ ws, inbox }), 250);
  });
}

const a = await client('Nova');
const b = await client('Vesper');
a.ws.send(JSON.stringify({ t: 'chat', text: '<b>hello bay</b>' }));
a.ws.send(JSON.stringify({ t: 'state', x: 10, y: 0, z: 120, heading: 0, vehicle: 'volt-sedan', paint: 1, speed: 12 }));
await new Promise((r) => setTimeout(r, 300));
const chat = b.inbox.find((m) => m.t === 'chatmsg' && m.text.includes('hello bay'));
const snap = b.inbox.find((m) => m.t === 'snap' && m.players?.some((p) => p.vehicle === 'volt-sedan'));
if (!chat) {
  console.error('CHAT_FAIL', b.inbox);
  process.exit(1);
}
if (!chat.text.includes('hello bay')) {
  console.error('CHAT_TEXT_FAIL', chat);
  process.exit(1);
}
if (!snap) {
  console.error('SYNC_FAIL', b.inbox);
  process.exit(1);
}
a.ws.close();
b.ws.close();
console.log('CHAT_E2E_OK', chat.text);
