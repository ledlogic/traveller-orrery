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
    span.innerHTML = `<span class="dot" style="background:${color}"></span>${label}`;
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
  buildViewOptions();
  buildLegend();
  document.getElementById('title').textContent = SYSTEM.meta.title;
  document.getElementById('pageTitle').textContent = SYSTEM.meta.title;
  document.getElementById('credit').textContent = SYSTEM.meta.creditNote || '';
  document.getElementById('loadErr').style.display = 'none';
  t = 0;
}

document.getElementById('viewSel').addEventListener('change', e => { view = e.target.value; });
document.getElementById('speed').addEventListener('input', e => {
  speedIdx = +e.target.value;
  const labels = ['Paused','1 hr/s','1 day/s','10 day/s','50 day/s','200 day/s'];
  document.getElementById('speedLbl').textContent = labels[speedIdx];
});
document.getElementById('pauseBtn').addEventListener('click', () => {
  paused = !paused;
  document.getElementById('pauseBtn').textContent = paused ? 'Play' : 'Pause';
});

let defaultSystemCache = null;
function loadDefaultSystem() {
  if (defaultSystemCache) { initSystem(defaultSystemCache); return; }
  fetch('data/dingir-system.json')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => { defaultSystemCache = data; initSystem(data); })
    .catch(err => {
      // Most likely cause: the file was opened directly (file://) rather than
      // served over http(s), and the browser blocks fetch() of local files.
      // Serve the folder locally (e.g. `python3 -m http.server` from
      // traveller-orrery/) or use the loader button to pick
      // data/dingir-system.json by hand.
      const box = document.getElementById('loadErr');
      box.textContent = 'Could not auto-load data/dingir-system.json (' + err.message + '). ' +
        'If you opened this file directly (file://), your browser is blocking local fetches \u2014 ' +
        'either serve this folder over http (e.g. "python3 -m http.server") or use ' +
        '"Load system or generator export\u2026" above and pick data/dingir-system.json by hand.';
      box.style.display = 'block';
    });
}
document.getElementById('resetBtn').addEventListener('click', loadDefaultSystem);

document.getElementById('sysFile').addEventListener('change', e => {
  const file = e.target.files[0];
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
      initSystem(data);
    } catch (err) {
      const box = document.getElementById('loadErr');
      box.textContent = 'Could not load system: ' + err.message;
      box.style.display = 'block';
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

/* ═══════════════════════════════════════════════════════════════
   ENGINE KICKOFF
   ═══════════════════════════════════════════════════════════════ */
loadDefaultSystem();
requestAnimationFrame(loop);
