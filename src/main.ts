import * as THREE from "three";
import { AudioEngine } from "./audio/audio";
import { FollowCamera } from "./engine/camera";
import { createGfx } from "./engine/gfx";
import { Input } from "./engine/input";
import { createSession, emptyControl } from "./engine/session";
import { createActors } from "./entities/actors";
import { mountHud } from "./ui/hud";
import { createWorld } from "./world/view";
import "./style.css";

const host = document.querySelector<HTMLElement>("#app");
if (!host) throw new Error("Missing #app");

const input = new Input();
input.attach();
const session = createSession(2026);
const camera = new FollowCamera(window.innerWidth / Math.max(1, window.innerHeight));
const gfx = createGfx(host, camera.camera);
const world = createWorld(gfx.scene, session.city, gfx.sun, gfx.hemi, gfx.renderer);
const actors = createActors(gfx.scene, session.snapshot);
const audio = new AudioEngine();
let playing = false;
let muted = false;
let radio = true;

const hud = mountHud(host, () => {
  playing = true;
  audio.start();
  camera.snap(session.snapshot.player.heading);
  hud.setMode("play");
});

const clock = new THREE.Clock();
const frame = (now: number) => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const raw = input.consume();
  if (raw.mute) {
    if (!audio.active) audio.start();
    muted = audio.toggleMute();
    hud.setAudio({ muted, radio });
  }
  if (raw.radio) {
    if (!audio.active) audio.start();
    radio = audio.toggleRadio();
    hud.setAudio({ muted, radio });
  }
  if (raw.inspector && playing) hud.toggleInspector();
  if (raw.help && playing) hud.toggleHelp();

  const lookTarget = session.snapshot.player;
  const cameraYaw = playing ? camera.applyLook(dt, raw, lookTarget) : lookTarget.heading;
  session.update(
    dt,
    {
      ...emptyControl(),
      forward: playing ? raw.forward : 0,
      strafe: playing ? raw.strafe : 0,
      sprint: playing && raw.sprint,
      space: playing && raw.space,
      nitro: playing && raw.nitro,
      enter: playing && raw.enter,
      acceptMission: playing && raw.acceptMission,
      cycleTime: playing && raw.cycleTime,
      cameraYaw,
    },
    { playing },
  );
  if (playing) camera.place(dt, session.snapshot.player);
  else camera.cinematic(now / 1000);

  world.update(now / 1000, session.snapshot);
  actors.update(session.snapshot, dt);
  if (gfx.bloom) gfx.bloom.strength = 0.28 + session.snapshot.sky.night * 0.5 + session.snapshot.sky.golden * 0.08;
  if (playing) {
    audio.update(session.snapshot);
    hud.update(session.snapshot);
  }
  gfx.render();
};

requestAnimationFrame(frame);
