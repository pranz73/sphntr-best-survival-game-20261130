// Emberfall Vale — all canvas drawing: the vale, the night darkness with
// holes of lantern light, the HUD, and the title / win / lose screens.
import { CONFIG } from './config.js';
import { isNight, dayProgress } from './game.js';

function lerp(a, b, t) { return a + (b - a) * t; }

// Sky tint over the world, by time of day. Day is bright and warm;
// dusk turns amber, night deep indigo.
function skyColor(frac) {
  const day = CONFIG.dayFraction;
  if (frac < day - 0.08) return { r: 126, g: 200, b: 80, night: 0 };
  if (frac < day) {
    const t = (frac - (day - 0.08)) / 0.08;
    return { r: lerp(126, 232, t), g: lerp(200, 140, t), b: lerp(80, 90, t), night: lerp(0, 0.25, t) };
  }
  if (frac < day + 0.08) {
    const t = (frac - day) / 0.08;
    return { r: lerp(232, 26, t), g: lerp(140, 30, t), b: lerp(90, 74, t), night: lerp(0.25, 0.85, t) };
  }
  return { r: 26, g: 30, b: 74, night: 0.85 };
}

export function drawWorld(ctx, game, cam) {
  const { world, player } = game;
  const frac = dayProgress(game);
  const sky = skyColor(frac);
  const W = CONFIG.canvasWidth;
  const H = CONFIG.canvasHeight;

  // Ground.
  ctx.fillStyle = `rgb(${sky.r},${sky.g},${sky.b})`;
  ctx.fillRect(0, 0, W, H);

  // Soft rolling hills: big translucent blobs, darker towards the edges.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let i = 0; i < 14; i++) {
    const hx = 200 + (i * 173) % CONFIG.worldWidth;
    const hy = 150 + (i * 251) % CONFIG.worldHeight;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 260, 150, (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Decorative grass, flower specks and pebbles.
  for (const d of world.decor) {
    if (d.x < cam.x - 20 || d.x > cam.x + W + 20 || d.y < cam.y - 20 || d.y > cam.y + H + 20) continue;
    if (d.kind === 0) {
      ctx.strokeStyle = 'rgba(30,90,30,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 3, d.y - 7 * d.s);
      ctx.moveTo(d.x + 3, d.y); ctx.lineTo(d.x + 5, d.y - 6 * d.s);
      ctx.stroke();
    } else if (d.kind === 1) {
      ctx.fillStyle = '#ff8fb3';
      ctx.beginPath(); ctx.arc(d.x, d.y, 2.4 * d.s, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(120,120,110,0.7)';
      ctx.beginPath(); ctx.arc(d.x, d.y, 2.6 * d.s, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Beacon clearing: stone circle.
  ctx.strokeStyle = '#cfc8b8';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(world.beacon.x, world.beacon.y, 92, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(210,200,170,0.35)';
  ctx.beginPath(); ctx.arc(world.beacon.x, world.beacon.y, 92, 0, Math.PI * 2); ctx.fill();

  // Everything drawable, sorted by y so nearer things overlap correctly.
  const drawables = [];
  for (const r of world.resources) if (r.hits > 0) drawables.push({ y: r.y, draw: () => drawResource(ctx, r) });
  for (const b of world.buildings) drawables.push({ y: b.y, draw: () => drawBuilding(ctx, b, game) });
  drawables.push({ y: world.beacon.y, draw: () => drawBeacon(ctx, world.beacon, game) });
  for (const e of game.enemies) drawables.push({ y: e.y, draw: () => drawEnemy(ctx, e, game) });
  drawables.push({ y: player.y, draw: () => drawPlayer(ctx, player, game) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  ctx.restore();

  // Night darkness, with warm holes cut out where light burns.
  // The overlay is punched on an offscreen canvas first: punching holes
  // with destination-out on the main canvas would erase the world itself.
  if (sky.night > 0.02) {
    const lights = [];
    const px = player.x - cam.x, py = player.y - cam.y;
    lights.push([px, py, CONFIG.playerLightRadius * 1.4]);
    for (const b of world.buildings) {
      if (b.kind === 'campfire') lights.push([b.x - cam.x, b.y - cam.y, CONFIG.campfireRadius * 1.25]);
      if (b.kind === 'lantern' && b.fuel > 0) lights.push([b.x - cam.x, b.y - cam.y, CONFIG.lanternRadius * 1.25]);
    }
    if (world.beacon.lit) lights.push([world.beacon.x - cam.x, world.beacon.y - cam.y, CONFIG.beaconRadius * 1.3]);
    const nightCanvas = getNightCanvas();
    const nctx = nightCanvas.getContext('2d');
    nctx.clearRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'source-over';
    nctx.fillStyle = `rgba(8,10,38,${sky.night})`;
    nctx.fillRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'destination-out';
    for (const [lx, ly, lr] of lights) {
      const g = nctx.createRadialGradient(lx, ly, lr * 0.15, lx, ly, lr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g;
      nctx.beginPath(); nctx.arc(lx, ly, lr, 0, Math.PI * 2); nctx.fill();
    }
    ctx.drawImage(nightCanvas, 0, 0);
    // Warm glow tint inside the light holes.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [lx, ly, lr] of lights) {
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr * 0.85);
      g.addColorStop(0, 'rgba(255,190,80,0.10)');
      g.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly, lr * 0.85, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // The threat stays visible in the dark: glowing wisp eyes and the
    // brute's ember eyes shine through the night.
    for (const e of game.enemies) {
      const ex = e.x - cam.x, ey = e.y - cam.y;
      if (ex < -40 || ex > W + 40 || ey < -40 || ey > H + 40) continue;
      if (e.kind === 'wisp') {
        ctx.fillStyle = 'rgba(220,160,255,0.9)';
        ctx.beginPath(); ctx.arc(ex - 6, ey - 8, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + 6, ey - 8, 3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,87,34,0.95)';
        ctx.beginPath(); ctx.arc(ex - 10, ey - 8, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + 10, ey - 8, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

let nightCanvas = null;
function getNightCanvas() {
  if (!nightCanvas) {
    nightCanvas = document.createElement('canvas');
    nightCanvas.width = CONFIG.canvasWidth;
    nightCanvas.height = CONFIG.canvasHeight;
  }
  return nightCanvas;
}

function drawResource(ctx, r) {
  const s = r.size;
  const wear = 1 - r.hits / r.maxHits; // shrinks as it is harvested
  if (r.kind === 'tree') {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(r.x - 5 * s, r.y - 6, 10 * s, 22);
    ctx.fillStyle = '#2f7d32';
    ctx.beginPath(); ctx.arc(r.x, r.y - 18 * s, (26 - wear * 8) * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#43a047';
    ctx.beginPath(); ctx.arc(r.x - 8 * s, r.y - 26 * s, 14 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x + 9 * s, r.y - 24 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
  } else if (r.kind === 'rock') {
    ctx.fillStyle = '#8d9aa5';
    ctx.beginPath();
    ctx.moveTo(r.x - 22 * s, r.y + 8); ctx.lineTo(r.x - 12 * s, r.y - 18 * s);
    ctx.lineTo(r.x + 10 * s, r.y - 20 * s); ctx.lineTo(r.x + 22 * s, r.y + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b0bec5';
    ctx.beginPath();
    ctx.moveTo(r.x - 12 * s, r.y - 18 * s); ctx.lineTo(r.x + 10 * s, r.y - 20 * s);
    ctx.lineTo(r.x + 2 * s, r.y - 6 * s); ctx.closePath(); ctx.fill();
  } else if (r.kind === 'bush') {
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath(); ctx.arc(r.x - 10 * s, r.y, 14 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x + 10 * s, r.y, 14 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r.x, r.y - 8 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
    if (r.hits > 0) {
      ctx.fillStyle = '#e53935';
      for (const [ox, oy] of [[-8, -6], [6, -10], [0, 2], [12, 0]]) {
        ctx.beginPath(); ctx.arc(r.x + ox * s, r.y + oy * s, 4 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (r.kind === 'flower') {
    // Sunflower: the daylight crop. Its golden head is the sunshard source.
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(r.x, r.y + 12); ctx.lineTo(r.x, r.y - 14 * s); ctx.stroke();
    ctx.fillStyle = '#fdd835';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(r.x + Math.cos(a) * 13 * s, r.y - 18 * s + Math.sin(a) * 13 * s, 7 * s, 4 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath(); ctx.arc(r.x, r.y - 18 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff176';
    ctx.beginPath(); ctx.arc(r.x - 2 * s, r.y - 20 * s, 2.5 * s, 0, Math.PI * 2); ctx.fill();
  } else if (r.kind === 'crystal') {
    ctx.fillStyle = '#4dd0e1';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y - 30 * s); ctx.lineTo(r.x + 11 * s, r.y - 6 * s);
    ctx.lineTo(r.x, r.y + 6); ctx.lineTo(r.x - 11 * s, r.y - 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b2ebf2';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y - 30 * s); ctx.lineTo(r.x + 11 * s, r.y - 6 * s);
    ctx.lineTo(r.x, r.y - 2); ctx.closePath(); ctx.fill();
  }
}

function drawBuilding(ctx, b, game) {
  if (b.kind === 'campfire') {
    ctx.fillStyle = '#78909c';
    ctx.beginPath(); ctx.arc(b.x - 12, b.y + 6, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x + 12, b.y + 6, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y + 9, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(b.x - 16, b.y + 4); ctx.lineTo(b.x + 16, b.y - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x - 16, b.y - 2); ctx.lineTo(b.x + 16, b.y + 4); ctx.stroke();
    const fl = 10 + Math.sin(game.timeSec * 9 + b.x) * 3;
    ctx.fillStyle = '#ff9800';
    ctx.beginPath(); ctx.arc(b.x, b.y - 8, fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath(); ctx.arc(b.x, b.y - 6, fl * 0.55, 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'wall') {
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(b.x - 26, b.y - 26, 52, 44);
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(b.x - 26, b.y - 12 + i * 14); ctx.lineTo(b.x + 26, b.y - 12 + i * 14); ctx.stroke();
    }
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(b.x - 28, b.y - 30, 56, 6);
  } else if (b.kind === 'lantern') {
    ctx.strokeStyle = '#4e342e';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(b.x, b.y + 10); ctx.lineTo(b.x, b.y - 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x, b.y - 30); ctx.lineTo(b.x + 12, b.y - 30); ctx.stroke();
    if (b.fuel > 0) {
      const glow = 12 + Math.sin(game.timeSec * 7 + b.y) * 2;
      ctx.fillStyle = 'rgba(255,214,90,0.35)';
      ctx.beginPath(); ctx.arc(b.x + 12, b.y - 20, glow + 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(b.x + 12, b.y - 20, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath(); ctx.arc(b.x + 12, b.y - 20, 3.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#616161';
      ctx.beginPath(); ctx.arc(b.x + 12, b.y - 20, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBeacon(ctx, beacon, game) {
  // A stone tripod with a brass bowl; unlit it is cold grey, lit it burns gold.
  ctx.fillStyle = '#90a4ae';
  ctx.beginPath(); ctx.arc(beacon.x - 14, beacon.y + 14, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(beacon.x + 14, beacon.y + 14, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#546e7a';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(beacon.x - 16, beacon.y + 12); ctx.lineTo(beacon.x, beacon.y - 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(beacon.x + 16, beacon.y + 12); ctx.lineTo(beacon.x, beacon.y - 26); ctx.stroke();
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath(); ctx.ellipse(beacon.x, beacon.y - 28, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  if (beacon.lit) {
    const fl = 22 + Math.sin(game.timeSec * 6) * 5;
    ctx.fillStyle = 'rgba(255,200,80,0.4)';
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y - 40, fl + 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9800';
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y - 36, fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffee58';
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y - 34, fl * 0.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#37474f';
    ctx.beginPath(); ctx.ellipse(beacon.x, beacon.y - 30, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEnemy(ctx, e, game) {
  if (e.kind === 'wisp') {
    const bob = Math.sin(e.wobble) * 4;
    ctx.fillStyle = 'rgba(120,60,180,0.55)';
    ctx.beginPath();
    ctx.moveTo(e.x - 16, e.y + 14 + bob);
    ctx.quadraticCurveTo(e.x - 18, e.y - 16 + bob, e.x, e.y - 20 + bob);
    ctx.quadraticCurveTo(e.x + 18, e.y - 16 + bob, e.x + 16, e.y + 14 + bob);
    ctx.quadraticCurveTo(e.x + 8, e.y + 6 + bob, e.x, e.y + 14 + bob);
    ctx.quadraticCurveTo(e.x - 8, e.y + 6 + bob, e.x - 16, e.y + 14 + bob);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(e.x - 6, e.y - 8 + bob, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(e.x + 6, e.y - 8 + bob, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a0033';
    ctx.beginPath(); ctx.arc(e.x - 6, e.y - 8 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(e.x + 6, e.y - 8 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
  } else {
    // Brute: a hulking smoke-beast with ember eyes.
    ctx.fillStyle = 'rgba(40,10,50,0.85)';
    ctx.beginPath(); ctx.arc(e.x, e.y, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a148c';
    ctx.beginPath(); ctx.arc(e.x - 14, e.y - 30, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(e.x + 14, e.y - 30, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5722';
    ctx.beginPath(); ctx.arc(e.x - 10, e.y - 8, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(e.x + 10, e.y - 8, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff5722';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(e.x - 8, e.y + 8); ctx.lineTo(e.x + 8, e.y + 8); ctx.stroke();
    // hp bar
    ctx.fillStyle = '#222';
    ctx.fillRect(e.x - 26, e.y - 52, 52, 6);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(e.x - 26, e.y - 52, 52 * (e.hp / CONFIG.bruteHp), 6);
  }
}

function drawPlayer(ctx, p, game) {
  const bob = p.moving ? Math.sin(game.timeSec * 12) * 2 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak (ember-orange, the keeper of the vale's light).
  ctx.fillStyle = '#ef6c00';
  ctx.beginPath();
  ctx.moveTo(p.x - 14, p.y + 14);
  ctx.quadraticCurveTo(p.x - 16, p.y - 8 + bob, p.x, p.y - 14 + bob);
  ctx.quadraticCurveTo(p.x + 16, p.y - 8 + bob, p.x + 14, p.y + 14);
  ctx.closePath(); ctx.fill();
  // Head + hood.
  ctx.fillStyle = '#ffccbc';
  ctx.beginPath(); ctx.arc(p.x, p.y - 16 + bob, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e65100';
  ctx.beginPath(); ctx.arc(p.x, p.y - 19 + bob, 11, Math.PI, 0); ctx.fill();
  // Lantern in hand: the player's own small light.
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath(); ctx.arc(p.x + 14 * p.face, p.y - 2 + bob, 5, 0, Math.PI * 2); ctx.fill();
  // Swing arc.
  if (p.swingTimer > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 52, -0.9 + p.face * 0.6, 0.9 + p.face * 0.6);
    ctx.stroke();
  }
  // Gather progress ring.
  if (p.gatherTarget && p.gatherTimer > 0) {
    const t = p.gatherTimer / CONFIG.gatherTimeSec;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y - 34, 14, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2); ctx.stroke();
  }
}

// ---------- HUD ----------

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#333';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 4);
}

export function drawHUD(ctx, game) {
  const p = game.player;
  const night = isNight(game);
  const frac = dayProgress(game);
  // Top bar.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, 54);
  bar(ctx, 16, 12, 200, 18, p.health / CONFIG.healthMax, '#e53935', `❤ ${Math.ceil(p.health)}`);
  bar(ctx, 16, 34, 200, 12, p.hunger / CONFIG.hungerMax, '#fb8c00', `🍖 ${Math.ceil(p.hunger)}`);
  // Day / time dial.
  const cx = 640;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${game.day} / 3 — ${night ? '🌙 Night' : '☀️ Day'}`, cx, 24);
  ctx.fillStyle = '#555';
  ctx.fillRect(cx - 130, 34, 260, 8);
  ctx.fillStyle = night ? '#7e57c2' : '#fdd835';
  ctx.fillRect(cx - 130, 34, 260 * frac, 8);
  ctx.fillStyle = '#fff';
  ctx.font = '12px sans-serif';
  ctx.fillText(night ? 'Wisps hunt in the dark — stay in the light!' : 'Gather sunshards while the sun shines!', cx, 52);

  // Inventory strip.
  const inv = game.inv;
  const items = [
    ['🪵', inv.wood, 'wood'], ['🪨', inv.stone, 'stone'],
    ['🫐', inv.berry, 'berry'], ['☀️', inv.sunshard, 'sunshard'],
  ];
  let ix = 952;
  ctx.textAlign = 'left';
  for (const [icon, n, label] of items) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(ix - 6, 8, 76, 38);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${icon} ${n}`, ix, 26);
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#ddd';
    ctx.fillText(label, ix, 40);
    ix += 82;
  }

  // Build menu.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(16, CONFIG.canvasHeight - 64, 560, 48);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  const c = CONFIG.costs;
  ctx.fillText(
    `[1] Campfire ${c.campfire.wood}🪵 ${c.campfire.stone}🪨   [2] Wall ${c.wall.wood}🪵 ${c.wall.stone}🪨   [3] Lantern ${c.lantern.wood}🪵 ${c.lantern.stone}🪨 ${c.lantern.sunshard}☀️`,
    28, CONFIG.canvasHeight - 40);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#ffe082';
  ctx.fillText('WASD move · E gather / light beacon · Space swing · Q eat berry · M mute', 28, CONFIG.canvasHeight - 22);

  // Beacon objective.
  const b = game.world.beacon;
  const bd = Math.hypot(b.x - p.x, b.y - p.y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(CONFIG.canvasWidth - 330, CONFIG.canvasHeight - 64, 314, 48);
  ctx.fillStyle = game.world.beacon.lit ? '#aeea00' : '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(game.world.beacon.lit ? '🔥 BEACON LIT — dawn breaks!' : `🎯 Beacon: ${c.beacon.wood}🪵 ${c.beacon.stone}🪨 ${c.beacon.sunshard}☀️`, CONFIG.canvasWidth - 318, CONFIG.canvasHeight - 40);
  ctx.fillStyle = '#ddd';
  ctx.font = '12px sans-serif';
  ctx.fillText(game.world.beacon.lit ? 'The dawn is coming — you win!'
    : game.day < CONFIG.totalDaysToWin
      ? `Ignites at dawn of day ${CONFIG.totalDaysToWin}`
      : bd < 200 ? 'Stand at the beacon, hold E!' : 'Find the stone circle, hold E.',
    CONFIG.canvasWidth - 318, CONFIG.canvasHeight - 22);

  // Messages.
  ctx.font = '14px sans-serif';
  let my = 70;
  for (const m of game.messages) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(m.text).width + 16;
    ctx.fillRect(16, my, w, 22);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(m.text, 24, my + 15);
    my += 26;
  }

  // Low-health vignette.
  if (p.health < 30) {
    const g = ctx.createRadialGradient(640, 400, 300, 640, 400, 700);
    g.addColorStop(0, 'rgba(200,0,0,0)');
    g.addColorStop(1, `rgba(200,0,0,${0.35 * (1 - p.health / 30)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  }
}

// ---------- Screens ----------

function panel(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10,14,24,0.72)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  ctx.fillStyle = accent;
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 640, 240);
  ctx.fillStyle = '#fff';
  ctx.font = '19px sans-serif';
  let y = 300;
  for (const line of lines) { ctx.fillText(line, 640, y); y += 30; }
}

export function drawTitle(ctx, game) {
  panel(ctx, '☀️ EMBERFALL VALE', [
    'A survival game where daylight is the resource.',
    'By day, gather sunshards from sunflowers and crystals.',
    'By night, shadow wisps hunt you — only lantern light holds them back.',
    '',
    'Chop wood · Mine stone · Pick berries · Build campfires, walls and lanterns',
    'Survive 3 days, then light the beacon at the stone circle to win.',
    '',
    'WASD / arrows — move · E — gather & light · Space — swing · Q — eat berry',
    '1 / 2 / 3 — build campfire / wall / lantern',
    '',
    'Press ENTER to begin',
  ], '#ffd54f');
  ctx.fillStyle = '#ffe082';
  ctx.font = '14px sans-serif';
  ctx.fillText(`Seed ${game.seed} — the same seed always grows the same vale.`, 640, 640);
}

export function drawWin(ctx, game) {
  panel(ctx, '🌅 THE BEACON BURNS', [
    `You survived ${game.day} day${game.day > 1 ? 's' : ''} in Emberfall Vale.`,
    `Gathered ${game.stats.gathered} times · built ${game.stats.built} structures · banished ${game.stats.wispsSlain} wisps.`,
    'Dawn breaks over the vale. The dark is driven back — for now.',
    '',
    'Press ENTER to play again',
  ], '#aeea00');
}

export function drawLose(ctx, game) {
  panel(ctx, '🌑 THE VALE GOES DARK', [
    `You fell to ${game.loseReason || 'the dark'} on day ${game.day}.`,
    `Gathered ${game.stats.gathered} times · built ${game.stats.built} structures · banished ${game.stats.wispsSlain} wisps.`,
    'The sun will rise again. Try another seed — or the same one, wiser.',
    '',
    'Press ENTER to try again',
  ], '#b39ddb');
}
