import { describe, expect, it } from 'vitest';
import {
  acceptContract,
  chooseContractKind,
  contractPayout,
  createContract,
  inDriftZone,
  stepCombo,
  tickContract,
} from './missions';

const idle = { driftScore: 0, x: 0, z: 0, speed: 0, busted: false, inZone: false };

describe('Vesper adaptive contracts', () => {
  it('offers evasion under heat, drift after a slide, checkpoints at speed, otherwise a courier', () => {
    expect(chooseContractKind({ heat: 4, speed: 50, driftRecent: 80 })).toBe('evasion');
    expect(chooseContractKind({ heat: 1, speed: 10, driftRecent: 50 })).toBe('drift');
    expect(chooseContractKind({ heat: 0, speed: 40, driftRecent: 0 })).toBe('checkpoint');
    expect(chooseContractKind({ heat: 0, speed: 12, driftRecent: 0 })).toBe('courier');
  });

  it('completes a drift contract and pays a combo multiplier', () => {
    const contract = acceptContract(createContract('drift', 0, 120, -Math.PI / 2, 3));
    expect(contract.waypoints.length).toBe(1);
    tickContract(contract, { ...idle, driftScore: 30, inZone: true, x: contract.waypoints[0].x, z: contract.waypoints[0].z }, 0.05);
    expect(contract.progress).toBeGreaterThan(30);
    tickContract(contract, { ...idle, driftScore: 40 }, 0.05);
    expect(contract.status).toBe('success');
    const base = contractPayout(contract, 0);
    const boosted = contractPayout(contract, 4);
    expect(boosted.cash).toBeGreaterThan(base.cash);
    expect(boosted.multiplier).toBeCloseTo(1.6);
  });

  it('advances neon checkpoints only in order', () => {
    const contract = acceptContract(createContract('checkpoint', 0, 0, 0, 9));
    const later = contract.waypoints[2];
    tickContract(contract, { ...idle, x: later.x, z: later.z, speed: 40 }, 0.05);
    expect(contract.nextWaypoint).toBe(0);
    const first = contract.waypoints[0];
    tickContract(contract, { ...idle, x: first.x, z: first.z, speed: 36 }, 0.05);
    expect(contract.nextWaypoint).toBe(1);
    expect(contract.progress).toBeGreaterThan(1);
  });

  it('runs a courier from pickup to dropoff', () => {
    const contract = acceptContract(createContract('courier', 32, 0, Math.PI / 2, 4));
    expect(contract.waypoints).toHaveLength(2);
    const [pickup, drop] = contract.waypoints;
    tickContract(contract, { ...idle, x: pickup.x, z: pickup.z }, 0.05);
    expect(contract.status).toBe('active');
    tickContract(contract, { ...idle, x: drop.x, z: drop.z }, 0.05);
    expect(contract.status).toBe('success');
  });

  it('pays an evasion bounty if the player stays free and fails a bust', () => {
    const lived = acceptContract(createContract('evasion', 0, 120, 0, 1));
    for (let i = 0; i < 80; i++) tickContract(lived, idle, 0.05);
    expect(lived.progress).toBeGreaterThan(3);
    for (let i = 0; i < 500; i++) tickContract(lived, idle, 0.05);
    expect(lived.status).toBe('success');

    const caught = acceptContract(createContract('evasion', 0, 120, 0, 2));
    tickContract(caught, { ...idle, busted: true }, 0.2);
    expect(caught.status).toBe('failed');
  });

  it('expires a contract that runs out of time', () => {
    const contract = acceptContract(createContract('courier', 0, 0, 0, 6));
    for (let i = 0; i < 900; i++) tickContract(contract, idle, 0.05);
    expect(contract.status).toBe('failed');
  });

  it('grows and cools the combo meter', () => {
    const up = stepCombo(0, 0, { drift: false, nearMiss: true, stunt: false }, 0.016);
    expect(up.combo).toBe(1);
    expect(up.multiplier).toBeGreaterThan(1);
    let state = stepCombo(2, 3, { drift: false, nearMiss: false, stunt: false }, 0.05);
    expect(state.combo).toBeLessThan(2);
    expect(inDriftZone(null, 0, 0)).toBe(false);
  });
});
