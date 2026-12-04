// The sector: planets, waystations, survey sites, drifting rocks and the
// starfield, plus the rules that move the game forward — scanning a site,
// hauling its cargo aboard, refuelling at a station, and running out of
// time, fuel or hull. Everything here is plain data; rendering lives in
// render.js and sound in audio.js.
import { WORLD, SHIP, FUEL, MISSION, SITE_TYPES, SITE_MIX, PLANETS, STATION_NAMES } from './config.js';
import { createShip, stepShip, clampToSector } from './ship.js';

export const EVENT_SCANNED = 1;
export const EVENT_COLLECTED = 2;
export const EVENT_DOCKED = 4;
export const EVENT_HIT = 8;
export const EVENT_WON = 16;
export const EVENT_OVER = 32;

const LOG_MAX = 9;

/** Build a fresh sector from a seeded random source. */
export function createWorld(random) {
  const stars = [];
  for (let i = 0; i < WORLD.starCount; i += 1) {
    stars.push({
      x: random.range(0, WORLD.width),
      y: random.range(0, WORLD.height),
      size: random.range(0.6, 2.2),
      twinkle: random.range(0, Math.PI * 2),
      warm: random.next() < 0.25,
    });
  }

  // Planets spread across the sector, kept apart so each reads as its own place.
  const planets = [];
  let guard = 0;
  while (planets.length < WORLD.planetCount && guard < 400) {
    guard += 1;
    const x = random.range(320, WORLD.width - 320);
    const y = random.range(280, WORLD.height - 280);
    if (planets.some((p) => Math.hypot(p.x - x, p.y - y) < p.radius + 320)) continue;
    const def = PLANETS[planets.length];
    planets.push({ ...def, x, y, phase: random.range(0, Math.PI * 2) });
  }

  // Waystations: one near the start, the others deep in the sector.
  const stations = [
    { name: STATION_NAMES[0], x: 220, y: WORLD.height / 2, radius: 46 },
    { name: STATION_NAMES[1], x: WORLD.width * 0.55, y: WORLD.height * 0.28, radius: 46 },
    { name: STATION_NAMES[2], x: WORLD.width * 0.82, y: WORLD.height * 0.72, radius: 46 },
  ];

  // Sites cluster near planets: a planet is worth flying to because the
  // good ground is around it. Relics sit furthest out, where the map pays.
  const siteKinds = [];
  for (const [kind, count] of SITE_MIX) {
    for (let i = 0; i < count; i += 1) siteKinds.push(kind);
  }
  const sites = siteKinds.map((kind, index) => {
    const type = SITE_TYPES[kind];
    const planet = planets[index % planets.length];
    const angle = random.range(0, Math.PI * 2);
    const dist = planet.radius + random.range(150, 420) + (kind === 'relic' ? 260 : 0);
    const amount = kind === 'relic' ? 1 : random.int(type.min, type.max);
    return {
      id: index,
      kind,
      label: type.label,
      color: type.color,
      x: clampSite(planet.x + Math.cos(angle) * dist, 80, WORLD.width - 80),
      y: clampSite(planet.y + Math.sin(angle) * dist, 80, WORLD.height - 80),
      nearPlanet: planet.name,
      amount,
      value: amount * type.value,
      scanned: false,
      collected: false,
      pulse: random.range(0, Math.PI * 2),
    };
  });

  const asteroids = [];
  for (let i = 0; i < WORLD.asteroidCount; i += 1) {
    asteroids.push({
      x: random.range(0, WORLD.width),
      y: random.range(0, WORLD.height),
      radius: random.range(10, 30),
      vx: random.range(-14, 14),
      vy: random.range(-10, 10),
      spin: random.range(-0.4, 0.4),
      angle: random.range(0, Math.PI * 2),
      jag: Array.from({ length: 7 }, () => random.range(0.75, 1.15)),
    });
  }

  const ship = createShip(stations[0].x + 130, stations[0].y);

  const state = {
    ship,
    stars,
    planets,
    stations,
    sites,
    asteroids,
    timeLeft: MISSION.seconds,
    elapsed: 0,
    helium: 0,
    cargo: 0,
    collectedCount: 0,
    scannedCount: 0,
    scan: null,
    docked: null,
    log: [],
    won: false,
    over: false,
    overReason: '',
    shake: 0,
  };
  addLog(state, 'Launch from Waystation Kestrel. Goal: 140 Helium-3.');
  addLog(state, 'Scan sites with E or a click, then fly in to collect.');
  return { state, random };
}

function clampSite(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Append a line to the discovery log, newest last, keeping the last few. */
export function addLog(state, text) {
  const minutes = Math.floor(state.elapsed / 60);
  const seconds = Math.floor(state.elapsed % 60);
  const stamp = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  state.log.push({ stamp, text });
  if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
}

/** The nearest site the ship could scan right now, or null. */
export function nearestScannableSite(state) {
  let best = null;
  let bestDist = MISSION.scanRange;
  for (const site of state.sites) {
    if (site.scanned || site.collected) continue;
    const dist = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = site;
    }
  }
  return best;
}

/** The nearest site not scanned yet, however far away, or null. */
export function nearestUnscannedSite(state) {
  let best = null;
  let bestDist = Infinity;
  for (const site of state.sites) {
    if (site.scanned || site.collected) continue;
    const dist = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = site;
    }
  }
  return best;
}

/** The nearest site already scanned and waiting to be collected, or null. */
export function nearestCollectableSite(state) {
  let best = null;
  let bestDist = Infinity;
  for (const site of state.sites) {
    if (!site.scanned || site.collected) continue;
    const dist = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = site;
    }
  }
  return best;
}

/** The nearest station, and whether the ship is inside its refuel ring. */
export function stationStatus(state) {
  let best = null;
  let bestDist = Infinity;
  for (const station of state.stations) {
    const dist = Math.hypot(station.x - state.ship.x, station.y - state.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = station;
    }
  }
  return { station: best, distance: bestDist, inRange: bestDist < FUEL.stationRadius };
}

/**
 * Advance the world one fixed step. `control` is the ship's steering for
 * this step plus `scan` (true on the frame the player asks to scan).
 * Returns a bitmask of EVENT_* flags for this step.
 */
export function stepWorld(world, control, dt) {
  const state = world.state;
  if (state.over || state.won) return 0;
  let events = 0;
  state.elapsed += dt;
  state.timeLeft -= dt;

  stepShip(state.ship, control, dt);
  clampToSector(state.ship, WORLD.width, WORLD.height);

  // Refuel at a station: slow, so parking to fill up costs mission time.
  const dock = stationStatus(state);
  const wasDocked = state.docked;
  state.docked = dock.inRange ? dock.station : null;
  if (state.docked && state.ship.fuel < FUEL.max) {
    state.ship.fuel = Math.min(FUEL.max, state.ship.fuel + FUEL.stationRefillPerSecond * dt);
    if (!wasDocked) {
      addLog(state, `Docked at ${state.docked.name} — refuelling.`);
      events |= EVENT_DOCKED;
    }
  }

  // Scanning: hold the channel open; a scan that finishes reveals the site.
  if (control.scan && !state.scan) {
    const site = nearestScannableSite(state);
    if (site) state.scan = { site, progress: 0 };
  }
  if (state.scan) {
    state.scan.progress += dt / MISSION.scanSeconds;
    if (state.scan.progress >= 1) {
      const site = state.scan.site;
      site.scanned = true;
      state.scannedCount += 1;
      state.scan = null;
      const found = site.kind === 'relic'
        ? `Old relic found near ${site.nearPlanet} — worth ${site.value} cargo.`
        : `${site.label} ${site.amount} units found near ${site.nearPlanet}.`;
      addLog(state, `Scan complete: ${found}`);
      events |= EVENT_SCANNED;
    }
  }

  // Collecting: fly in close to a revealed site and its cargo comes aboard.
  for (const site of state.sites) {
    if (!site.scanned || site.collected) continue;
    const dist = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (dist < MISSION.collectRadius) {
      site.collected = true;
      state.collectedCount += 1;
      if (site.kind === 'helium') {
        state.helium += site.amount;
        addLog(state, `Collected Helium-3 +${site.amount} (${state.helium}/${MISSION.heliumGoal}).`);
      } else {
        state.cargo += site.value;
        addLog(state, `Collected ${site.label} — cargo +${site.value}.`);
      }
      events |= EVENT_COLLECTED;
    }
  }

  // Asteroids drift and spin; a hit costs hull and knocks the ship away.
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < -40) rock.x = WORLD.width + 40;
    if (rock.x > WORLD.width + 40) rock.x = -40;
    if (rock.y < -40) rock.y = WORLD.height + 40;
    if (rock.y > WORLD.height + 40) rock.y = -40;
    const dist = Math.hypot(rock.x - state.ship.x, rock.y - state.ship.y);
    if (dist < rock.radius + SHIP.radius - 2 && state.ship.invulnerable <= 0) {
      state.ship.hull -= SHIP.collisionDamage;
      state.ship.invulnerable = SHIP.invulnerableSeconds;
      state.ship.vx += ((state.ship.x - rock.x) / dist) * 180;
      state.ship.vy += ((state.ship.y - rock.y) / dist) * 180;
      state.shake = 0.5;
      addLog(state, `Hull hit by a rock — hull ${Math.max(0, state.ship.hull)}%.`);
      events |= EVENT_HIT;
    }
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);

  // Endings: the goal, the clock, an empty tank adrift, or a broken hull.
  if (state.helium >= MISSION.heliumGoal) {
    state.won = true;
    addLog(state, `Goal reached — ${state.helium} units of Helium-3 aboard.`);
    events |= EVENT_WON;
  } else if (state.ship.hull <= 0) {
    state.over = true;
    state.overReason = 'Hull breached — the Kestrel is lost.';
    addLog(state, state.overReason);
    events |= EVENT_OVER;
  } else if (state.timeLeft <= 0) {
    state.over = true;
    state.overReason = `The survey window closed with ${state.helium}/${MISSION.heliumGoal} Helium-3.`;
    addLog(state, state.overReason);
    events |= EVENT_OVER;
  } else if (state.ship.fuel <= 0 && !state.docked && Math.hypot(state.ship.vx, state.ship.vy) < 12) {
    state.over = true;
    state.overReason = 'Out of fuel, adrift far from any station.';
    addLog(state, state.overReason);
    events |= EVENT_OVER;
  }
  return events;
}

/** Put the world back at launch, keeping the same sector layout. */
export function resetWorld(world) {
  const fresh = createWorld(world.random);
  world.state = fresh.state;
}
