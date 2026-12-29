// The opposing skip. It searches real candidate deliveries — draws to
// spots in the house, guards in front of it, and take-outs aimed at the
// stones that matter — simulates each with the same physics the player
// faces, and plays the one that leaves the best position. Difficulty is
// execution error and sweeping judgement, not a different rulebook.

import { RINK } from './config.js';
import { evaluatePosition, FRICTION, inHouse, simulateShot, distanceToTee } from './physics.js';

function aimAt(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

// Speed that carries a stone `distance` metres against friction, with a
// little extra so it arrives with the weight the shot calls for.
function weightFor(distance, extra = 0) {
  return Math.sqrt(2 * FRICTION * Math.max(distance, 1)) + extra;
}

function candidateShots(stones, team) {
  const candidates = [];
  const houseTargets = [
    { x: RINK.teeX, y: 0, kind: 'draw to the button' },
    { x: RINK.teeX - 0.7, y: 0.45, kind: 'draw to the four-foot' },
    { x: RINK.teeX - 0.7, y: -0.45, kind: 'draw to the four-foot' },
    { x: RINK.teeX + 0.8, y: 0.5, kind: 'draw behind cover' },
    { x: RINK.teeX + 0.8, y: -0.5, kind: 'draw behind cover' },
    { x: RINK.teeX - 1.4, y: 0, kind: 'draw to the top of the house' },
  ];
  for (const target of houseTargets) {
    for (const turn of [1, -1]) {
      // Aim off by the expected curl so the stone bends onto the spot.
      const curlAllowance = 0.55 * turn;
      candidates.push({
        kind: target.kind,
        angle: aimAt(RINK.hackX, 0, target.x, target.y + curlAllowance),
        speed: weightFor(target.x - RINK.hackX, 0.02),
        turn,
      });
    }
  }
  // Guards: stop in front of the house, on the centre line or offset.
  for (const guardY of [0, 0.55, -0.55]) {
    for (const turn of [1, -1]) {
      candidates.push({
        kind: 'guard',
        angle: aimAt(RINK.hackX, 0, RINK.teeX - 2.6, guardY + 0.4 * turn),
        speed: weightFor(RINK.teeX - 2.6 - RINK.hackX, -0.05),
        turn,
      });
    }
  }
  // Take-outs and hits: aim through the target stone with hitting weight.
  const targets = stones
    .filter((s) => !s.out && s.team !== team && s.x > RINK.farHogX)
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))
    .slice(0, 4);
  for (const target of targets) {
    for (const turn of [1, -1]) {
      for (const extra of [0.55, 1.0]) {
        candidates.push({
          kind: inHouse(target) ? 'take-out' : 'peel the guard',
          angle: aimAt(RINK.hackX, 0, target.x, target.y + 0.3 * turn),
          speed: weightFor(target.x - RINK.hackX, extra),
          turn,
        });
      }
    }
  }
  // Freeze / tap-back: gentle weight onto an opponent stone in the house.
  for (const target of targets.filter(inHouse).slice(0, 2)) {
    candidates.push({
      kind: 'freeze',
      angle: aimAt(RINK.hackX, 0, target.x - 0.3, target.y + 0.35),
      speed: weightFor(target.x - RINK.hackX, 0.08),
      turn: 1,
    });
  }
  return candidates;
}

export function chooseAiShot(stones, team, difficulty, rng = Math.random) {
  const candidates = candidateShots(stones, team);
  let best = null;
  for (const candidate of candidates) {
    const sim = simulateShot(stones, team, candidate.angle, candidate.speed, candidate.turn);
    // Small preference for keeping the delivered stone in play.
    const value = evaluatePosition(sim.stones, team) + (sim.shot.out ? -0.35 : 0.15);
    if (!best || value > best.value) best = { ...candidate, value };
  }
  // Execution error: the skip calls the right shot and misses by a bit.
  const angle = best.angle + (rng() * 2 - 1) * difficulty.aimError;
  const speed = best.speed * (1 + (rng() * 2 - 1) * difficulty.powerError);
  return { kind: best.kind, angle, speed, turn: best.turn };
}

// While its stone slides, the AI sweeps when the stone looks light or is
// curling off the intended line — the same judgement the player makes.
export function aiWantsSweep(stone, intendedY, difficulty) {
  if (!stone.moving) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  const remaining = RINK.teeX - stone.x;
  const stoppingDistance = (speed * speed) / (2 * FRICTION);
  const looksLight = remaining > 2 && stoppingDistance < remaining - 0.6;
  const drifting = Math.abs(stone.y - intendedY) > 0.5 && remaining > 3;
  return (looksLight || drifting) && Math.random() < difficulty.sweepSkill + 0.25;
}
