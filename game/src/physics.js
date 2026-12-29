// Stone physics: sliding friction, curl from handle rotation, sweeping,
// and stone-on-stone collisions. Pure functions where possible so the AI
// can simulate candidate shots with exactly the rules the player faces.

import { RINK } from './config.js';

export const FRICTION = 0.13; // m/s^2, pebbled ice; draw weight ~3.06 m/s
const STOP_SPEED = 0.012;

// Lateral curl acceleration. A rotating stone curls more as it slows:
// the handle turn (+1 clockwise seen from above, -1 counter) bends the
// path sideways, strongest in the last metres of the slide.
export function curlAccel(speed, turn, sweeping) {
  if (!turn || speed <= 0) return 0;
  const grip = Math.min(1, 0.55 / Math.max(speed, 0.2));
  const base = 0.016 * grip;
  return turn * base * (sweeping ? 0.35 : 1);
}

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, turn: 0, angle: Math.random() * Math.PI * 2,
    moving: false, out: false, delivered: false, trail: [],
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

function stepStone(stone, dt, sweeping) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed <= STOP_SPEED) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
    return;
  }
  const friction = FRICTION * (sweeping ? 0.62 : 1);
  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;
  // Curl acts perpendicular to travel, to the right for a clockwise turn.
  const curl = curlAccel(speed, stone.turn, sweeping);
  stone.vx += (-friction * dirX + curl * dirY) * dt;
  stone.vy += (-friction * dirY - curl * dirX) * dt;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.turn * dt * (0.6 + speed * 0.25);
}

// Equal-mass elastic collision with a little energy loss. Returns the
// impact strength (0 when the stones merely touch) for sound and sparks.
function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = RINK.stoneRadius * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const relNormal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (relNormal <= 0) return 0;
  const restitution = 0.92;
  const impulse = ((1 + restitution) / 2) * relNormal;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  // A glancing hit hands some rotation to the struck stone.
  b.turn = Math.max(-1, Math.min(1, b.turn + a.turn * 0.35));
  a.moving = Math.hypot(a.vx, a.vy) > STOP_SPEED;
  b.moving = true;
  return relNormal;
}

// Advance every stone. `sweepingStone` is the delivered stone while its
// team sweeps (or null). Returns collision impacts for audio/particles.
export function stepWorld(stones, dt, sweepingStone = null) {
  const impacts = [];
  const subSteps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / subSteps;
  for (let step = 0; step < subSteps; step++) {
    for (const stone of stones) {
      if (!stone.out && stone.moving) stepStone(stone, h, stone === sweepingStone);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i];
        const b = stones[j];
        if (a.out || b.out) continue;
        if (!a.moving && !b.moving) continue;
        const impact = collide(a, b);
        if (impact > 0.03) impacts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: impact });
      }
    }
  }
  for (const stone of stones) {
    if (stone.out) continue;
    const speed = Math.hypot(stone.vx, stone.vy);
    stone.moving = speed > STOP_SPEED;
    if (!stone.moving) { stone.vx = 0; stone.vy = 0; }
  }
  return impacts;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && s.moving);
}

// A stone is out when it crosses a side line, passes fully beyond the
// back line, or (for the delivered stone, untouched) stops short of the
// far hog line.
export function markOutOfPlay(stones, deliveredStone, touchedAnother) {
  const removed = [];
  for (const stone of stones) {
    if (stone.out || stone.moving) continue;
    let reason = null;
    if (Math.abs(stone.y) > RINK.halfWidth) reason = 'side line';
    else if (stone.x - RINK.stoneRadius > RINK.backLineX) reason = 'through the house';
    else if (stone === deliveredStone && !touchedAnother && stone.x < RINK.farHogX) reason = 'short of the hog line';
    if (reason) {
      stone.out = true;
      removed.push({ stone, reason });
    }
  }
  return removed;
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x - RINK.teeX, stone.y);
}

export function inHouse(stone) {
  return !stone.out && distanceToTee(stone) <= RINK.houseRadius + RINK.stoneRadius;
}

// End scoring: the team owning the stone closest to the tee scores one
// for each of its stones closer than the opponent's best.
export function scoreEnd(stones) {
  const inPlay = stones.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (!inPlay.length) return { scorer: null, points: 0, counting: [] };
  const scorer = inPlay[0].team;
  const counting = [];
  for (const stone of inPlay) {
    if (stone.team !== scorer) break;
    counting.push(stone);
  }
  return { scorer, points: counting.length, counting };
}

// Simulate a delivery without touching the real stones. Used for the
// player's dotted aim preview and for the AI's shot search.
export function simulateShot(stones, team, aimAngle, speed, turn, sweepPlan = null) {
  const sim = cloneStones(stones.filter((s) => !s.out));
  const shot = makeStone(team, RINK.hackX, 0);
  shot.vx = Math.cos(aimAngle) * speed;
  shot.vy = Math.sin(aimAngle) * speed;
  shot.turn = turn;
  shot.moving = true;
  shot.delivered = true;
  sim.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  let touched = false;
  for (let t = 0; t < 40 && anyMoving(sim); t += 1 / 60) {
    const sweeping = sweepPlan ? sweepPlan(t, shot) : false;
    const before = sim.map((s) => s.moving);
    stepWorld(sim, 1 / 60, sweeping ? shot : null);
    if (sim.some((s, i) => s !== shot && s.moving && !before[i])) touched = true;
    if (path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 0.7) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  markOutOfPlay(sim, shot, touched);
  return { stones: sim, shot, path, touched };
}

// How good a resting position is for `team`: house stones count most,
// shot stone is king, guards in front of the house have real value.
export function evaluatePosition(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.scorer === team) value += 3 + result.points * 2.2;
  else if (result.scorer !== null) value -= 3 + result.points * 2.2;
  for (const stone of stones) {
    if (stone.out) continue;
    const sign = stone.team === team ? 1 : -1;
    const dist = distanceToTee(stone);
    if (dist <= RINK.houseRadius + RINK.stoneRadius) {
      value += sign * (1.6 - dist * 0.55);
    } else if (stone.x > RINK.farHogX && stone.x < RINK.teeX - 0.4 && Math.abs(stone.y) < 1.1) {
      value += sign * 0.45; // a guard the other skip must play around
    }
  }
  return value;
}
