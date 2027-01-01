/* ═══════════════════════════════════════════════════════════════
   CORE — canvas setup, shared state, orbital mechanics math
   Every other js/ file reads/writes these same globals, so this
   file must be loaded first.
   ═══════════════════════════════════════════════════════════════ */

/* Bump this, add an entry to "Version history" in README.md, and tag the commit (git tag vX.Y.Z). */
const APP_VERSION = '0.5.0';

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
const START_PAUSED = true;   /* open paused; "?paused=0" in the URL starts it running */
let paused = START_PAUSED;
let t = 0;
let startT = 0;          /* value of t at the chosen start date, for the (+ elapsed) readout */
let lastTs = null;
/* Playback speed steps. "s" is simulated seconds per real second; SPEEDS is the same
   thing in years per real second, which is what the animation loop adds to t. */
const SPEED_STEPS = [
  { label: 'Paused',    s: 0 },
  { label: '1 sec/s',   s: 1 },
  { label: '15 sec/s',  s: 15 },
  { label: '30 sec/s',  s: 30 },
  { label: '60 sec/s',  s: 60 },
  { label: '90 sec/s',  s: 90 },
  { label: '120 sec/s', s: 120 },
  { label: '5 min/s',   s: 300 },
  { label: '15 min/s',  s: 900 },
  { label: '30 min/s',  s: 1800 },
  { label: '1 hr/s',    s: 3600 },
  { label: '2 hr/s',    s: 7200 },
  { label: '4 hr/s',    s: 14400 },
  { label: '6 hr/s',    s: 21600 },
  { label: '8 hr/s',    s: 28800 },
  { label: '12 hr/s',   s: 43200 },
  { label: '1 day/s',   s: 86400 },
  { label: '7 day/s',   s: 604800 },
  { label: '10 day/s',  s: 864000 },
  { label: '30 day/s',  s: 2592000 },
  { label: '60 day/s',  s: 5184000 },
  { label: '90 day/s',  s: 7776000 },
  { label: '200 day/s', s: 17280000 },
  { label: '1 yr/s',    s: 31557600 }   /* one Julian year (365.25 days) per second */
];
const SPEEDS = SPEED_STEPS.map(x => x.s / (365.25 * 86400));
let speedIdx = SPEED_STEPS.findIndex(x => x.label === '1 day/s');   /* default speed */
let bodyPositions = [];
let selectedId = null;   /* id of the body whose details are in the info line, or null */
let phases = {};          /* starting orbital angle (radians) per body id, see computeDerived */

/* View zoom/pan for the three orbit views. k multiplies every orbit radius, (px,py) shifts the
   centre. viewC0 is the unpanned centre of the current view, so wheel zoom can keep the point
   under the cursor fixed. */
let viewK = 1, viewPX = 0, viewPY = 0;
let viewC0 = { x: 0, y: 0 };
function resetViewZoom() { viewK = 1; viewPX = 0; viewPY = 0; }   /* [{id,x,y,r,data}] — rebuilt every frame by the active view */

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

/* Starting angles. Bodies are spread round the star by the golden angle (137.5 degrees), so no
   two neighbours line up and the whole circle stays balanced. A per-system offset (from the
   title) keeps each system's layout different. A body can fix its own angle with phase0_deg,
   and a moon with a sky block takes its phases from that block so the orbit views and the sky
   view agree. */
const GOLDEN_DEG = 137.50776;
function titleHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
function bodyAngle(id, tY) { return (tY / periods[id]) * Math.PI * 2 + (phases[id] || 0); }

function computeDerived() {
  periods = {};
  bodyById = {};
  moonHosts = [];
  phases = {};
  const off = titleHash((SYSTEM.meta && SYSTEM.meta.title) || '');
  const D = Math.PI / 180;
  SYSTEM.bodies.forEach((b, idx) => {
    bodyById[b.id] = b;
    if (b.au > 0) periods[b.id] = keplerPeriodAU(b.au, SYSTEM.star.mass_solar);
    phases[b.id] = (b.phase0_deg != null ? b.phase0_deg : (idx + 1) * GOLDEN_DEG + off) * D;
    if (b.moons && b.moons.length) {
      moonHosts.push(b);
      b.moons.forEach((m, i) => {
        bodyById[m.id] = m;
        periods[m.id] = keplerPeriodMoon(m.km, b.mass_earth);
        phases[m.id] = (m.phase0_deg != null ? m.phase0_deg : (i + 1) * GOLDEN_DEG + 61 * (idx + 1) + off) * D;
        if (m.sky) {
          phases[m.id] = (m.sky.moonPhase0_deg || 0) * D;
          if (b.phase0_deg == null) phases[b.id] = (m.sky.hostLongitude0_deg || 0) * D;
        }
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
  if (id === selectedId) {   /* ring round the selected body */
    ctx.save(); ctx.strokeStyle = '#ffb240'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
