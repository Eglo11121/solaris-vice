import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const ui = document.querySelector<HTMLElement>('#ui');
const app = document.querySelector<HTMLElement>('#app');
if (!canvas || !ui || !app) throw new Error('Solaris Offroad 4x4 failed to mount');

const shot = new URLSearchParams(location.search).get('shot');
const game = new Game(canvas, ui, app, shot);
game.start();
