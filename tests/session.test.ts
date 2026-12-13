import { describe, expect, it } from "vitest";
import { createSession, emptyControl, type Control } from "../src/engine/session";

function control(patch: Partial<Control> = {}): Control {
  return { ...emptyControl(), cameraYaw: 0, ...patch };
}

describe("session integration", () => {
  it("stays finite through a reckless drive", () => {
    const session = createSession(7);
    session.update(1 / 60, control({ enter: true }), { playing: true });
    expect(session.snapshot.player.onFoot).toBe(false);
    for (let i = 0; i < 240; i += 1) {
      session.update(
        1 / 60,
        control({
          forward: 1,
          strafe: i % 40 < 8 ? 1 : 0,
          nitro: i % 50 < 10,
          space: i % 45 < 6,
        }),
        { playing: true },
      );
    }
    const { player, vehicles, wanted } = session.snapshot;
    expect(Number.isFinite(player.x + player.z + player.speed)).toBe(true);
    for (const car of vehicles) expect(Number.isFinite(car.x + car.z + car.speed)).toBe(true);
    expect(wanted.stars).toBeGreaterThanOrEqual(0);
    expect(wanted.stars).toBeLessThanOrEqual(5);
  });

  it("charges heat once for a theft and not again for the same car", () => {
    const session = createSession(3);
    session.update(1 / 60, control({ enter: true }), { playing: true });
    const first = session.snapshot.wanted.heat;
    expect(session.snapshot.player.onFoot).toBe(false);
    expect(first).toBeGreaterThan(16);
    expect(session.snapshot.director.goal).not.toBe("patrol");
    session.update(1 / 60, control({ enter: true }), { playing: true });
    expect(session.snapshot.player.onFoot).toBe(true);
    const mid = session.snapshot.wanted.heat;
    session.update(1 / 60, control({ enter: true }), { playing: true });
    expect(session.snapshot.player.onFoot).toBe(false);
    expect(session.snapshot.wanted.heat).toBeLessThan(mid + 8);
  });

  it("accepts a contract and notices a speed-demon", () => {
    const session = createSession(11);
    session.update(1 / 60, control({ acceptMission: true, enter: true }), { playing: true });
    expect(session.snapshot.mission?.status).toBe("active");
    expect(session.snapshot.objective.length).toBeGreaterThan(3);
    for (let i = 0; i < 150; i += 1) {
      session.update(1 / 60, control({ forward: 1, nitro: true }), { playing: true });
    }
    expect(session.snapshot.playstyle.speed).toBeGreaterThan(0.25);
    expect(session.snapshot.player.speed).toBeGreaterThan(10);
  });
});
