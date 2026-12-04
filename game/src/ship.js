// The survey ship: position, velocity, heading, fuel and hull, and the one
// step that moves it. Thrust is inertial — the ship keeps drifting when the
// engines cut — and turning is free, so lining up a route costs fuel, not time.
import { SHIP, FUEL } from './config.js';

/** A fresh ship, parked beside the home station at the sector's west edge. */
export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: FUEL.start,
    hull: SHIP.hull,
    thrusting: false,
    invulnerable: 0,
    exhaust: 0,
  };
}

/**
 * Steer the ship for one fixed step. `control` carries thrust (-1..1, forward
 * only when positive), turn (-1..1) and a target heading in radians (or null).
 * Returns true while the engines are burning.
 */
export function stepShip(ship, control, dt) {
  if (control.targetAngle !== null && control.targetAngle !== undefined) {
    let diff = control.targetAngle - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.max(-1, Math.min(1, diff * 3));
    ship.angle += turn * SHIP.turnRate * dt;
  } else if (control.turn) {
    ship.angle += control.turn * SHIP.turnRate * dt;
  }

  ship.thrusting = false;
  if (control.thrust > 0 && ship.fuel > 0) {
    const burn = Math.min(control.thrust, 1);
    ship.vx += Math.cos(ship.angle) * SHIP.accel * burn * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * burn * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_MAX_DRAIN(control) * dt);
    ship.thrusting = true;
    ship.exhaust = 1;
  }

  // A whisper of drag so a long coast settles instead of sliding forever.
  const drag = Math.pow(0.995, dt * 60);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.exhaust = Math.max(0, ship.exhaust - dt * 3);
  if (ship.invulnerable > 0) ship.invulnerable -= dt;
  return ship.thrusting;
}

function FUEL_MAX_DRAIN(control) {
  return SHIP.thrustFuelPerSecond * Math.min(control.thrust, 1);
}

/** Keep the ship inside the sector; it bounces softly off the edge. */
export function clampToSector(ship, width, height) {
  const m = SHIP.radius + 4;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > width - m) { ship.x = width - m; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > height - m) { ship.y = height - m; ship.vy = -Math.abs(ship.vy) * 0.5; }
}
