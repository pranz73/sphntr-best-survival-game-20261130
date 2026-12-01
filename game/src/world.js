// World generation for Emberfall Vale. Everything is placed from the seed,
// so seed 7 always grows the same trees on the same hills.
import { CONFIG } from './config.js';
import { mulberry32, range, int } from './random.js';

function scatter(rng, count, margin, kind, extra) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const e = {
      id: kind + '-' + i,
      kind,
      x: range(rng, margin, CONFIG.worldWidth - margin),
      y: range(rng, margin, CONFIG.worldHeight - margin),
      ...extra(rng, i),
    };
    out.push(e);
  }
  return out;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;

  // The beacon clearing sits near the middle: a stone circle on a hill.
  const beacon = { x: cx + 120, y: cy - 60, lit: false, kind: 'beacon' };

  const trees = scatter(rng, 90, 90, 'tree', () => ({
    hits: CONFIG.hits.tree, maxHits: CONFIG.hits.tree, size: range(rng, 0.85, 1.25),
  }));
  const rocks = scatter(rng, 46, 90, 'rock', () => ({
    hits: CONFIG.hits.rock, maxHits: CONFIG.hits.rock, size: range(rng, 0.8, 1.3),
  }));
  const bushes = scatter(rng, 34, 90, 'bush', () => ({
    hits: CONFIG.hits.bush, maxHits: CONFIG.hits.bush, size: range(rng, 0.9, 1.2),
  }));
  // Sunflowers cluster in sunny meadows; crystals hide near the edges.
  const flowers = scatter(rng, 40, 90, 'flower', () => ({
    hits: CONFIG.hits.flower, maxHits: CONFIG.hits.flower, size: range(rng, 0.9, 1.2),
  }));
  const crystals = scatter(rng, 22, 140, 'crystal', () => ({
    hits: CONFIG.hits.crystal, maxHits: CONFIG.hits.crystal, size: range(rng, 0.9, 1.3),
  }));

  // Keep the spawn clearing and the beacon clearing free of clutter.
  const clearings = [
    { x: cx, y: cy, r: 130 },
    { x: beacon.x, y: beacon.y, r: 150 },
  ];
  const clear = (list) => list.filter((e) =>
    !clearings.some((c) => Math.hypot(e.x - c.x, e.y - c.y) < c.r));
  const resources = [
    ...clear(trees), ...clear(rocks), ...clear(bushes),
    ...clear(flowers), ...clear(crystals),
  ];

  // Deterministic decorative grass tufts and pebbles (purely visual).
  const decor = [];
  for (let i = 0; i < 420; i++) {
    decor.push({
      x: range(rng, 20, CONFIG.worldWidth - 20),
      y: range(rng, 20, CONFIG.worldHeight - 20),
      kind: int(rng, 0, 2), // 0 grass, 1 flower speck, 2 pebble
      s: range(rng, 0.6, 1.4),
    });
  }

  return {
    seed,
    beacon,
    resources,
    buildings: [], // {kind:'campfire'|'wall'|'lantern', x, y, fuel}
    decor,
    spawn: { x: cx, y: cy },
  };
}

// At each dawn, bushes and sunflowers grow back; crystals do not.
export function regrowAtDawn(world) {
  for (const r of world.resources) {
    if ((r.kind === 'bush' || r.kind === 'flower') && r.hits <= 0) {
      r.hits = r.maxHits;
    }
  }
}

export function nearestResource(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const r of world.resources) {
    if (r.hits <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

export function nearestBuilding(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const b of world.buildings) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}
