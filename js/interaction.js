/* ═══════════════════════════════════════════════════════════════
   INTERACTION — canvas click/hover, and the animation loop
   Depends on: core.js (canvas, W, H, bodyPositions, periods, t,
   paused, speedIdx, SPEEDS, view), render.js (drawSystemView etc.),
   calendar.js (drawCalendar, drawImperialDate)
   ═══════════════════════════════════════════════════════════════ */

/* ── Zoom and pan for the three orbit views (not the sky view) ── */
function isOrbitView() { return view === 'system' || view === 'inner' || view.startsWith('moons:'); }
let dragging = null, dragMoved = false;

canvas.addEventListener('wheel', e => {
  if (!isOrbitView()) return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  const nk = Math.min(80, Math.max(0.2, viewK * Math.exp(-e.deltaY * 0.0015)));
  const r = nk / viewK;
  viewPX = (mx - viewC0.x) - r * (mx - viewC0.x - viewPX);
  viewPY = (my - viewC0.y) - r * (my - viewC0.y - viewPY);
  viewK = nk;
}, { passive: false });

canvas.addEventListener('mousedown', e => {
  if (!isOrbitView()) return;
  dragging = { x: e.clientX, y: e.clientY, px: viewPX, py: viewPY };
  dragMoved = false;
});
window.addEventListener('mouseup', () => { dragging = null; });
canvas.addEventListener('dblclick', () => { if (isOrbitView()) resetViewZoom(); });

/* Info line. selectedId (core.js) is the body shown; null shows the hint at 0.25 opacity. */
const HINT = 'Click any body to see details. In the orbit views, scroll to zoom, drag to pan and double-click to reset.';
function showBody(b) {
  const dist = b.data.au ? b.data.au + ' AU from primary'
             : b.data.km ? b.data.km.toLocaleString() + ' km from parent'
             : '';
  const period = periods[b.id]
    ? (periods[b.id] < 0.01 ? (periods[b.id]*365.25).toFixed(2)+' days' : periods[b.id].toFixed(3)+' years')
    : '';
  const info = document.getElementById('info'), dot = '&nbsp;\u00b7&nbsp;';
  selectedId = b.id;
  info.innerHTML =
    `<span class="name">${b.data.name}</span> &nbsp;<span class="uwp">${b.data.uwp||''}</span>`
    + (b.data.desc ? dot + `<span class="muted">${b.data.desc}</span>` : '')
    + (dist ? dot + `<span class="muted">${dist}</span>` : '')
    + (period ? dot + `<span class="muted">Period: ${period}</span>` : '');
  info.title = info.textContent;   /* one line tall, so the full text is in the tooltip */
}
function clearSelection() {
  selectedId = null;
  const info = document.getElementById('info');
  info.innerHTML = '<span class="hintText">' + HINT + '</span>';
  info.title = HINT;
}
/* Left and right arrows step through the bodies in the current view. */
function stepSelection(dir) {
  const n = bodyPositions.length;
  if (!n) return;
  const i = bodyPositions.findIndex(b => b.id === selectedId);
  showBody(bodyPositions[i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n]);
}
document.getElementById('prevBody').addEventListener('click', () => stepSelection(-1));
document.getElementById('nextBody').addEventListener('click', () => stepSelection(1));

canvas.addEventListener('click', e => {
  if (dragMoved) { dragMoved = false; return; }
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  for (let i = bodyPositions.length - 1; i >= 0; i--) {
    const b = bodyPositions[i];
    const dx = mx - b.x, dy = my - b.y;
    if (dx*dx + dy*dy < b.r * b.r) { showBody(b); return; }
  }
  clearSelection();   /* click off any world or moon */
});

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  if (dragging) {
    const dx = (e.clientX - dragging.x) * (W / rect.width), dy = (e.clientY - dragging.y) * (H / rect.height);
    if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true;
    if (dragMoved) { viewPX = dragging.px + dx; viewPY = dragging.py + dy; }
  }
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  let hit = false;
  for (const b of bodyPositions) {
    const dx = mx - b.x, dy = my - b.y;
    if (dx*dx + dy*dy < b.r * b.r) { hit = true; break; }
  }
  canvas.style.cursor = hit ? 'pointer' : 'default';
});

/* ═══════════════════════════════════════════════════════════════
   ANIMATION LOOP
   ═══════════════════════════════════════════════════════════════ */
function draw(tY) {
  if (!SYSTEM) return; // still fetching the default system, or the fetch failed
  if (view === 'system') drawSystemView(tY);
  else if (view === 'inner') drawInnerView(tY);
  else if (view.startsWith('moons:')) drawMoonView(view.slice(6), tY);
  else if (view.startsWith('sky:')) drawSkyView(view.slice(4), tY);
  drawCalendar(W);
  drawImperialDate(W);
}

function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!paused) t += dt * SPEEDS[speedIdx];
  draw(t);
  requestAnimationFrame(loop);
}
