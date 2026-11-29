import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceToNextShift,
  createInitialSimulation,
  dispatchPlatformNow,
  getNextSegmentForSegment,
  setPlatformArrivalInterval,
  setPlatformDwellDuration,
  stepSimulation,
  togglePlatformBoardingPaused,
  togglePlatformHold,
  toggleSignalInState,
  toggleSwitchInState,
  unlockOrDeployTrainInState,
  upgradeFacilityInState,
} from './railwayNetwork';

test('switch toggling routes west_approach between Platform 1 and upper throat', () => {
  const sim = createInitialSimulation();
  assert.equal(getNextSegmentForSegment('west_approach', sim.switches), 'throat_to_p1');

  toggleSwitchInState(sim, 'S1');
  assert.equal(getNextSegmentForSegment('west_approach', sim.switches), 'throat_upper');

  toggleSwitchInState(sim, 'S2');
  assert.equal(getNextSegmentForSegment('throat_upper', sim.switches), 'throat_north');
});

test('red signal halts approaching train and green signal releases it', () => {
  const sim = createInitialSimulation();
  sim.phase = 'playing';
  const train = sim.trains[0];
  train.segmentId = 'west_approach';
  train.t = 0.65;
  train.haltedByPlayer = false;

  toggleSignalInState(sim, 'R1'); // sets R1 to red
  const sigR1 = sim.signals.find((s) => s.id === 'R1')!;
  assert.equal(sigR1.aspect, 'red');

  for (let i = 0; i < 20; i++) {
    stepSimulation(sim, 0.05);
  }
  assert.equal(train.haltedBySignal, 'R1');
  assert.equal(train.currentSpeed, 0);

  toggleSignalInState(sim, 'R1'); // sets R1 back to green
  stepSimulation(sim, 0.05);
  assert.equal(train.haltedBySignal, null);
  assert.ok(train.currentSpeed > 0);
});

test('platform timetable controls arrival interval, dwell, hold, boarding pause, and dispatch', () => {
  const sim = createInitialSimulation();
  sim.phase = 'playing';
  setPlatformArrivalInterval(sim, 'p1', 12);
  setPlatformDwellDuration(sim, 'p1', 6);
  const p1 = sim.platforms.find((p) => p.id === 'p1')!;
  assert.equal(p1.arrivalIntervalSec, 12);
  assert.equal(p1.dwellDurationSec, 6);

  // Move bullet train into Platform 1 stop zone
  const train = sim.trains[0];
  train.segmentId = 'p1_platform';
  train.t = 0.46;
  train.passengersOnBoard = 4;

  for (let i = 0; i < 10; i++) {
    stepSimulation(sim, 0.05);
  }
  assert.equal(train.boardingPlatform, 'p1');
  assert.equal(p1.currentTrainId, train.id);

  // Pause boarding
  togglePlatformBoardingPaused(sim, 'p1');
  stepSimulation(sim, 0.05);
  assert.equal(p1.boardingPhase, 'held');

  // Resume boarding and enable departure hold
  togglePlatformBoardingPaused(sim, 'p1');
  togglePlatformHold(sim, 'p1');
  for (let i = 0; i < 160; i++) {
    stepSimulation(sim, 0.05);
  }
  // Even after dwell expires, hold keeps train on platform
  assert.equal(train.boardingPlatform, 'p1');
  assert.equal(p1.boardingPhase, 'held');

  // Dispatch immediately releases train
  dispatchPlatformNow(sim, 'p1');
  assert.equal(train.boardingPlatform, null);
  assert.equal(p1.currentTrainId, null);
});

test('train collision decrements safety hearts and triggers defeat at zero', () => {
  const sim = createInitialSimulation();
  sim.phase = 'playing';
  sim.trains[0].segmentId = 'p2_platform';
  sim.trains[0].t = 0.30;
  sim.trains[0].recoveryTimer = 0;
  sim.trains[1].segmentId = 'p2_platform';
  sim.trains[1].t = 0.31;
  sim.trains[1].recoveryTimer = 0;

  const events = stepSimulation(sim, 0.05);
  assert.ok(events.some((e) => e.type === 'collision'));
  assert.equal(sim.safetyHearts, 2);

  // Force remaining two collisions
  sim.safetyHearts = 1;
  sim.trains[0].recoveryTimer = 0;
  sim.trains[1].recoveryTimer = 0;
  sim.trains[1].haltedByPlayer = false;
  sim.trains[0].t = 0.30;
  sim.trains[1].t = 0.31;
  const endEvents = stepSimulation(sim, 0.05);
  assert.ok(endEvents.some((e) => e.type === 'defeat'));
  assert.equal(sim.phase, 'gameover');
  assert.equal(sim.outcome, 'defeat');
});

test('facility upgrade, fleet deployment, and shift progression work deterministically', () => {
  const sim = createInitialSimulation();
  sim.phase = 'playing';
  sim.coins = 600;

  const baseIncome = sim.incomePerSec;
  assert.ok(baseIncome > 0);
  const coinsBefore = sim.coins;
  stepSimulation(sim, 0.05);
  assert.ok(sim.coins > coinsBefore);

  const upgraded = upgradeFacilityInState(sim, 'cafe');
  assert.equal(upgraded, true);
  assert.equal(sim.facilities.find((f) => f.id === 'cafe')?.level, 2);
  assert.ok(sim.incomePerSec > baseIncome);

  const deployed = unlockOrDeployTrainInState(sim, 'train_diesel');
  assert.equal(deployed, true);
  assert.equal(sim.trains.find((t) => t.id === 'train_diesel')?.activeOnTrack, true);

  sim.passengersServed = sim.shiftGoalPassengers;
  const winEvents = stepSimulation(sim, 0.05);
  assert.ok(winEvents.some((e) => e.type === 'victory'));
  assert.equal(sim.phase, 'gameover');
  assert.equal(sim.outcome, 'victory');

  advanceToNextShift(sim);
  assert.equal(sim.shift, 2);
  assert.equal(sim.phase, 'playing');
  assert.equal(sim.safetyHearts, 3);
});
