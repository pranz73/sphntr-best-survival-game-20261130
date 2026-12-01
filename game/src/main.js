// Emberfall Vale — bootstrap and main loop. No libraries, no network.
import { CONFIG } from './config.js';
import { createGame, update, startGame } from './game.js';
import { createInput } from './input.js';
import { unlockAudio } from './audio.js';
import { drawWorld, drawHUD, drawTitle, drawWin, drawLose } from './render.js';
import { stageShot, parseShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);

const { shot, seed } = parseShot();
const game = createGame(seed);
let shotReadyFired = false;

if (shot) {
  stageShot(game, shot);
}

const cam = { x: 0, y: 0 };

function updateCamera() {
  const p = game.player;
  cam.x = Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.canvasWidth, p.x - CONFIG.canvasWidth / 2));
  cam.y = Math.max(0, Math.min(CONFIG.worldHeight - CONFIG.canvasHeight, p.y - CONFIG.canvasHeight / 2));
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Only the confirm key is handled here (title/win/lose screens).
  // Every other key stays queued for update() to consume.
  if (input.peekAnyKey() === 'confirm') {
    input.takeAnyKey();
    unlockAudio();
    if (game.screen === 'title') startGame(game);
    else if (game.screen === 'win' || game.screen === 'lose') {
      // Fresh run, same seed: the vale regrows identically.
      const fresh = createGame(game.seed);
      Object.assign(game, fresh);
      if (shot) stageShot(game, shot);
      else game.screen = 'title';
    }
  }

  if (game.screen === 'play') update(game, input, dt);
  updateCamera();

  drawWorld(ctx, game, cam);
  if (game.screen === 'play') drawHUD(ctx, game);
  else if (game.screen === 'title') drawTitle(ctx, game);
  else if (game.screen === 'win') drawWin(ctx, game);
  else if (game.screen === 'lose') drawLose(ctx, game);

  if (shot && !shotReadyFired) {
    shotReadyFired = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
