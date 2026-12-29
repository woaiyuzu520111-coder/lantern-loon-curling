// Canvas rendering: a top-down sheet at a lantern-lit northern club.
// The camera frames about sixteen metres of ice and glides with the stone;
// a minimap strip along the bottom always shows the whole sheet.

import { RINK, TEAMS, seededRandom } from './config.js';
import { distanceToTee, inHouse } from './physics.js';

const pebbles = (() => {
  const rng = seededRandom(20261228);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({ x: rng() * RINK.length, y: (rng() * 2 - 1) * RINK.halfWidth, r: 0.008 + rng() * 0.02, a: 0.05 + rng() * 0.12 });
  }
  return dots;
})();

export function makeCamera(width, height) {
  return { cx: RINK.teeX - 3, scale: Math.min(width / 17, height / 7.2) };
}

export function worldToScreen(camera, width, height, x, y) {
  return {
    sx: width / 2 + (x - camera.cx) * camera.scale,
    sy: height / 2 - y * camera.scale,
  };
}

export function screenToWorld(camera, width, height, sx, sy) {
  return {
    x: camera.cx + (sx - width / 2) / camera.scale,
    y: (height / 2 - sy) / camera.scale,
  };
}

function drawBoards(ctx, camera, width, height) {
  const top = worldToScreen(camera, width, height, 0, RINK.halfWidth + 0.55);
  const bottom = worldToScreen(camera, width, height, 0, -RINK.halfWidth - 0.55);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#14213d');
  grad.addColorStop(0.5, '#1d2f52');
  grad.addColorStop(1, '#101a30');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Wooden boards with club signage.
  for (const [y, flip] of [[top.sy - 54, 1], [bottom.sy, -1]]) {
    ctx.fillStyle = '#5b3a22';
    ctx.fillRect(0, y, width, 54);
    ctx.fillStyle = '#6f482a';
    for (let x = 0; x < width; x += 90) ctx.fillRect(x, y + (flip > 0 ? 50 : 0), 88, 4);
    ctx.fillStyle = 'rgba(255,214,150,0.92)';
    ctx.font = '700 21px Georgia, serif';
    ctx.textAlign = 'center';
    const signs = ['LANTERN & LOON CURLING CLUB', 'HOT COCOA · 2', 'EST. 1962', 'GOOD CURLING!'];
    signs.forEach((sign, i) => {
      const sx = ((i * 430 - (camera.cx * camera.scale) % 1720) + 1720) % 1720 - 120;
      ctx.fillText(sign, sx, y + 35);
    });
  }
  // Paper lanterns strung above the boards.
  const rng = seededRandom(77);
  for (let i = 0; i < 26; i++) {
    const lx = ((i * 173 - camera.cx * camera.scale * 0.55) % (width + 200) + width + 200) % (width + 200) - 100;
    const ly = 26 + rng() * 8;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
    glow.addColorStop(0, 'rgba(255,190,90,0.85)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 3 === 0 ? '#e4572e' : i % 3 === 1 ? '#f2b544' : '#e8e3d5';
    ctx.beginPath(); ctx.ellipse(lx, ly, 11, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,20,0.55)';
    ctx.beginPath(); ctx.ellipse(lx, ly, 11, 14, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawIce(ctx, camera, width, height) {
  const left = worldToScreen(camera, width, height, -1, RINK.halfWidth);
  const right = worldToScreen(camera, width, height, RINK.length + 1, -RINK.halfWidth);
  const grad = ctx.createLinearGradient(0, left.sy, 0, right.sy);
  grad.addColorStop(0, '#dceef7');
  grad.addColorStop(0.5, '#f4fbff');
  grad.addColorStop(1, '#d3e7f2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, left.sy, width, right.sy - left.sy);
  // Pebble texture.
  ctx.fillStyle = '#ffffff';
  for (const dot of pebbles) {
    const { sx, sy } = worldToScreen(camera, width, height, dot.x, dot.y);
    if (sx < -4 || sx > width + 4) continue;
    ctx.globalAlpha = dot.a;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, dot.r * camera.scale), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const line = (x, colour, w = 3) => {
    const { sx } = worldToScreen(camera, width, height, x, 0);
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(sx, left.sy); ctx.lineTo(sx, right.sy); ctx.stroke();
  };
  // Side lines and centre line.
  ctx.strokeStyle = 'rgba(40,80,120,0.5)';
  ctx.lineWidth = 2;
  for (const y of [RINK.halfWidth, -RINK.halfWidth]) {
    const { sy } = worldToScreen(camera, width, height, 0, y);
    ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(width, sy); ctx.stroke();
  }
  const centre = worldToScreen(camera, width, height, 0, 0);
  ctx.strokeStyle = 'rgba(40,80,120,0.28)';
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(0, centre.sy); ctx.lineTo(width, centre.sy); ctx.stroke();
  ctx.setLineDash([]);
  line(RINK.nearHogX, '#c0392b', 7);
  line(RINK.farHogX, '#c0392b', 7);
  line(RINK.backLineX, 'rgba(40,80,120,0.75)', 3);
  line(RINK.teeX, 'rgba(40,80,120,0.35)', 2);
  // The hack.
  const hack = worldToScreen(camera, width, height, RINK.hackX, 0);
  ctx.fillStyle = '#334155';
  ctx.fillRect(hack.sx - 4, hack.sy - 26, 8, 52);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(hack.sx - 4, hack.sy - 26, 8, 7);
  ctx.fillRect(hack.sx - 4, hack.sy + 19, 8, 7);
}

function drawHouse(ctx, camera, width, height) {
  const tee = worldToScreen(camera, width, height, RINK.teeX, 0);
  const rings = [
    [RINK.houseRadius, '#2e6fe4'],
    [1.22, '#f8fafc'],
    [0.61, '#d64541'],
    [0.15, '#f8fafc'],
  ];
  for (const [radius, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.arc(tee.sx, tee.sy, radius * camera.scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(30,60,100,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(tee.sx, tee.sy, RINK.houseRadius * camera.scale, 0, Math.PI * 2); ctx.stroke();
  // Tee cross.
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tee.sx - 14, tee.sy); ctx.lineTo(tee.sx + 14, tee.sy);
  ctx.moveTo(tee.sx, tee.sy - 14); ctx.lineTo(tee.sx, tee.sy + 14);
  ctx.stroke();
}

function drawStone(ctx, camera, width, height, stone, highlight) {
  const { sx, sy } = worldToScreen(camera, width, height, stone.x, stone.y);
  const r = RINK.stoneRadius * camera.scale * 1.32; // slight exaggeration so handles read from above
  if (sx < -60 || sx > width + 60) return;
  const team = TEAMS[stone.team];
  // Soft shadow.
  ctx.fillStyle = 'rgba(30,60,90,0.28)';
  ctx.beginPath(); ctx.ellipse(sx + r * 0.16, sy + r * 0.3, r * 1.02, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.15, sx, sy, r);
  body.addColorStop(0, '#f1f5f9');
  body.addColorStop(0.55, '#b8c4cf');
  body.addColorStop(1, '#77879a');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(51,65,85,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Running band speckle.
  ctx.strokeStyle = 'rgba(100,116,139,0.5)';
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.82, 0, Math.PI * 2); ctx.stroke();
  // Coloured top and handle, rotated by the stone's spin.
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(sx, sy, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.dark;
  const hw = r * 0.72;
  const hh = Math.max(4, r * 0.2);
  ctx.beginPath();
  ctx.roundRect(-hw / 2, -hh / 2, hw, hh, hh / 2);
  ctx.fill();
  ctx.fillStyle = team.light;
  ctx.beginPath(); ctx.arc(hw * 0.32, 0, hh * 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = 'rgba(250,204,21,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(sx, sy, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawSweepers(ctx, camera, width, height, stone, sweeping, time) {
  if (!stone || stone.out) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.05) return;
  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;
  for (const side of [1, -1]) {
    const px = stone.x + dirX * 0.55 - dirY * side * 0.42;
    const py = stone.y + dirY * 0.55 + dirX * side * 0.42;
    const { sx, sy } = worldToScreen(camera, width, height, px, py);
    const team = TEAMS[stone.team];
    const bob = Math.sin(time * 10 + side * 2) * (sweeping ? 3.2 : 1.2);
    // Legs in stride.
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy + 6);
    ctx.lineTo(sx - 8 + bob, sy + 24);
    ctx.moveTo(sx, sy + 6);
    ctx.lineTo(sx + 9 - bob, sy + 24);
    ctx.stroke();
    // Team jacket and head.
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.ellipse(sx, sy - 4, 11, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(sx, sy - 24, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath(); ctx.arc(sx, sy - 28, 8, Math.PI, Math.PI * 2); ctx.fill();
    // Broom reaching to the ice in front of the stone.
    const brush = worldToScreen(camera, width, height, stone.x + dirX * 0.34, stone.y + dirY * 0.34);
    const scrub = sweeping ? Math.sin(time * 26 + side) * 9 : 0;
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx + 6, sy - 6);
    ctx.lineTo(brush.sx + scrub, brush.sy + side * 5);
    ctx.stroke();
    ctx.fillStyle = '#f2b544';
    ctx.save();
    ctx.translate(brush.sx + scrub, brush.sy + side * 5);
    ctx.rotate(Math.atan2(dirY, dirX));
    ctx.fillRect(-13, -4, 26, 8);
    ctx.restore();
  }
}

function drawAimPreview(ctx, camera, width, height, preview) {
  if (!preview || preview.length < 2) return;
  ctx.save();
  for (let i = 0; i < preview.length; i++) {
    const { sx, sy } = worldToScreen(camera, width, height, preview[i].x, preview[i].y);
    const fade = 1 - i / preview.length;
    ctx.fillStyle = `rgba(228,87,46,${0.15 + fade * 0.6})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3 + fade * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const end = preview[preview.length - 1];
  const { sx, sy } = worldToScreen(camera, width, height, end.x, end.y);
  ctx.strokeStyle = 'rgba(228,87,46,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(sx, sy, RINK.stoneRadius * camera.scale, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawMinimap(ctx, width, height, stones, camera) {
  const mapW = Math.min(560, width * 0.52);
  const mapH = 44;
  const x0 = width / 2 - mapW / 2;
  const y0 = height - mapH - 12;
  ctx.fillStyle = 'rgba(10,22,40,0.78)';
  ctx.beginPath(); ctx.roundRect(x0 - 8, y0 - 6, mapW + 16, mapH + 12, 10); ctx.fill();
  ctx.fillStyle = '#e8f4fb';
  ctx.beginPath(); ctx.roundRect(x0, y0, mapW, mapH, 6); ctx.fill();
  const mx = (wx) => x0 + (wx / RINK.length) * mapW;
  const my = (wy) => y0 + mapH / 2 - (wy / (RINK.halfWidth * 2)) * mapH;
  // House and hog lines on the strip.
  ctx.fillStyle = '#2e6fe4';
  ctx.beginPath(); ctx.arc(mx(RINK.teeX), my(0), 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(mx(RINK.teeX), my(0), 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d64541';
  ctx.beginPath(); ctx.arc(mx(RINK.teeX), my(0), 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  for (const hx of [RINK.nearHogX, RINK.farHogX]) {
    ctx.beginPath(); ctx.moveTo(mx(hx), y0); ctx.lineTo(mx(hx), y0 + mapH); ctx.stroke();
  }
  // Camera window.
  const viewHalf = (width / 2) / camera.scale;
  ctx.strokeStyle = 'rgba(228,87,46,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(mx(camera.cx - viewHalf), y0 + 2, mx(camera.cx + viewHalf) - mx(camera.cx - viewHalf), mapH - 4);
  for (const stone of stones) {
    if (stone.out) continue;
    ctx.fillStyle = TEAMS[stone.team].handle;
    ctx.beginPath(); ctx.arc(mx(stone.x), my(stone.y), 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function renderScene(ctx, view) {
  const { width, height, camera, stones, particles, preview, activeStone, sweeping, time, counting } = view;
  drawBoards(ctx, camera, width, height);
  drawIce(ctx, camera, width, height);
  drawHouse(ctx, camera, width, height);
  // Brush trails and ice spray.
  for (const particle of particles) {
    const { sx, sy } = worldToScreen(camera, width, height, particle.x, particle.y);
    ctx.globalAlpha = Math.max(0, particle.life) * particle.alpha;
    ctx.fillStyle = particle.colour;
    ctx.beginPath(); ctx.arc(sx, sy, particle.size * camera.scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawAimPreview(ctx, camera, width, height, preview);
  const countingSet = new Set(counting ?? []);
  for (const stone of stones) {
    if (!stone.out) drawStone(ctx, camera, width, height, stone, countingSet.has(stone));
  }
  drawSweepers(ctx, camera, width, height, activeStone, sweeping, time);
  drawMinimap(ctx, width, height, stones, camera);
  // Shot stone marker: a small crown over the current closest stone.
  const inPlay = stones.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (inPlay.length) {
    const shot = inPlay[0];
    const { sx, sy } = worldToScreen(camera, width, height, shot.x, shot.y);
    ctx.fillStyle = TEAMS[shot.team].handle;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT', sx, sy - RINK.stoneRadius * camera.scale - 12);
  }
}
