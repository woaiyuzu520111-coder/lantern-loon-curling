// Lantern & Loon Curling Club — match flow and input.
//
// You skip Ember (orange) against the Frost skip. Teams alternate eight
// stones an end; the hammer team throws last. Aim with the mouse, set
// weight and handle turn, deliver, then sweep your stone home. The AI
// searches simulated candidate shots (see ai.js) under the same physics.

import { DIFFICULTIES, RINK, STONES_PER_END, TEAMS } from './config.js';
import {
  anyMoving, distanceToTee, inHouse, makeStone, markOutOfPlay,
  scoreEnd, simulateShot, stepWorld,
} from './physics.js';
import { aiWantsSweep, chooseAiShot } from './ai.js';
import { makeCamera, renderScene, screenToWorld } from './render.js';
import { chime, clack, setMuted, startRumble, stopRumble, sweepSwish, updateRumble } from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const els = {
  emberScore: document.getElementById('ember-score'),
  frostScore: document.getElementById('frost-score'),
  emberPips: document.getElementById('ember-pips'),
  frostPips: document.getElementById('frost-pips'),
  endNum: document.getElementById('end-num'),
  hammer: document.getElementById('hammer-label'),
  banner: document.getElementById('banner'),
  hint: document.getElementById('hint'),
  power: document.getElementById('power'),
  powerReadout: document.getElementById('power-readout'),
  sweepFill: document.getElementById('sweep-fill'),
  throwBtn: document.getElementById('throw-btn'),
  turnLeft: document.getElementById('turn-left'),
  turnRight: document.getElementById('turn-right'),
  viewBtn: document.getElementById('view-btn'),
  soundBtn: document.getElementById('sound-btn'),
  menu: document.getElementById('menu'),
  help: document.getElementById('help'),
  endCard: document.getElementById('end-card'),
  endTitle: document.getElementById('end-title'),
  endDetail: document.getElementById('end-detail'),
  endNext: document.getElementById('end-next'),
};

const state = {
  phase: 'menu', // menu | aiming | ai-wait | sliding | end-done | match-done
  stones: [],
  scores: [0, 0],
  endScores: [],
  end: 1,
  totalEnds: 4,
  hammer: 0,
  thrown: [0, 0],
  difficulty: DIFFICULTIES.league,
  aimAngle: 0,
  turn: 1,
  activeStone: null,
  activeTeam: 0,
  touchedAnother: false,
  snapshot: null,
  sweeping: false,
  sweepHeld: false,
  sweepHeat: 0,
  particles: [],
  preview: null,
  previewKey: '',
  camera: { cx: 33, scale: 70 },
  cameraTargetX: 33,
  houseView: true,
  bannerUntil: 0,
  aiTimer: 0,
  aiIntendedY: 0,
  counting: [],
  time: 0,
  soundOn: true,
};

let viewW = 1280;
let viewH = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fitted = makeCamera(viewW, viewH);
  state.camera.scale = fitted.scale;
}
window.addEventListener('resize', resize);
resize();

function showBanner(text, seconds = 2.6) {
  els.banner.textContent = text;
  els.banner.style.opacity = '1';
  state.bannerUntil = state.time + seconds;
}

function setHint(text) {
  els.hint.innerHTML = text;
}

function currentTeam() {
  const total = state.thrown[0] + state.thrown[1];
  const first = 1 - state.hammer;
  return total % 2 === 0 ? first : state.hammer;
}

function updateScoreboard() {
  els.emberScore.textContent = state.scores[0];
  els.frostScore.textContent = state.scores[1];
  els.endNum.textContent = `${state.end} / ${state.totalEnds}`;
  els.hammer.textContent = `HAMMER: ${TEAMS[state.hammer].name.toUpperCase()}`;
  const pips = (team) => {
    const left = STONES_PER_END - state.thrown[team];
    return '●'.repeat(left) + '○'.repeat(state.thrown[team]);
  };
  els.emberPips.textContent = pips(0);
  els.emberPips.style.color = TEAMS[0].light;
  els.frostPips.textContent = pips(1);
  els.frostPips.style.color = TEAMS[1].light;
}

function powerLabel(speed) {
  if (speed < 2.9) return 'Guard weight';
  if (speed < 3.0) return 'Draw weight — top of the house';
  if (speed < 3.18) return 'Draw weight — to the button';
  if (speed < 3.5) return 'Firm draw / tap-back';
  if (speed < 4.05) return 'Hit weight — take-out';
  return 'Peel weight — clear the front';
}

function refreshPower() {
  els.powerReadout.textContent = `${powerLabel(Number(els.power.value))} · ${Number(els.power.value).toFixed(2)} m/s`;
  state.previewKey = '';
}
els.power.addEventListener('input', refreshPower);
refreshPower();

function setTurn(turn) {
  state.turn = turn;
  els.turnLeft.classList.toggle('active', turn === -1);
  els.turnRight.classList.toggle('active', turn === 1);
  state.previewKey = '';
}
els.turnLeft.addEventListener('click', () => setTurn(-1));
els.turnRight.addEventListener('click', () => setTurn(1));

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.counting = [];
  state.activeStone = null;
  updateScoreboard();
  beginTurn();
}

function beginTurn() {
  const total = state.thrown[0] + state.thrown[1];
  if (total >= STONES_PER_END * 2) {
    finishEnd();
    return;
  }
  state.activeTeam = currentTeam();
  state.previewKey = '';
  updateScoreboard();
  if (state.activeTeam === 0) {
    state.phase = 'aiming';
    state.cameraTargetX = state.houseView ? 33 : 12;
    els.throwBtn.disabled = false;
    const left = STONES_PER_END - state.thrown[0];
    setHint(`Your stone ${STONES_PER_END - left + 1} of ${STONES_PER_END} — aim with the mouse, <b>Space</b> to throw, then hold to sweep`);
  } else {
    state.phase = 'ai-wait';
    state.aiTimer = 1.0;
    els.throwBtn.disabled = true;
    setHint('The Frost skip studies the house…');
  }
}

function deliver(team, angle, speed, turn) {
  state.snapshot = state.stones.map((s) => ({ stone: s, x: s.x, y: s.y, out: s.out }));
  const stone = makeStone(team, RINK.hackX, 0);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.delivered = true;
  state.stones.push(stone);
  state.activeStone = stone;
  state.touchedAnother = false;
  state.sweepHeat = 0;
  state.phase = 'sliding';
  els.throwBtn.disabled = true;
  startRumble();
  if (team === 0) setHint('Hold <b>Space</b> or the mouse to sweep — farther and straighter!');
}

function throwPlayerStone() {
  if (state.phase !== 'aiming') return;
  deliver(0, state.aimAngle, Number(els.power.value), state.turn);
}

els.throwBtn.addEventListener('click', throwPlayerStone);

function guardZone(stone) {
  return stone.x > RINK.farHogX && stone.x < RINK.teeX - RINK.houseRadius && Math.abs(stone.y) < RINK.halfWidth;
}

function settleShot() {
  stopRumble();
  const delivered = state.activeStone;
  const totalThrown = state.thrown[0] + state.thrown[1] + 1;
  // Free-guard rule: for the first five stones, an opponent guard cannot
  // be removed from play. Violation restores the position.
  let violation = false;
  if (totalThrown <= 5 && state.snapshot) {
    for (const snap of state.snapshot) {
      if (snap.stone.team !== state.activeTeam && guardZone({ x: snap.x, y: snap.y }) && snap.stone.out) {
        violation = true;
      }
    }
  }
  if (violation) {
    for (const snap of state.snapshot) {
      snap.stone.x = snap.x; snap.stone.y = snap.y; snap.stone.out = snap.out;
      snap.stone.vx = 0; snap.stone.vy = 0; snap.stone.moving = false;
    }
    delivered.out = true;
    showBanner('Free-guard violation — stones restored');
  } else {
    const removed = markOutOfPlay(state.stones, delivered, state.touchedAnother);
    for (const { stone, reason } of removed) {
      if (stone === delivered) showBanner(`${TEAMS[stone.team].name} stone removed: ${reason}`, 2.2);
    }
  }
  state.thrown[state.activeTeam] += 1;
  state.activeStone = null;
  state.sweeping = false;
  const result = scoreEnd(state.stones);
  state.counting = result.counting;
  updateScoreboard();
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.counting = result.counting;
  state.endScores.push(result);
  if (result.scorer !== null) {
    state.scores[result.scorer] += result.points;
    state.hammer = 1 - result.scorer;
  }
  updateScoreboard();
  const matchOver = state.end >= state.totalEnds && state.scores[0] !== state.scores[1];
  state.phase = matchOver ? 'match-done' : 'end-done';
  const rows = state.endScores.map((r, i) => {
    const ember = r.scorer === 0 ? r.points : 0;
    const frost = r.scorer === 1 ? r.points : 0;
    return `<tr><td>End ${i + 1}</td><td>${ember}</td><td>${frost}</td></tr>`;
  }).join('');
  let headline;
  if (result.scorer === null) headline = 'Blank end — hammer stays put';
  else headline = `${TEAMS[result.scorer].name} scores ${result.points}`;
  if (matchOver) {
    const winner = state.scores[0] > state.scores[1] ? 0 : 1;
    els.endTitle.textContent = winner === 0 ? 'Ember takes the club trophy!' : 'Frost takes this one';
    els.endNext.textContent = 'Play again';
    chime(winner === 0);
  } else if (state.end >= state.totalEnds) {
    els.endTitle.textContent = 'Tied — extra end!';
    els.endNext.textContent = 'Play the extra end';
  } else {
    els.endTitle.textContent = `End ${state.end} complete`;
    els.endNext.textContent = `Start end ${state.end + 1}`;
    chime(result.scorer === 0);
  }
  els.endDetail.innerHTML = `<p><b>${headline}.</b> Hammer next end: <b>${TEAMS[state.hammer].name}</b>.</p>
    <table><tr><th></th><th>Ember</th><th>Frost</th></tr>${rows}
    <tr><td><b>Total</b></td><td><b>${state.scores[0]}</b></td><td><b>${state.scores[1]}</b></td></tr></table>`;
  els.endCard.classList.remove('hidden');
  showBanner(headline, 3.2);
}

els.endNext.addEventListener('click', () => {
  els.endCard.classList.add('hidden');
  if (state.phase === 'match-done') {
    state.scores = [0, 0];
    state.endScores = [];
    state.end = 1;
    state.hammer = 0;
  } else {
    state.end += 1;
    if (state.end > state.totalEnds) state.totalEnds = state.end;
  }
  startEnd();
});

function spawnParticles(x, y, count, colour, spread, life, size) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * spread,
      y: y + (Math.random() - 0.5) * spread,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      colour,
      size,
      alpha: 0.55,
    });
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}

let sweepSoundTimer = 0;
function updateSliding(dt) {
  const stone = state.activeStone;
  if (!stone) return;
  if (state.activeTeam === 0) {
    state.sweeping = state.sweepHeld && stone.moving && stone.x > RINK.nearHogX;
  } else {
    state.sweeping = aiWantsSweep(stone, state.aiIntendedY, state.difficulty);
  }
  if (state.sweeping) {
    state.sweepHeat = Math.min(1, state.sweepHeat + dt * 0.55);
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed > 0.05) {
      const bx = stone.x + (stone.vx / speed) * 0.38;
      const by = stone.y + (stone.vy / speed) * 0.38;
      spawnParticles(bx, by, 3, '#ffffff', 0.5, 0.85, 0.05);
      spawnParticles(bx, by, 1, '#f2b544', 0.34, 0.6, 0.035);
    }
    sweepSoundTimer -= dt;
    if (sweepSoundTimer <= 0) {
      sweepSwish();
      sweepSoundTimer = 0.24;
    }
  } else {
    state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.4);
  }
  els.sweepFill.style.width = `${Math.round(state.sweepHeat * 100)}%`;

  const wasMoving = new Map(state.stones.map((s) => [s, s.moving]));
  // A real draw slides for ~24 seconds; the club plays at 1.9x so a shot
  // resolves in about twelve while the physics stays identical.
  const impacts = stepWorld(state.stones, dt * 1.9, state.sweeping ? stone : null);
  for (const impact of impacts) {
    clack(impact.strength);
    spawnParticles(impact.x, impact.y, 10, '#e0f2fe', 0.3, 0.5, 0.04);
    state.touchedAnother = true;
  }
  for (const s of state.stones) {
    if (s !== stone && s.moving && !wasMoving.get(s)) state.touchedAnother = true;
  }
  // Faint slide trail behind every moving stone.
  for (const s of state.stones) {
    if (s.moving && !s.out && Math.random() < 0.55) {
      spawnParticles(s.x, s.y, 1, '#cfe8f5', 0.16, 1.4, 0.055);
    }
  }
  const speed = Math.hypot(stone.vx, stone.vy);
  updateRumble(speed, state.sweeping);
  state.cameraTargetX = Math.max(11, Math.min(35.5, stone.x + 3.2));
  if (!anyMoving(state.stones)) settleShot();
}

function updatePreview() {
  if (state.phase !== 'aiming') {
    state.preview = null;
    return;
  }
  const key = `${state.aimAngle.toFixed(4)}|${els.power.value}|${state.turn}|${state.stones.length}`;
  if (key === state.previewKey) return;
  state.previewKey = key;
  const sim = simulateShot(state.stones, 0, state.aimAngle, Number(els.power.value), state.turn);
  state.preview = sim.path;
}

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  state.time += dt;

  if (state.phase === 'ai-wait') {
    state.aiTimer -= dt;
    state.cameraTargetX = 33;
    if (state.aiTimer <= 0) {
      const shot = chooseAiShot(state.stones, 1, state.difficulty);
      state.aiIntendedY = Math.sin(shot.angle) * 30;
      showBanner(`Frost calls: ${shot.kind}`, 2.0);
      deliver(1, shot.angle, shot.speed, shot.turn);
    }
  } else if (state.phase === 'sliding') {
    updateSliding(dt);
  } else if (state.phase === 'aiming') {
    state.cameraTargetX = state.houseView ? 33 : 12;
  }

  // Particles drift and fade; life is stored as a 0..1 fraction.
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt / p.maxLife;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  state.camera.cx += (state.cameraTargetX - state.camera.cx) * Math.min(1, dt * 2.6);
  if (state.bannerUntil && state.time > state.bannerUntil) {
    els.banner.style.opacity = '0';
    state.bannerUntil = 0;
  }
  updatePreview();
  renderScene(ctx, {
    width: viewW,
    height: viewH,
    camera: state.camera,
    stones: state.stones,
    particles: state.particles,
    preview: state.preview,
    activeStone: state.activeStone,
    sweeping: state.sweeping,
    time: state.time,
    counting: state.counting,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- input -------------------------------------------------------------
canvas.addEventListener('mousemove', (event) => {
  if (state.phase !== 'aiming') return;
  const world = screenToWorld(state.camera, viewW, viewH, event.clientX, event.clientY);
  const angle = Math.atan2(world.y, Math.max(world.x - RINK.hackX, 4));
  state.aimAngle = Math.max(-0.075, Math.min(0.075, angle));
});
canvas.addEventListener('mousedown', () => { state.sweepHeld = true; });
window.addEventListener('mouseup', () => { state.sweepHeld = false; });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') {
    event.preventDefault();
    if (!event.repeat && state.phase === 'aiming') throwPlayerStone();
    state.sweepHeld = true;
  } else if (key === 'q') setTurn(-1);
  else if (key === 'e') setTurn(1);
  else if (key === 'w' || key === 's') {
    const delta = key === 'w' ? 0.04 : -0.04;
    els.power.value = String(Math.max(2.4, Math.min(4.6, Number(els.power.value) + delta)));
    refreshPower();
  } else if (key === 'a' || key === 'd') {
    state.aimAngle = Math.max(-0.075, Math.min(0.075, state.aimAngle + (key === 'a' ? 0.0016 : -0.0016)));
  } else if (key === 'v') toggleView();
  else if (key === 'm') toggleSound();
  else if (key === 'h') els.help.classList.toggle('hidden');
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') state.sweepHeld = false;
});

function toggleView() {
  state.houseView = !state.houseView;
  els.viewBtn.textContent = state.houseView ? 'House view' : 'Hack view';
}
els.viewBtn.addEventListener('click', toggleView);

function toggleSound() {
  state.soundOn = !state.soundOn;
  setMuted(!state.soundOn);
  els.soundBtn.textContent = state.soundOn ? 'Sound on' : 'Sound off';
}
els.soundBtn.addEventListener('click', toggleSound);
document.getElementById('help-btn').addEventListener('click', () => els.help.classList.remove('hidden'));
document.getElementById('help-close').addEventListener('click', () => els.help.classList.add('hidden'));

// Menu choices.
let chosenDifficulty = 'league';
let chosenEnds = 4;
document.querySelectorAll('#difficulty-row button').forEach((button) => {
  button.addEventListener('click', () => {
    chosenDifficulty = button.dataset.difficulty;
    document.querySelectorAll('#difficulty-row button').forEach((b) => b.classList.toggle('active', b === button));
  });
});
document.querySelectorAll('#ends-row button').forEach((button) => {
  button.addEventListener('click', () => {
    chosenEnds = Number(button.dataset.ends);
    document.querySelectorAll('#ends-row button').forEach((b) => b.classList.toggle('active', b === button));
  });
});
document.getElementById('start-btn').addEventListener('click', () => {
  state.difficulty = DIFFICULTIES[chosenDifficulty];
  state.totalEnds = chosenEnds;
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 0;
  els.menu.classList.add('hidden');
  showBanner('End 1 — Ember holds the hammer', 3);
  startEnd();
});

// ---- screenshot presets (?shot=cover|play|end) --------------------------
// Deterministic mid-end positions so the entry screenshots show the real
// game: house, both teams' stones, a brush trail, end/hammer/score.
function placeStone(team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  stone.delivered = true;
  state.stones.push(stone);
  return stone;
}

function seedBrushTrail(fromX, fromY, toX, toY) {
  for (let i = 0; i < 130; i++) {
    const t = i / 130;
    const bend = Math.sin(t * Math.PI) * 0.35;
    state.particles.push({
      x: fromX + (toX - fromX) * t,
      y: fromY + (toY - fromY) * t + bend * (1 - t),
      vx: 0, vy: 0,
      life: 0.35 + t * 0.65,
      maxLife: 999,
      colour: i % 4 === 0 ? '#f2b544' : '#ffffff',
      size: 0.045 + (i % 5) * 0.008,
      alpha: 0.75,
    });
  }
}

function applyShotPreset(kind) {
  els.menu.classList.add('hidden');
  state.scores = [3, 2];
  state.end = 3;
  state.totalEnds = 4;
  state.hammer = 0;
  state.thrown = [5, 5];
  state.stones = [];
  placeStone(1, RINK.teeX - 2.7, 0.25, 0.4); // Frost guard
  placeStone(0, RINK.teeX - 0.55, 0.42, 1.1);
  placeStone(1, RINK.teeX + 0.35, -0.5, 2.2);
  placeStone(0, RINK.teeX - 0.12, -0.08, 0.2); // shot stone
  placeStone(1, RINK.teeX + 1.05, 0.75, 2.8);
  placeStone(0, RINK.teeX - 1.35, -0.85, 1.7);
  const result = scoreEnd(state.stones);
  state.counting = result.counting;
  state.camera.cx = 34.6;
  state.cameraTargetX = 34.6;
  if (kind === 'cover') {
    state.phase = 'aiming';
    state.activeTeam = 0;
    seedBrushTrail(29.5, 1.15, RINK.teeX - 0.35, 0.1);
    setHint('Your stone 6 of 8 — aim with the mouse, <b>Space</b> to throw, then hold to sweep');
    showBanner('End 3 — Ember lying two, hammer in hand', 60);
  } else if (kind === 'play') {
    const stone = placeStone(0, 33.4, 0.62, 0.9);
    stone.vx = 1.55; stone.vy = -0.05; stone.turn = 1; stone.moving = true;
    state.activeStone = stone;
    state.activeTeam = 0;
    state.phase = 'sliding';
    state.sweeping = true;
    state.sweepHeat = 0.72;
    els.sweepFill.style.width = '72%';
    state.camera.cx = 35.2;
    state.cameraTargetX = 35.2;
    seedBrushTrail(29.8, 1.25, 33.7, 0.68);
    setHint('Sweeping! Hold <b>Space</b> to make it run farther and straighter');
    showBanner('Hard! Hard! — sweeping the draw home', 60);
  } else if (kind === 'end') {
    state.phase = 'end-done';
    state.thrown = [8, 8];
    state.endScores = [
      { scorer: 0, points: 2, counting: [] },
      { scorer: 1, points: 2, counting: [] },
      { scorer: 0, points: 1, counting: [] },
    ];
    state.scores = [3, 2];
    els.endTitle.textContent = 'End 3 complete';
    els.endDetail.innerHTML = `<p><b>Ember scores 1.</b> Hammer next end: <b>Frost</b>.</p>
      <table><tr><th></th><th>Ember</th><th>Frost</th></tr>
      <tr><td>End 1</td><td>2</td><td>0</td></tr>
      <tr><td>End 2</td><td>0</td><td>2</td></tr>
      <tr><td>End 3</td><td>1</td><td>0</td></tr>
      <tr><td><b>Total</b></td><td><b>3</b></td><td><b>2</b></td></tr></table>`;
    els.endNext.textContent = 'Start end 4';
    els.endCard.classList.remove('hidden');
    seedBrushTrail(30.5, 1.0, RINK.teeX - 0.3, 0.05);
    showBanner('Ember scores one — Frost takes the hammer', 60);
  }
  updateScoreboard();
}

const shotKind = new URLSearchParams(window.location.search).get('shot');
if (shotKind) applyShotPreset(shotKind);
updateScoreboard();

// Small handle for automated smoke tests; harmless in normal play.
window.__curling = { state, throwPlayerStone, startEnd, distanceToTee, inHouse };
