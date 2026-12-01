// Emberfall Vale — game state and update logic.
// Twist: daylight is the resource. Sunshards are gathered from sunflowers
// and crystals by day; at night shadow wisps hunt you and only lantern
// light (burning sunshards) holds them back.
import { CONFIG } from './config.js';
import { createWorld, regrowAtDawn, nearestResource, nearestBuilding } from './world.js';
import { sfx, unlockAudio, toggleMute } from './audio.js';

export function createGame(seed) {
  const world = createWorld(seed);
  return {
    seed,
    world,
    screen: 'title', // title | play | win | lose
    timeSec: 0,      // seconds into the current day
    day: 1,
    player: {
      x: world.spawn.x, y: world.spawn.y,
      vx: 0, vy: 0, face: 1,
      health: CONFIG.healthMax,
      hunger: CONFIG.hungerMax,
      swingTimer: 0, swingCooldown: 0, gatherTimer: 0, gatherTarget: null,
    },
    inv: { wood: 0, stone: 0, berry: 0, sunshard: 0 },
    enemies: [],     // {kind:'wisp'|'brute', x, y, hp, touchTimer, wobble}
    spawnedTonight: 0,
    bruteSpawned: false,
    messages: [],    // {text, t} floating log, newest last
    beaconTimer: 0,  // counts up once the beacon is lit
    muted: false,
    stats: { gathered: 0, built: 0, wispsSlain: 0 },
  };
}

export function isNight(game) {
  const dayFrac = game.timeSec / CONFIG.dayLengthSec;
  return dayFrac >= CONFIG.dayFraction;
}

export function dayProgress(game) {
  return game.timeSec / CONFIG.dayLengthSec;
}

export function addMessage(game, text) {
  const last = game.messages[game.messages.length - 1];
  if (last && last.text === text) return; // never spam the same line twice
  game.messages.push({ text, t: 0 });
  if (game.messages.length > 5) game.messages.shift();
}

function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}
function pay(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

function lightRadiusAt(game, x, y) {
  // Strongest light covering a point: campfire, lantern, beacon, player.
  let r = 0;
  for (const b of game.world.buildings) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (b.kind === 'campfire' && d < CONFIG.campfireRadius) r = Math.max(r, CONFIG.campfireRadius - d);
    if (b.kind === 'lantern' && b.fuel > 0 && d < CONFIG.lanternRadius) r = Math.max(r, CONFIG.lanternRadius - d);
  }
  if (game.world.beacon.lit) {
    const d = Math.hypot(game.world.beacon.x - x, game.world.beacon.y - y);
    if (d < CONFIG.beaconRadius) r = Math.max(r, CONFIG.beaconRadius - d);
  }
  const dp = Math.hypot(game.player.x - x, game.player.y - y);
  if (dp < CONFIG.playerLightRadius) r = Math.max(r, CONFIG.playerLightRadius - dp);
  return r;
}

function spawnWisps(game, count) {
  const p = game.player;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + game.day;
    const dist = 520 + (i % 3) * 90;
    game.enemies.push({
      kind: 'wisp',
      x: p.x + Math.cos(ang) * dist,
      y: p.y + Math.sin(ang) * dist,
      hp: CONFIG.wispHp, touchTimer: 0, wobble: Math.random() * 6,
    });
  }
}

function tryGather(game, dt) {
  const p = game.player;
  const bd = Math.hypot(game.world.beacon.x - p.x, game.world.beacon.y - p.y);
  const beaconTarget = bd < CONFIG.gatherRange ? game.world.beacon : null;
  const target = nearestResource(game.world, p.x, p.y, CONFIG.gatherRange)
    || nearestBuilding(game.world, p.x, p.y, CONFIG.gatherRange)
    || beaconTarget;
  if (!target) { p.gatherTimer = 0; p.gatherTarget = null; return; }
  if (p.gatherTarget !== target) { p.gatherTimer = 0; p.gatherTarget = target; }
  p.gatherTimer += dt;
  if (p.gatherTimer < CONFIG.gatherTimeSec) return;
  p.gatherTimer = 0;

  if (target.kind === 'lantern') {
    if (target.fuel <= 0 && game.inv.sunshard >= 1) {
      game.inv.sunshard -= 1;
      target.fuel = CONFIG.lanternFuelMax;
      addMessage(game, 'Lantern refuelled with a sunshard — it burns bright.');
      sfx.shard();
    } else if (target.fuel > 0) {
      addMessage(game, 'This lantern is already burning.');
    } else {
      addMessage(game, 'Lantern is dark — it needs a sunshard.');
      sfx.denied();
    }
    return;
  }
  if (target.kind === 'beacon') {
    lightBeacon(game);
    return;
  }
  if (target.kind === 'campfire' || target.kind === 'wall') {
    addMessage(game, 'Already built. It stands guard for you.');
    return;
  }
  // Resource node.
  target.hits -= 1;
  game.stats.gathered += 1;
  const y = CONFIG.yields;
  if (target.kind === 'tree') { game.inv.wood += y.treeWood; sfx.chop(); }
  if (target.kind === 'rock') { game.inv.stone += y.rockStone; sfx.chop(); }
  if (target.kind === 'bush') { game.inv.berry += y.bushBerry; sfx.pickup(); }
  if (target.kind === 'flower') { game.inv.sunshard += y.flowerSunshard; sfx.shard(); }
  if (target.kind === 'crystal') { game.inv.sunshard += y.crystalSunshard; sfx.shard(); }
  if (target.hits <= 0) {
    const names = { tree: 'The tree falls — wood gathered.', rock: 'The rock breaks apart.', bush: 'Berries picked clean — it regrows at dawn.', flower: 'Sunflower dimmed — it regrows at dawn.', crystal: 'The crystal shatters into sunshards.' };
    addMessage(game, names[target.kind]);
  }
}

function lightBeacon(game) {
  const cost = CONFIG.costs.beacon;
  if (game.world.beacon.lit) return;
  if (game.day < CONFIG.totalDaysToWin) {
    addMessage(game, `The beacon sleeps — it only wakes at the dawn of day ${CONFIG.totalDaysToWin}. Survive until then!`);
    sfx.denied();
    return;
  }
  if (!canAfford(game.inv, cost)) {
    addMessage(game, `Beacon needs ${cost.wood} wood, ${cost.stone} stone, ${cost.sunshard} sunshards.`);
    sfx.denied();
    return;
  }
  pay(game.inv, cost);
  game.world.beacon.lit = true;
  game.beaconTimer = 0;
  sfx.beacon();
  addMessage(game, 'THE BEACON IS LIT! Its light drives back the dark!');
}

function tryBuild(game, kind) {
  const cost = CONFIG.costs[kind];
  if (!canAfford(game.inv, cost)) {
    const need = Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ');
    addMessage(game, `Need ${need} to build a ${kind}.`);
    sfx.denied();
    return;
  }
  const p = game.player;
  const ang = p.face > 0 ? 0 : Math.PI;
  const x = p.x + Math.cos(ang) * 64;
  const y = p.y + Math.sin(ang) * 64 + 10;
  // Do not stack buildings on top of each other or the beacon.
  for (const b of game.world.buildings) {
    if (Math.hypot(b.x - x, b.y - y) < 56) { addMessage(game, 'Too close to another building.'); sfx.denied(); return; }
  }
  if (Math.hypot(game.world.beacon.x - x, game.world.beacon.y - y) < 110) {
    addMessage(game, 'Leave the beacon clearing open.'); sfx.denied(); return;
  }
  pay(game.inv, cost);
  game.world.buildings.push({ kind, x, y, fuel: kind === 'lantern' ? CONFIG.lanternFuelMax : 0 });
  game.stats.built += 1;
  sfx.build();
  addMessage(game, kind === 'lantern'
    ? 'Lantern post raised — its sunshard flame keeps wisps away.'
    : kind === 'campfire'
      ? 'Campfire lit — rest near it to heal.'
      : 'Wooden wall raised — wisps cannot pass it.');
}

function playerAttack(game) {
  const p = game.player;
  if (p.swingCooldown > 0) return;
  p.swingCooldown = CONFIG.attackCooldownSec;
  p.swingTimer = 0.18;
  let hitAny = false;
  for (const e of game.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < CONFIG.attackRange + 14) {
      e.hp -= 1;
      hitAny = true;
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      e.x += Math.cos(ang) * 46;
      e.y += Math.sin(ang) * 46;
      if (e.hp <= 0) {
        e.dead = true;
        game.stats.wispsSlain += 1;
        sfx.wispDie();
        addMessage(game, e.kind === 'brute' ? 'The brute dissolves into smoke!' : 'Wisp banished!');
      }
    }
  }
  if (hitAny) sfx.chop();
}

function updateEnemies(game, dt) {
  const p = game.player;
  const night = isNight(game);
  for (const e of game.enemies) {
    if (e.dead) continue;
    e.touchTimer -= dt;
    e.wobble += dt * 3;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const lit = lightRadiusAt(game, e.x, e.y);
    const speed = (e.kind === 'brute' ? CONFIG.bruteSpeed : CONFIG.wispSpeed)
      * (night ? 1 : 0.55) // wisps linger and weaken in daylight
      * (lit > 40 ? 0.25 : 1); // light slows them to a crawl
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    // Wisps will not cross a lit radius: they circle at its edge instead.
    if (lit > 60 && d > CONFIG.playerLightRadius + 30 && e.kind === 'wisp') {
      const tangent = ang + Math.PI / 2;
      e.x += Math.cos(tangent) * speed * dt;
      e.y += Math.sin(tangent) * speed * dt;
    } else {
      e.x += Math.cos(ang) * speed * dt + Math.cos(e.wobble) * 12 * dt;
      e.y += Math.sin(ang) * speed * dt + Math.sin(e.wobble) * 12 * dt;
    }
    // Walls block wisps: push them out of the wall circle.
    for (const b of game.world.buildings) {
      if (b.kind !== 'wall') continue;
      const bd = Math.hypot(e.x - b.x, e.y - b.y);
      if (bd < 42) {
        const ba = Math.atan2(e.y - b.y, e.x - b.x);
        e.x = b.x + Math.cos(ba) * 42;
        e.y = b.y + Math.sin(ba) * 42;
      }
    }
    if (d < 30 && e.touchTimer <= 0) {
      e.touchTimer = CONFIG.wispTouchCooldownSec;
      p.health -= e.kind === 'brute' ? CONFIG.bruteDamage : CONFIG.wispDamage;
      sfx.hurt();
      addMessage(game, e.kind === 'brute' ? 'The brute slams you!' : 'A wisp chills you to the bone!');
    }
  }
  game.enemies = game.enemies.filter((e) => !e.dead);
  // Daylight burns the wisps away.
  if (!night) {
    for (const e of game.enemies) {
      if (e.kind === 'wisp') e.hp -= dt * 0.4;
      if (e.hp <= 0) { e.dead = true; game.stats.wispsSlain += 1; }
    }
    game.enemies = game.enemies.filter((e) => !e.dead);
  }
}

export function update(game, input, dt) {
  if (game.screen !== 'play') return;
  const p = game.player;
  const night = isNight(game);

  // Clock.
  const prevDayFrac = game.timeSec / CONFIG.dayLengthSec;
  game.timeSec += dt;
  if (game.timeSec >= CONFIG.dayLengthSec) {
    game.timeSec -= CONFIG.dayLengthSec;
    game.day += 1;
    regrowAtDawn(game.world);
    game.spawnedTonight = 0;
    game.bruteSpawned = false;
    sfx.dawn();
    addMessage(game, `Dawn of day ${game.day}. Bushes and sunflowers regrew.`);
  }
  const dayFrac = game.timeSec / CONFIG.dayLengthSec;
  // Nightfall: the hunt begins.
  if (prevDayFrac < CONFIG.dayFraction && dayFrac >= CONFIG.dayFraction) {
    const count = CONFIG.wispsPerNight + game.day;
    spawnWisps(game, count);
    game.spawnedTonight = count;
    addMessage(game, `Night falls — ${count} shadow wisps rise! Stay in the light!`);
  }
  // The brute arrives on the second night.
  if (game.day >= 2 && night && !game.bruteSpawned) {
    game.bruteSpawned = true;
    game.enemies.push({
      kind: 'brute',
      x: p.x + 560, y: p.y - 320,
      hp: CONFIG.bruteHp, touchTimer: 0, wobble: 0,
    });
    addMessage(game, 'Something HUGE stirs in the dark — a brute!');
  }

  // Movement.
  let mx = 0, my = 0;
  if (input.isDown('left')) mx -= 1;
  if (input.isDown('right')) mx += 1;
  if (input.isDown('up')) my -= 1;
  if (input.isDown('down')) my += 1;
  if (mx || my) {
    const len = Math.hypot(mx, my);
    p.x += (mx / len) * CONFIG.playerSpeed * dt;
    p.y += (my / len) * CONFIG.playerSpeed * dt;
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;
    p.moving = true;
  } else p.moving = false;
  p.x = Math.max(30, Math.min(CONFIG.worldWidth - 30, p.x));
  p.y = Math.max(30, Math.min(CONFIG.worldHeight - 30, p.y));

  // Gather / build / eat / attack.
  if (input.isDown('gather')) tryGather(game, dt);
  else { p.gatherTimer = 0; p.gatherTarget = null; }
  const key = input.takeAnyKey();
  if (key === 'build1') tryBuild(game, 'campfire');
  if (key === 'build2') tryBuild(game, 'wall');
  if (key === 'build3') tryBuild(game, 'lantern');
  if (key === 'eat') {
    if (game.inv.berry > 0 && p.hunger < CONFIG.hungerMax) {
      game.inv.berry -= 1;
      p.hunger = Math.min(CONFIG.hungerMax, p.hunger + CONFIG.berryHunger);
      sfx.eat();
      addMessage(game, 'You eat a handful of berries. (+hunger)');
    } else if (game.inv.berry <= 0) {
      addMessage(game, 'No berries — pick some from the bushes.');
      sfx.denied();
    }
  }
  if (key === 'mute') game.muted = toggleMute();
  if (input.isDown('attack') || input.takeClick()) playerAttack(game);
  p.swingCooldown -= dt;
  p.swingTimer -= dt;

  // Hunger, starvation, campfire healing.
  const drain = CONFIG.hungerDrainPerSec * (night ? CONFIG.hungerDrainNightMult : 1);
  p.hunger -= drain * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= CONFIG.starveDamagePerSec * dt;
    if (!game.messages.some((m) => m.text.includes('starving'))) {
      addMessage(game, 'You are starving! Eat berries (Q)!');
    }
  }
  let nearFire = false;
  for (const b of game.world.buildings) {
    if (b.kind === 'campfire' && Math.hypot(b.x - p.x, b.y - p.y) < CONFIG.campfireRadius) nearFire = true;
    if (b.kind === 'lantern' && b.fuel > 0 && night) b.fuel -= dt / CONFIG.dayLengthSec * 0.35;
  }
  if (nearFire && p.health < CONFIG.healthMax) p.health = Math.min(CONFIG.healthMax, p.health + CONFIG.campfireHealPerSec * dt);

  updateEnemies(game, dt);

  // Messages age out.
  for (const m of game.messages) m.t += dt;
  game.messages = game.messages.filter((m) => m.t < 6);

  // Beacon lit: hold the light a moment, then victory.
  if (game.world.beacon.lit) {
    game.beaconTimer += dt;
    if (game.beaconTimer > 2.5) game.screen = 'win';
  }

  // Defeat.
  if (p.health <= 0) {
    p.health = 0;
    game.screen = 'lose';
    game.loseReason = p.hunger <= 0 ? 'starvation' : 'the shadow wisps';
  }
}

export function startGame(game) {
  unlockAudio();
  game.screen = 'play';
  addMessage(game, 'Day 1 — gather wood, stone, berries and sunshards before dark.');
  addMessage(game, 'Sunshards are daylight: spend them on lanterns, or the night takes you.');
}
