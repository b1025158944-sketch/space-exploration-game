// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh sector for a fixed number of steps,
// steered by a simple autopilot — fly to the nearest unscanned site, scan
// it, collect it if it holds Helium-3, detour to a waystation when fuel
// runs low — so the frame is what a real game looks like and the same
// seed always gives the same frame.
import { STEP, MISSION } from './config.js';
import { stepWorld, resetWorld, nearestScannableSite, nearestUnscannedSite, nearestCollectableSite, stationStatus } from './world.js';
import { EVENT_OVER, EVENT_WON } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;
const CRUISE_SPEED = 210;
const REFUEL_BELOW = 32;
const REFUEL_UNTIL = 88;

/** Where the autopilot wants to go next, and what it wants to do there. */
function pickTarget(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  const dock = stationStatus(state);
  if (state.docked && ship.fuel < REFUEL_UNTIL) return { x: dock.station.x, y: dock.station.y, mode: 'refuel' };
  if (ship.fuel < REFUEL_BELOW && !state.docked) {
    return { x: dock.station.x, y: dock.station.y, mode: 'refuel' };
  }
  if (state.scan) return { x: state.scan.site.x, y: state.scan.site.y, mode: 'scan' };
  const scannable = nearestScannableSite(state);
  if (scannable) {
    const dist = Math.hypot(scannable.x - ship.x, scannable.y - ship.y);
    if (dist < MISSION.scanRange * 0.85) return { x: scannable.x, y: scannable.y, mode: 'scan' };
  }
  const collectable = nearestCollectableSite(state);
  if (collectable) return { x: collectable.x, y: collectable.y, mode: 'collect' };
  const unscanned = nearestUnscannedSite(state);
  if (unscanned) return { x: unscanned.x, y: unscanned.y, mode: 'travel' };
  return { x: ship.x, y: ship.y, mode: 'idle' };
}

/** One step of autopilot steering: a control the real input could produce. */
function autopilot(state) {
  const ship = state.ship;
  const target = pickTarget(state);
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  let control = { thrust: 0, turn: 0, targetAngle: null, scan: false };

  if (target.mode === 'refuel' && state.docked) return control;
  if (target.mode === 'scan' && state.scan) return control;
  if (target.mode === 'scan' && dist < MISSION.scanRange * 0.85) {
    control.scan = true;
    return control;
  }

  // Brake when closing fast on a near target, so the ship stops on it.
  let desired = Math.atan2(dy, dx);
  const closing = (ship.vx * dx + ship.vy * dy) / Math.max(1, dist);
  if (dist < 320 && closing > 90) desired = Math.atan2(-ship.vy, -ship.vx);
  control.targetAngle = desired;

  let diff = desired - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const aligned = Math.abs(diff) < 0.5;
  const braking = dist < 320 && closing > 90;
  if (aligned && (braking || speed < CRUISE_SPEED) && dist > 40) control.thrust = 1;
  return control;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best cargo to show.
 */
export function stageShot(name, world) {
  resetWorld(world);
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    const logLength = state.log.length;
    const idle = { thrust: 0, turn: 0, targetAngle: null, scan: false };
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepWorld(world, idle, STEP);
    // The title screen shows a fresh launch, not five seconds already spent.
    state.timeLeft = MISSION.seconds;
    state.elapsed = 0;
    state.log.length = logLength;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = stepWorld(world, autopilot(world.state), STEP);
    if (events & (EVENT_OVER | EVENT_WON)) break;
  }
  const over = world.state.over;
  const won = world.state.won;
  return {
    screen: won ? SCREEN_WON : over ? SCREEN_OVER : SCREEN_PLAY,
    best: world.state.cargo,
  };
}
