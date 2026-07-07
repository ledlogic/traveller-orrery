/* ═══════════════════════════════════════════════════════════════
   INTERACTION — canvas click/hover, and the animation loop
   Depends on: core.js (canvas, W, H, bodyPositions, periods, t,
   paused, speedIdx, SPEEDS, view), render.js (drawSystemView etc.),
   calendar.js (drawCalendar, drawImperialDate)
   ═══════════════════════════════════════════════════════════════ */

canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  for (let i = bodyPositions.length - 1; i >= 0; i--) {
    const b = bodyPositions[i];
    const dx = mx - b.x, dy = my - b.y;
    if (dx*dx + dy*dy < b.r * b.r) {
      const dist = b.data.au ? b.data.au + ' AU from primary'
                 : b.data.km ? b.data.km.toLocaleString() + ' km from parent'
                 : '';
      const period = periods[b.id]
        ? (periods[b.id] < 0.01 ? (periods[b.id]*365.25).toFixed(2)+' days' : periods[b.id].toFixed(3)+' years')
        : '';
      document.getElementById('info').innerHTML =
        `<span class="name">${b.data.name}</span> &nbsp;<span class="uwp">${b.data.uwp||''}</span><br>`
        + `<span class="muted">${b.data.desc||''}</span>`
        + (dist ? `&nbsp;\u00b7&nbsp;<span class="muted">${dist}</span>` : '')
        + (period ? `&nbsp;\u00b7&nbsp;<span class="muted">Period: ${period}</span>` : '');
      return;
    }
  }
});

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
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
