// Everything the player sees: the starfield, planets, stations, sites and
// rocks, the ship with its thrust flame, and the interface — the HUD bar,
// the discovery log, the star-chart minimap, and the title, pause and
// ending screens. One fixed 1280x720 frame, scaled by the page.
import { WORLD, FUEL, MISSION, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const VIEW_W = 1280;
const VIEW_H = 720;
const LOG_W = 300;
const MAP_W = 210;
const MAP_H = 152;

// A few soft nebulae, fixed in the sector so the sky reads the same every run.
const NEBULAE = [
  { x: 700, y: 500, r: 620, color: '58, 80, 160' },
  { x: 2600, y: 400, r: 540, color: '120, 60, 140' },
  { x: 1800, y: 2100, r: 700, color: '30, 110, 110' },
  { x: 3200, y: 1900, r: 480, color: '140, 70, 50' },
];

export function createRenderer(canvas) {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');

  function camera(state) {
    const ship = state.ship;
    let x = ship.x - VIEW_W / 2;
    let y = ship.y - VIEW_H / 2;
    x = Math.max(0, Math.min(WORLD.width - VIEW_W, x));
    y = Math.max(0, Math.min(WORLD.height - VIEW_H, y));
    if (state.shake > 0) {
      x += (Math.random() - 0.5) * state.shake * 14;
      y += (Math.random() - 0.5) * state.shake * 14;
    }
    return { x, y };
  }

  function drawBackground(cam, state) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#05070f');
    grad.addColorStop(0.6, '#0a0d1d');
    grad.addColorStop(1, '#0d0a18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const nebula of NEBULAE) {
      const nx = nebula.x - cam.x;
      const ny = nebula.y - cam.y;
      if (nx < -nebula.r || nx > VIEW_W + nebula.r || ny < -nebula.r || ny > VIEW_H + nebula.r) continue;
      const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, nebula.r);
      glow.addColorStop(0, `rgba(${nebula.color}, 0.20)`);
      glow.addColorStop(1, `rgba(${nebula.color}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(nx - nebula.r, ny - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of state.stars) {
      const sx = star.x - cam.x;
      const sy = star.y - cam.y;
      if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 1.5 + star.twinkle);
      ctx.fillStyle = star.warm ? `rgba(255, 220, 170, ${twinkle})` : `rgba(220, 235, 255, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlanet(planet, cam) {
    const px = planet.x - cam.x;
    const py = planet.y - cam.y;
    if (px < -planet.radius - 90 || px > VIEW_W + planet.radius + 90 || py < -planet.radius - 90 || py > VIEW_H + planet.radius + 90) return;
    if (planet.ring) {
      ctx.strokeStyle = 'rgba(200, 190, 160, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(px, py, planet.radius * 1.7, planet.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(px - planet.radius * 0.35, py - planet.radius * 0.4, planet.radius * 0.1, px, py, planet.radius * 1.15);
    glow.addColorStop(0, lighten(planet.color, 70));
    glow.addColorStop(0.55, planet.color);
    glow.addColorStop(1, darken(planet.color, 55));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // A slow cloud band across the face.
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, planet.radius - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.ellipse(px, py - planet.radius * 0.25, planet.radius, planet.radius * 0.22, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, py + planet.radius * 0.35, planet.radius * 0.9, planet.radius * 0.18, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(230, 240, 255, 0.85)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name.toUpperCase(), px, py - planet.radius - 12);
  }

  function drawStation(station, cam, state) {
    const sx = station.x - cam.x;
    const sy = station.y - cam.y;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) return;
    const inRange = state.docked === station;
    ctx.strokeStyle = inRange ? '#8affc1' : '#9fb4d8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(159, 180, 216, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, station.radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + state.elapsed * 0.15;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * station.radius * 0.55, sy + Math.sin(a) * station.radius * 0.55);
      ctx.lineTo(sx + Math.cos(a) * station.radius, sy + Math.sin(a) * station.radius);
      ctx.stroke();
    }
    ctx.fillStyle = inRange ? '#8affc1' : '#dfe8f8';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    // The refuel ring.
    ctx.strokeStyle = inRange ? 'rgba(138, 255, 193, 0.5)' : 'rgba(159, 180, 216, 0.25)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(sx, sy, 170, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(230, 240, 255, 0.85)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(station.name.toUpperCase(), sx, sy - station.radius - 10);
    if (inRange) {
      ctx.fillStyle = '#8affc1';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText('REFUELLING', sx, sy + station.radius + 24);
    }
  }

  function drawSite(site, cam, state) {
    const sx = site.x - cam.x;
    const sy = site.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.4 + site.pulse);
    if (site.collected) {
      ctx.fillStyle = 'rgba(160, 180, 200, 0.35)';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', sx, sy + 5);
      return;
    }
    if (!site.scanned) {
      ctx.strokeStyle = `rgba(255, 200, 90, ${0.45 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 16 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd25e';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', sx, sy + 6);
      return;
    }
    // Scanned: a bright marker with what it holds.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = site.color;
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.fillStyle = '#f2f6ff';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const amount = site.kind === 'relic' ? 'RELIC' : `${site.label.toUpperCase()} ${site.amount}`;
    ctx.fillText(amount, sx, sy - 22);
    ctx.fillStyle = 'rgba(200, 220, 255, 0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('fly in close to collect', sx, sy + 32);
  }

  function drawAsteroid(rock, cam) {
    const rx = rock.x - cam.x;
    const ry = rock.y - cam.y;
    if (rx < -50 || rx > VIEW_W + 50 || ry < -50 || ry > VIEW_H + 50) return;
    ctx.fillStyle = '#6d5f52';
    ctx.strokeStyle = '#8a7a68';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < rock.jag.length; i += 1) {
      const a = rock.angle + (i / rock.jag.length) * Math.PI * 2;
      const r = rock.radius * rock.jag[i];
      const x = rx + Math.cos(a) * r;
      const y = ry + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawShip(ship, cam, state) {
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    if (ship.invulnerable > 0 && Math.floor(state.elapsed * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flame = 16 + Math.random() * 10 + ship.exhaust * 8;
      const flameGrad = ctx.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flame, 0);
      flameGrad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      flameGrad.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
      flameGrad.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-SHIP.radius + 2, -6);
      ctx.lineTo(-SHIP.radius - flame, 0);
      ctx.lineTo(-SHIP.radius + 2, 6);
      ctx.closePath();
      ctx.fill();
    }
    // The Kestrel: a swept dart with a lit canopy.
    ctx.fillStyle = '#e8eef8';
    ctx.strokeStyle = '#9fb4d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(SHIP.radius + 6, 0);
    ctx.lineTo(-SHIP.radius, -10);
    ctx.lineTo(-SHIP.radius + 5, 0);
    ctx.lineTo(-SHIP.radius, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7fe7ff';
    ctx.beginPath();
    ctx.arc(4, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // The scan channel: a ring closing in on its target.
    if (state.scan) {
      const target = state.scan.site;
      const tx = target.x - cam.x;
      const ty = target.y - cam.y;
      ctx.strokeStyle = `rgba(127, 231, 255, ${0.9 - state.scan.progress * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 34 - state.scan.progress * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = 'rgba(127, 231, 255, 0.4)';
      ctx.stroke();
      ctx.fillStyle = '#7fe7ff';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`SCANNING ${Math.floor(state.scan.progress * 100)}%`, tx, ty - 44);
    }
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, 58);
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 58);
    ctx.lineTo(VIEW_W, 58);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2f6ff';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('FARLIGHT PROSPECTOR', 16, 24);
    ctx.fillStyle = 'rgba(200, 220, 255, 0.7)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Survey ship Kestrel  ·  Sector Aurelia', 16, 44);

    // Fuel gauge.
    drawGauge(300, 16, 170, 16, ship.fuel / FUEL.max, ship.fuel < FUEL.lowWarning ? '#ff7a6b' : '#7fe7ff', `FUEL ${Math.floor(ship.fuel)}%`);
    // Mission clock.
    const timeLeft = Math.max(0, state.timeLeft);
    const mins = Math.floor(timeLeft / 60);
    const secs = Math.floor(timeLeft % 60);
    ctx.fillStyle = timeLeft < 60 ? '#ff9a8a' : '#f2f6ff';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`TIME ${mins}:${String(secs).padStart(2, '0')}`, 500, 30);
    // Helium-3 objective.
    ctx.fillStyle = '#7fe7ff';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`HELIUM-3  ${state.helium} / ${MISSION.heliumGoal}`, 640, 30);
    drawGauge(640, 36, 170, 8, state.helium / MISSION.heliumGoal, '#7fe7ff', '');
    // Cargo value and hull.
    ctx.fillStyle = '#ffd25e';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(`CARGO ${state.cargo}`, 860, 30);
    ctx.fillStyle = ship.hull < 40 ? '#ff7a6b' : '#dfe8f8';
    ctx.fillText(`HULL ${Math.max(0, ship.hull)}%`, 990, 30);
    if (screen === SCREEN_PLAY && state.ship.fuel < FUEL.lowWarning && Math.floor(state.elapsed * 2) % 2 === 0) {
      ctx.fillStyle = '#ff7a6b';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('LOW FUEL — find a waystation', VIEW_W - 16, 30);
      ctx.textAlign = 'left';
    }
  }

  function drawGauge(x, y, w, h, fraction, color, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * w, h);
    if (label) {
      ctx.fillStyle = '#f2f6ff';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, y + h + 15);
    }
  }

  function drawLog(state) {
    const x = VIEW_W - LOG_W - 14;
    const y = 72;
    const rowH = 24;
    const height = 30 + state.log.length * rowH + 8;
    ctx.fillStyle = 'rgba(5, 8, 16, 0.66)';
    ctx.fillRect(x, y, LOG_W, height);
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.3)';
    ctx.strokeRect(x + 0.5, y + 0.5, LOG_W, height);
    ctx.fillStyle = '#ffd25e';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', x + 12, y + 21);
    ctx.font = '12px system-ui, sans-serif';
    state.log.forEach((entry, i) => {
      const ly = y + 30 + i * rowH + 14;
      ctx.fillStyle = 'rgba(140, 170, 220, 0.8)';
      ctx.fillText(entry.stamp, x + 12, ly);
      ctx.fillStyle = '#e8eef8';
      ctx.fillText(truncate(entry.text, 42), x + 58, ly);
    });
  }

  function drawMinimap(state) {
    const x = VIEW_W - MAP_W - 14;
    const y = VIEW_H - MAP_H - 14;
    const sx = MAP_W / WORLD.width;
    const sy = MAP_H / WORLD.height;
    ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
    ctx.fillRect(x, y, MAP_W, MAP_H);
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.35)';
    ctx.strokeRect(x + 0.5, y + 0.5, MAP_W, MAP_H);
    ctx.fillStyle = '#ffd25e';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STAR CHART', x + 8, y + 15);
    const plot = (wx, wy, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + wx * sx, y + wy * sy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const planet of state.planets) plot(planet.x, planet.y, planet.color, 4);
    for (const station of state.stations) plot(station.x, station.y, '#8affc1', 3);
    for (const site of state.sites) {
      if (site.collected) continue;
      plot(site.x, site.y, site.scanned ? site.color : '#ffd25e', site.scanned ? 2.5 : 2);
    }
    // The ship, bright and centred on the chart.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + state.ship.x * sx, y + state.ship.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(x + state.ship.x * sx, y + state.ship.y * sy, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 220, 255, 0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('● ship   ● planet   ◆ site   ✚ station', x + 8, y + MAP_H - 8);
  }

  function drawObjective(state) {
    ctx.fillStyle = 'rgba(5, 8, 16, 0.6)';
    ctx.fillRect(16, 72, 330, 30);
    ctx.strokeStyle = 'rgba(140, 170, 220, 0.3)';
    ctx.strokeRect(16.5, 72.5, 330, 30);
    ctx.fillStyle = '#e8eef8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const remaining = MISSION.heliumGoal - state.helium;
    ctx.fillText(
      remaining > 0 ? `Objective: haul ${remaining} more Helium-3 before the window closes` : 'Objective complete — head home, prospector',
      28, 92,
    );
  }

  function drawHint(state) {
    const site = nearestHintSite(state);
    ctx.fillStyle = 'rgba(5, 8, 16, 0.6)';
    ctx.fillRect(16, VIEW_H - 46, 560, 30);
    ctx.fillStyle = '#c8d8f2';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const hint = site
      ? `Nearest unscanned site: ${site.nearPlanet} sector — ${Math.floor(Math.hypot(site.x - state.ship.x, site.y - state.ship.y))} units out`
      : 'Every site scanned — collect what is marked and finish the haul';
    ctx.fillText(`WASD / arrows thrust · E scan · hold mouse to steer · P pause      ${hint}`, 28, VIEW_H - 26);
  }

  function nearestHintSite(state) {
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

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = accent;
    ctx.font = '700 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW_W / 2, 250);
    ctx.fillStyle = '#e8eef8';
    ctx.font = '18px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW_W / 2, 310 + i * 32);
    });
  }

  function drawTitle(state, best) {
    overlay('FARLIGHT PROSPECTOR', [
      'A survey run across Sector Aurelia — scan the sites, haul Helium-3, mind your fuel.',
      'WASD or arrows to thrust · E or click to scan · fly in close to collect',
      'Refuel at the green waystations · rocks hurt · 140 Helium-3 before the window closes',
      '',
      'Press SPACE or click to launch',
    ], '#7fe7ff');
    if (best > 0) {
      ctx.fillStyle = '#ffd25e';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(`Best cargo hauled: ${best}`, VIEW_W / 2, 540);
    }
  }

  function drawOver(state, best, won) {
    if (won) {
      overlay('SURVEY COMPLETE', [
        `Helium-3 hauled: ${state.helium} units  ·  Cargo value: ${state.cargo}`,
        `Sites found: ${state.scannedCount} scanned, ${state.collectedCount} collected`,
        `Time to spare: ${Math.max(0, Math.floor(state.timeLeft))} seconds`,
        '',
        'Press SPACE or click to fly again',
      ], '#8affc1');
    } else {
      overlay('MISSION OVER', [
        state.overReason,
        `Helium-3 hauled: ${state.helium} / ${MISSION.heliumGoal}  ·  Cargo value: ${state.cargo}`,
        `Sites found: ${state.scannedCount} scanned, ${state.collectedCount} collected`,
        '',
        'Press SPACE or click to try again',
      ], '#ff9a8a');
    }
    if (best > 0) {
      ctx.fillStyle = '#ffd25e';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Best cargo hauled: ${best}`, VIEW_W / 2, 540);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f2f6ff';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, 340);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P or SPACE to keep flying', VIEW_W / 2, 390);
  }

  function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  function lighten(hex, amount) {
    const n = Number.parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + amount);
    const g = Math.min(255, ((n >> 8) & 255) + amount);
    const b = Math.min(255, (n & 255) + amount);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function darken(hex, amount) {
    const n = Number.parseInt(hex.slice(1), 16);
    const r = Math.max(0, ((n >> 16) & 255) - amount);
    const g = Math.max(0, ((n >> 8) & 255) - amount);
    const b = Math.max(0, (n & 255) - amount);
    return `rgb(${r}, ${g}, ${b})`;
  }

  return {
    draw(state, screen, best) {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      const cam = camera(state);
      drawBackground(cam, state);
      for (const planet of state.planets) drawPlanet(planet, cam);
      for (const station of state.stations) drawStation(station, cam, state);
      for (const site of state.sites) drawSite(site, cam, state);
      for (const rock of state.asteroids) drawAsteroid(rock, cam);
      drawShip(state.ship, cam, state);
      drawHud(state, screen);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
        drawLog(state);
        drawMinimap(state);
        drawObjective(state);
        drawHint(state);
      }
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, best, false);
      else if (screen === SCREEN_WON) drawOver(state, best, true);
    },
  };
}
