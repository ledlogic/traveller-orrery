/* ═══════════════════════════════════════════════════════════════
   UI — dropdown/legend building, initSystem, control wiring, and
   the file-load pipeline (auto-detects generator exports vs. plain
   SYSTEM json and routes through converter.js when needed).
   Depends on: core.js, converter.js. Must load last, before
   engine kickoff at the bottom of this file.
   ═══════════════════════════════════════════════════════════════ */

function addOption(sel, value, label) {
  const opt = document.createElement('option');
  opt.value = value; opt.textContent = label;
  sel.appendChild(opt);
}

function buildViewOptions() {
  const sel = document.getElementById('viewSel');
  sel.innerHTML = '';
  addOption(sel, 'system', 'Full system (log scale)');
  addOption(sel, 'inner', 'Inner system (0\u2013' + SYSTEM.view.innerAuLimit + ' AU)');
  moonHosts.forEach(b => addOption(sel, 'moons:' + b.id, b.name + ' moons'));
  skyMoons().forEach(x => addOption(sel, 'sky:' + x.moon.id, x.moon.name + ' sky: day, night, eclipses'));
  view = 'system';
  sel.value = 'system';
}

const TYPE_LABELS = {
  star: 'Star', gas: 'Gas giant', rock: 'Rock / rad / ice',
  inferno: 'Inferno', highlight: 'Featured world', ocean: 'Ocean / hospitable'
};
function buildLegend() {
  const seen = new Set();
  const el = document.getElementById('legend');
  el.innerHTML = '';
  const add = (color, label) => {
    const key = color + '|' + label;
    if (seen.has(key)) return;
    seen.add(key);
    const span = document.createElement('span');
    span.innerHTML = `<span class="lamp" style="--c:${color}"></span><span class="silk">${label}</span>`;
    el.appendChild(span);
  };
  add(SYSTEM.star.color, 'Star');
  SYSTEM.bodies.forEach(b => {
    add(b.color, TYPE_LABELS[b.type] || b.type);
    (b.moons||[]).forEach(m => add(m.color, m.highlight ? 'Featured world' : (TYPE_LABELS[m.type] || m.type)));
  });
}

function initSystem(data) {
  SYSTEM = data;
  computeDerived();
  clearSelection();
  buildViewOptions();
  buildLegend();
  document.getElementById('title').textContent = SYSTEM.meta.title;
  document.getElementById('pageTitle').textContent = SYSTEM.meta.title;
  document.getElementById('credit').textContent = SYSTEM.meta.creditNote || '';
  document.getElementById('loadErr').style.display = 'none';
  t = 0;
  startT = 0;
  resetViewZoom();
  syncSkyControls();
}

function syncSkyControls() {
  const on = view.startsWith('sky:');
  document.getElementById('skyCtl').style.display = on ? 'inline' : 'none';
  if (on) {
    const f = skyMoons().find(x => x.moon.id === view.slice(4));
    if (f && skyObs.name !== (f.moon.sky.observer || {}).name) {
      const o = f.moon.sky.observer || { name: '', lat_deg: 0, lon_deg: 0 };
      skyObs = { name: o.name, lat: o.lat_deg, lon: o.lon_deg };
      document.getElementById('skyLat').value = skyObs.lat;
      document.getElementById('skyLon').value = skyObs.lon;
    }
  }
}
document.getElementById('viewSel').addEventListener('change', e => { view = e.target.value; resetViewZoom(); syncSkyControls(); });
['skyLat','skyLon'].forEach(id => document.getElementById(id).addEventListener('input', () => {
  const la = parseFloat(document.getElementById('skyLat').value), lo = parseFloat(document.getElementById('skyLon').value);
  if (!isNaN(la)) skyObs.lat = Math.max(-90, Math.min(90, la));
  if (!isNaN(lo)) skyObs.lon = lo;
  skyObs.name = skyObs.name || 'observer';
}));
const speedSlider = document.getElementById('speed');
speedSlider.min = 0;
speedSlider.max = SPEED_STEPS.length - 1;
speedSlider.value = speedIdx;
document.getElementById('speedLbl').textContent = SPEED_STEPS[speedIdx].label;
speedSlider.addEventListener('input', e => {
  speedIdx = +e.target.value;
  document.getElementById('speedLbl').textContent = SPEED_STEPS[speedIdx].label;
});
/* Cassette-style transport: Play and Pause are separate keys, and the one that
   matches the current state is latched down (class "on"). Pause works as a
   toggle, like a deck's pause key: press it again to release and resume. */
function setPaused(p) {
  paused = p;
  const play = document.getElementById('playBtn'), pause = document.getElementById('pauseBtn');
  play.classList.toggle('on', !paused);
  pause.classList.toggle('on', paused);
  play.setAttribute('aria-pressed', String(!paused));
  pause.setAttribute('aria-pressed', String(paused));
}
document.getElementById('playBtn').addEventListener('click', () => setPaused(false));
document.getElementById('pauseBtn').addEventListener('click', () => setPaused(!paused));
/* Start state: START_PAUSED in core.js, overridden by ?paused=1 or ?paused=0 */
(function () {
  const q = new URLSearchParams(location.search).get('paused');
  setPaused(q === null ? START_PAUSED : !(q === '0' || q === 'false'));
})();

/* ── System picker (first screen) ─────────────────────────────
   data/systems.json is the index: one entry per system with its
   name, sector, hex, UWP, optional seed, and a "tw" object of
   Traveller Worlds query parameters. Add a system by dropping its
   JSON in data/ and adding an entry there. ─────────────────── */
let systemIndex = [];

function travellerWorldsUrl(tw) {
  const p = new URLSearchParams();
  Object.keys(tw).forEach(k => {
    const v = tw[k];
    if (Array.isArray(v)) v.forEach(x => p.append(k, x));
    else p.append(k, v);
  });
  return 'https://www.travellerworlds.com/?' + p.toString();
}

function showPickerError(msg) {
  const box = document.getElementById('pickErr');
  box.textContent = msg; box.style.display = 'block';
}

function showPicker(canClose) {
  document.getElementById('picker').classList.remove('hidden');
  document.getElementById('pickClose').style.display = canClose ? 'inline-block' : 'none';
}
function hidePicker() { document.getElementById('picker').classList.add('hidden'); }

/* Start date. t counts years since the system's epoch (the scenario date the orbital
   phases are set for). Picking another Imperial year or day moves t, so bodies sit where
   they would be at that date, and the date boxes read the chosen date. */
function setStartDate(year, day) {
  const e = SYSTEM.epoch;
  const y = Number.isFinite(year) ? Math.round(year) : e.imperialYear;
  const d = Number.isFinite(day) ? Math.min(365, Math.max(1, Math.round(day))) : e.imperialDay;
  t = ((y - e.imperialYear) * 365 + (d - e.imperialDay)) / 365.25;
  startT = t;
  document.getElementById('startYear').value = y;
  document.getElementById('startDay').value = d;
}
/* The start date boxes live in a dialog behind the "Edit start dt" key. Go and
   Scenario date apply the date and close it; Close and Esc leave the date alone. */
const startDlg = document.getElementById('startDlg');
document.getElementById('startEdit').addEventListener('click', () => {
  if (typeof startDlg.showModal === 'function') startDlg.showModal(); else startDlg.setAttribute('open', '');
});
document.getElementById('startForm').addEventListener('submit', e => {
  e.preventDefault();
  setStartDate(parseInt(document.getElementById('startYear').value, 10), parseInt(document.getElementById('startDay').value, 10));
  startDlg.close();
});
document.getElementById('startReset').addEventListener('click', () => {
  setStartDate(SYSTEM.epoch.imperialYear, SYSTEM.epoch.imperialDay);
  startDlg.close();
});
document.getElementById('startCancel').addEventListener('click', () => startDlg.close());
/* a click on the dimmed backdrop closes it too */
startDlg.addEventListener('click', e => { if (e.target === startDlg) startDlg.close(); });

function openSystemEntry(entry, year) {
  fetch(entry.file)
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => {
      skyObs = { name: '', lat: 0, lon: 0 };
      initSystem(data);
      const y = Number.isFinite(year) ? year : data.epoch.imperialYear;
      setStartDate(y, data.epoch.imperialDay);
      document.querySelectorAll('.pcard').forEach(c => c.classList.toggle('sel', c.dataset.id === entry.id));
      hidePicker();
      try {
        history.replaceState(null, '', '?system=' + encodeURIComponent(entry.id) + (y !== data.epoch.imperialYear ? '&year=' + y : ''));
      } catch (e) {}
    })
    .catch(err => showPickerError('Could not load ' + entry.file + ' (' + err.message + '). ' +
      'If you opened index.html directly (file://), the browser blocks local fetches. Serve this folder over http ' +
      '(for example "python3 -m http.server") or use "Load system or generator export\u2026" and pick the file by hand.'));
}

function metaLine(label, value) {
  return value ? '<div><b>' + label + '</b> ' + value + '</div>' : '';
}
function esc(x) { const d = document.createElement('div'); d.textContent = x; return d.innerHTML; }

function buildPicker() {
  const grid = document.getElementById('pickGrid');
  grid.innerHTML = '';
  /* plain A to Z by name, whatever order data/systems.json lists them in */
  [...systemIndex].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })).forEach(e => {
    const card = document.createElement('div');
    card.className = 'pcard';
    card.dataset.id = e.id;
    const where = [e.sector, e.hex ? 'hex ' + e.hex : '', e.subsector ? e.subsector + ' subsector' : ''].filter(Boolean).join(', ');
    card.innerHTML =
      '<div class="pname"><button type="button" class="pkey">' + esc(e.name) + '</button></div>' +
      '<div class="pwhere">' + esc(where) + '</div>' +
      '<div class="puwp">' + esc(e.uwp) + '</div>' +
      '<div class="pmeta">' +
        metaLine('Seed', e.seed ? esc(e.seed) : '') +
        metaLine('Stars', e.stars ? esc(e.stars) : '') +
      '</div>' +
      (e.note ? '<div class="pnote">' + esc(e.note) + '</div>' : '') +
      '<label class="pyear">Start Imperial year <input type="number" class="yr" min="0" max="9999" step="1" value="' + (e.scenarioYear || '') + '">' +
        '<span class="hint">scenario year ' + (e.scenarioYear || '') + '</span></label>' +
      '<div class="pbtns"></div>';
    const btns = card.querySelector('.pbtns');
    /* the system name is the key that opens the orrery */
    const open = card.querySelector('.pkey');
    if (e.file) open.addEventListener('click', () => {
      const v = parseInt(card.querySelector('input.yr').value, 10);
      openSystemEntry(e, Number.isFinite(v) ? v : undefined);
    });
    else { open.disabled = true; open.title = 'No orbit data for this system yet'; open.style.opacity = '0.4'; open.style.cursor = 'not-allowed'; }
    if (e.tw) {
      const a = document.createElement('a');
      a.className = 'twlink'; a.textContent = 'Traveller Worlds \u2197';
      a.href = travellerWorldsUrl(e.tw); a.target = '_blank'; a.rel = 'noopener noreferrer';
      btns.appendChild(a);
    }
    grid.appendChild(card);
  });
}

function loadSystemIndex() {
  fetch('data/systems.json')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(idx => {
      systemIndex = idx.systems || [];
      buildPicker();
      const want = new URLSearchParams(location.search).get('system');
      const hit = want && systemIndex.find(x => x.id === want);
      if (hit) {
        const yr = parseInt(new URLSearchParams(location.search).get('year'), 10);
        openSystemEntry(hit, Number.isFinite(yr) ? yr : undefined);
      }
    })
    .catch(err => showPickerError('Could not load data/systems.json (' + err.message + '). ' +
      'If you opened index.html directly (file://), the browser blocks local fetches. Serve this folder over http ' +
      '(for example "python3 -m http.server") or use "Load system or generator export\u2026" and pick a file by hand.'));
}

document.getElementById('systemsBtn').addEventListener('click', () => showPicker(true));
document.getElementById('pickClose').addEventListener('click', hidePicker);

/* ── Loading a system file by hand (generator export or SYSTEM json) ── */
function handleSystemFile(file, onError) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      // Strip a UTF-8 BOM if present (common in exports saved from Windows tools)
      const text = reader.result.replace(/^\uFEFF/, '');
      const parsed = JSON.parse(text);
      let data;
      if (looksLikeGeneratorExport(parsed)) {
        data = convertGeneratorExport(parsed);
      } else if (parsed.star && parsed.bodies) {
        data = parsed;
      } else {
        throw new Error('Unrecognized format \u2014 expected either a SYSTEM json (see system-template.json) or a raw generator export (has "orbitSets").');
      }
      skyObs = { name: '', lat: 0, lon: 0 };
      initSystem(data);
      setStartDate(data.epoch.imperialYear, data.epoch.imperialDay);
      hidePicker();
    } catch (err) {
      onError('Could not load system: ' + err.message);
    }
  };
  reader.readAsText(file);
}
function mainPageError(msg) {
  const box = document.getElementById('loadErr');
  box.textContent = msg; box.style.display = 'block';
}
document.getElementById('sysFile').addEventListener('change', e => {
  handleSystemFile(e.target.files[0], mainPageError);
  e.target.value = '';
});
document.getElementById('pickFileInput').addEventListener('change', e => {
  handleSystemFile(e.target.files[0], showPickerError);
  e.target.value = '';
});

/* ═══════════════════════════════════════════════════════════════
   ENGINE KICKOFF
   ═══════════════════════════════════════════════════════════════ */
document.querySelectorAll('.ver').forEach(e => { e.textContent = 'Traveller Orrery v' + APP_VERSION; });
loadSystemIndex();
requestAnimationFrame(loop);
