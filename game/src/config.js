// Farlight Prospector: every tunable number of the game in one place.
// The sector is a fixed-size star map; the ship crosses it under thrust,
// fuel and a mission clock, scanning sites and hauling Helium-3 home.
export const STEP = 1 / 60;

export const WORLD = {
  width: 3600,
  height: 2600,
  starCount: 260,
  planetCount: 7,
  stationCount: 3,
  siteCount: 14,
  asteroidCount: 26,
};

export const SHIP = {
  radius: 13,
  accel: 170,
  maxSpeed: 320,
  turnRate: 4.6,
  thrustFuelPerSecond: 5.5,
  scanFuelCost: 0,
  hull: 100,
  collisionDamage: 20,
  invulnerableSeconds: 1.2,
};

export const FUEL = {
  max: 100,
  start: 100,
  stationRefillPerSecond: 14,
  stationRadius: 170,
  lowWarning: 25,
};

export const MISSION = {
  seconds: 360,
  heliumGoal: 140,
  scanRange: 300,
  scanSeconds: 1.1,
  collectRadius: 78,
};

export const SITE_TYPES = {
  helium: { label: 'Helium-3', color: '#7fe7ff', min: 22, max: 32, value: 3 },
  ice: { label: 'Water ice', color: '#bfe9ff', min: 8, max: 16, value: 1 },
  metal: { label: 'Rare metals', color: '#ffc46b', min: 10, max: 20, value: 2 },
  relic: { label: 'Old relic', color: '#e3a7ff', min: 1, max: 1, value: 40 },
};

// How many of each site type the sector holds (must add up to WORLD.siteCount).
export const SITE_MIX = [
  ['helium', 6],
  ['ice', 3],
  ['metal', 3],
  ['relic', 2],
];

// Original planet names for this sector, with a colour and a ring or two.
export const PLANETS = [
  { name: 'Thessa', color: '#c98a4b', radius: 96, ring: false },
  { name: 'Marrow', color: '#8a5f9e', radius: 78, ring: true },
  { name: 'Ivo', color: '#4b8ac9', radius: 110, ring: false },
  { name: 'Pell', color: '#c94b5a', radius: 64, ring: false },
  { name: 'Sable', color: '#d8c98a', radius: 84, ring: true },
  { name: 'Orin', color: '#5ac98a', radius: 70, ring: false },
  { name: 'Duskfall', color: '#7a6a9e', radius: 118, ring: false },
];

export const STATION_NAMES = ['Waystation Kestrel', 'Waystation Lantern', 'Waystation Ember'];

export const BEST_KEY = 'farlight-prospector-best-cargo';
