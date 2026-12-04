// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and won.
//
// ?seed=N fixes the sector. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, MISSION, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld, resetWorld, nearestScannableSite } from './world.js';
import { EVENT_COLLECTED, EVENT_DOCKED, EVENT_HIT, EVENT_OVER, EVENT_SCANNED, EVENT_WON } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** How far the mouse steers the ship: hold the button and it flies at the cursor. */
const MOUSE_STEER_DEADZONE = 24;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lowFuelWarned = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    lowFuelWarned = false;
    screen = SCREEN_PLAY;
    announce('Playing. Scan the sites, haul Helium-3, mind your fuel.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (world.state.cargo > best) {
      best = world.state.cargo;
      saveBest(best);
    }
    announce(won
      ? `Survey complete. ${world.state.helium} Helium-3, cargo ${world.state.cargo}.`
      : `Mission over. ${world.state.helium} Helium-3, cargo ${world.state.cargo}.`);
  }

  /** Keyboard + mouse steering for this frame, in world coordinates. */
  function steering() {
    const keys = input.steering();
    const mouse = input.mouse();
    const click = input.takeClick();
    const ship = world.state.ship;
    const control = { thrust: keys.thrust, turn: keys.turn, targetAngle: null, scan: false };

    // Clicking a site in scan range scans it; any other click is a nav tap.
    if (click && screen === SCREEN_PLAY) {
      audio.unlock();
      const site = nearestScannableSite(world.state);
      if (site) control.scan = true;
    }
    // Hold the mouse button and the ship flies at the cursor.
    if (mouse.down && screen === SCREEN_PLAY) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const viewX = (mouse.x - rect.left) * scaleX;
      const viewY = (mouse.y - rect.top) * scaleY;
      const camX = Math.max(0, Math.min(WORLD.width - 1280, ship.x - 640));
      const camY = Math.max(0, Math.min(WORLD.height - 720, ship.y - 360));
      const worldX = viewX + camX;
      const worldY = viewY + camY;
      const dist = Math.hypot(worldX - ship.x, worldY - ship.y);
      if (dist > MOUSE_STEER_DEADZONE) {
        control.targetAngle = Math.atan2(worldY - ship.y, worldX - ship.x);
        control.thrust = 1;
        control.turn = 0;
      }
    }
    return control;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if ((actions & ACTION_SCAN) && screen === SCREEN_PLAY) {
      audio.unlock();
      scanRequested = true;
    }
  }

  let scanRequested = false;

  function step() {
    if (screen === SCREEN_TITLE) {
      // The sector idles behind the title: rocks drift, nothing else moves.
      for (const rock of world.state.asteroids) {
        rock.x += rock.vx * STEP;
        rock.y += rock.vy * STEP;
        rock.angle += rock.spin * STEP;
      }
      world.state.elapsed += STEP;
      return;
    }
    const control = steering();
    if (scanRequested) {
      control.scan = true;
      scanRequested = false;
    }
    const events = stepWorld(world, control, STEP);
    audio.setThrust(world.state.ship.thrusting && screen === SCREEN_PLAY);
    if (events & EVENT_SCANNED) {
      audio.scanFound();
      announce('Scan complete. Fly in close to collect.');
    }
    if (events & EVENT_COLLECTED) {
      audio.collect();
      announce(`Collected. Helium-3 ${world.state.helium} of ${MISSION.heliumGoal}.`);
    }
    if (events & EVENT_DOCKED) audio.dock();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hull hit. ${Math.max(0, world.state.ship.hull)} percent left.`);
    }
    if (events & EVENT_WON) {
      audio.win();
      endGame(true);
    } else if (events & EVENT_OVER) {
      audio.setThrust(false);
      endGame(false);
    }
    if (!lowFuelWarned && world.state.ship.fuel < 25 && screen === SCREEN_PLAY) {
      lowFuelWarned = true;
      audio.lowFuel();
      announce('Low fuel. Find a waystation.');
    }
    if (world.state.ship.fuel > 40) lowFuelWarned = false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Farlight Prospector. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
