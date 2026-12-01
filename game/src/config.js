// Emberfall Vale — tuning constants. One place for every number the
// designers (us) tweak, so balance changes never touch the logic files.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 800,
  worldWidth: 2600,
  worldHeight: 1900,
  tile: 64,

  dayLengthSec: 90,          // one full day (day + night) in real seconds
  dayFraction: 0.58,         // share of the day that is daylight
  totalDaysToWin: 3,         // beacon only ignites from the dawn of day 3
  seedDefault: 7,

  playerSpeed: 260,          // px per second
  playerRadius: 18,
  gatherRange: 78,
  gatherTimeSec: 0.55,       // hold-to-gather per hit
  attackRange: 72,
  attackCooldownSec: 0.45,

  healthMax: 100,
  hungerMax: 100,
  hungerDrainPerSec: 0.55,  // ~3 minutes of hunger per full bar
  hungerDrainNightMult: 1.6,
  starveDamagePerSec: 2,
  campfireHealPerSec: 3,
  berryHunger: 26,

  wispHp: 3,
  wispSpeed: 150,
  wispDamage: 6,
  wispTouchCooldownSec: 1.4,
  bruteHp: 14,
  bruteSpeed: 95,
  bruteDamage: 20,
  wispsPerNight: 4,

  lanternRadius: 190,
  lanternFuelMax: 1,         // one sunshard refills a lantern for a night
  campfireRadius: 170,
  beaconRadius: 320,
  playerLightRadius: 120,

  costs: {
    campfire: { wood: 4, stone: 3 },
    wall: { wood: 3, stone: 2 },
    lantern: { wood: 2, stone: 2, sunshard: 2 },
    beacon: { wood: 6, stone: 6, sunshard: 10 },
  },
  yields: {
    treeWood: 2,
    rockStone: 2,
    bushBerry: 3,
    flowerSunshard: 1,
    crystalSunshard: 2,
  },
  hits: {
    tree: 3,
    rock: 3,
    bush: 1,
    flower: 2,
    crystal: 3,
  },
};
