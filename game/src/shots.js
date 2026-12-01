// Screenshot staging: ?shot=start|play|end&seed=N arranges a dense,
// colourful scene, then sets window.__shotReady = true once drawn.
import { CONFIG } from './config.js';
import { createGame, startGame, isNight } from './game.js';

function nearestOf(world, kind, x, y) {
  let best = null, bd = 1e9;
  for (const r of world.resources) {
    if (r.kind !== kind || r.hits <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bd) { best = r; bd = d; }
  }
  return best;
}

export function stageShot(game, shot) {
  const p = game.player;
  const w = game.world;
  if (shot === 'start') {
    // Title over a bright midday vale; player in the meadow.
    game.screen = 'title';
    game.timeSec = CONFIG.dayLengthSec * 0.25;
    return;
  }
  startGame(game);
  if (shot === 'play') {
    // Mid-day action: player mid-gather by a sunflower, pockets full,
    // campfire + lantern already built, wisps nowhere — the twist visible
    // in the HUD (sunshards) and the bright world.
    game.timeSec = CONFIG.dayLengthSec * 0.30;
    game.inv = { wood: 14, stone: 9, berry: 6, sunshard: 8 };
    const flower = nearestOf(w, 'flower', p.x, p.y);
    if (flower) { p.x = flower.x - 40; p.y = flower.y + 26; }
    w.buildings.push({ kind: 'campfire', x: p.x - 90, y: p.y + 70, fuel: 0 });
    w.buildings.push({ kind: 'lantern', x: p.x + 110, y: p.y - 60, fuel: 1 });
    w.buildings.push({ kind: 'wall', x: p.x + 60, y: p.y + 90, fuel: 0 });
    const tree = nearestOf(w, 'tree', p.x, p.y);
    if (tree) { p.gatherTarget = tree; p.gatherTimer = CONFIG.gatherTimeSec * 0.6; }
    game.messages.push(
      { text: 'Sunflower dimmed — it regrows at dawn.', t: 0 },
      { text: 'Lantern post raised — its sunshard flame keeps wisps away.', t: 0 },
    );
  } else if (shot === 'end') {
    // Night, beacon lit, lanterns burning, wisps circling the light.
    game.day = 3;
    game.timeSec = CONFIG.dayLengthSec * 0.72;
    game.inv = { wood: 8, stone: 6, berry: 4, sunshard: 3 };
    w.beacon.lit = true;
    game.beaconTimer = 1.2;
    p.x = w.beacon.x - 150;
    p.y = w.beacon.y + 120;
    w.buildings.push({ kind: 'lantern', x: w.beacon.x - 180, y: w.beacon.y - 40, fuel: 1 });
    w.buildings.push({ kind: 'lantern', x: w.beacon.x + 190, y: w.beacon.y + 30, fuel: 1 });
    w.buildings.push({ kind: 'campfire', x: w.beacon.x - 60, y: w.beacon.y + 150, fuel: 0 });
    game.enemies.push(
      { kind: 'wisp', x: w.beacon.x - 320, y: w.beacon.y - 120, hp: 3, touchTimer: 0, wobble: 1 },
      { kind: 'wisp', x: w.beacon.x + 330, y: w.beacon.y - 60, hp: 3, touchTimer: 0, wobble: 3 },
      { kind: 'wisp', x: w.beacon.x + 120, y: w.beacon.y - 300, hp: 3, touchTimer: 0, wobble: 5 },
      { kind: 'brute', x: w.beacon.x + 380, y: w.beacon.y + 160, hp: 14, touchTimer: 0, wobble: 0 },
    );
    game.messages.push(
      { text: 'THE BEACON IS LIT! Its light drives back the dark!', t: 0 },
      { text: 'Night falls — 8 shadow wisps rise! Stay in the light!', t: 0 },
    );
  }
  // Keep the player on screen: camera centres on them in main.js.
}

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  return {
    shot: q.get('shot') || null,
    seed: parseInt(q.get('seed') || String(CONFIG.seedDefault), 10) || CONFIG.seedDefault,
  };
}
