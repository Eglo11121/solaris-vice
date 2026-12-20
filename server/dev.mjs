import { spawn } from 'node:child_process';

const vite = spawn('npx', ['vite'], { stdio: 'inherit', shell: true });
const game = spawn('node', ['server/index.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '8787', WS_ONLY: '1' },
});

function shutdown() {
  vite.kill('SIGTERM');
  game.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
