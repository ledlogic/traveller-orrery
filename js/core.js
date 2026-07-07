/* ═══════════════════════════════════════════════════════════════
   CORE — canvas setup, shared state, orbital mechanics math
   Every other js/ file reads/writes these same globals, so this
   file must be loaded first.
   ═══════════════════════════════════════════════════════════════ */

const canvas = document.getElementById('c');
const ctx    = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

/* Currently-loaded system + derived lookups (rebuilt by computeDerived()
   whenever a new SYSTEM is loaded — see ui.js:initSystem) */
let SYSTEM = null;
let periods = {};
let bodyById = {};
let moonHosts = [];

/* Animation / view state */
let view = 'system';
let paused = false;
let t = 0;
let lastTs = null;
const SPEEDS = [0, 0.000274, 0.002738, 0.02738, 0.1369, 0.5476];
let speedIdx = 2;
let bodyPositions = [];   /* [{id,x,y,r,data}] — rebuilt every frame by the active view */

/* Kepler period helpers */
function keplerPeriodAU(sma_au, starMass_solar) {
  return Math.sqrt(Math.pow(sma_au, 3) / starMass_solar); // years
}
function keplerPeriodMoon(sma_km, planetMass_earth) {
  const G = 6.674e-11, ME = 5.972e24;
  const r = sma_km * 1000;
  const GM = G * ME * (planetMass_earth || 100); // fallback mass if unknown
  const sec = 2 * Math.PI * Math.sqrt(r * r * r / GM);
  return sec / (365.25 * 24 * 3600); // years
}

function computeDerived() {
  periods = {};
  bodyById = {};
  moonHosts = [];
  SYSTEM.bodies.forEach(b => {
    bodyById[b.id] = b;
    if (b.au > 0) periods[b.id] = keplerPeriodAU(b.au, SYSTEM.star.mass_solar);
    if (b.moons && b.moons.length) {
      moonHosts.push(b);
      b.moons.forEach(m => {
        bodyById[m.id] = m;
        periods[m.id] = keplerPeriodMoon(m.km, b.mass_earth);
      });
    }
  });
}

function isDark() { return window.matchMedia('(prefers-color-scheme: dark)').matches; }

function logMap(val, minV, maxV, minPx, maxPx) {
  const lMin = Math.log(minV + 0.001), lMax = Math.log(maxV + 0.001), lVal = Math.log(val + 0.001);
  return minPx + (lVal - lMin) / (lMax - lMin) * (maxPx - minPx);
}

function registerBody(id, x, y, r, data) {
  bodyPositions.push({ id, x, y, r: r + 5, data });
}
