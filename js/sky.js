/* ═══════════════════════════════════════════════════════════════
   SKY — day/night and eclipse view for a tidally locked moon
   A moon opts in with a "sky" block (see data/palin-system.json):
     sky.inclination_deg      moon orbit inclination to the host's orbit round the star
     sky.hostLongitude0_deg   host longitude round the star at t = 0
     sky.moonPhase0_deg       moon phase round the host at t = 0
     sky.observer             {name, lat_deg, lon_deg} (lon 0 = sub-host point)
   The moon must have diam_km, the host diam_km, the star radius_solar.
   Model: circular orbits, orbit nodes fixed, star at infinity.
   Depends on: core.js, calendar.js (getImperialDate)
   ═══════════════════════════════════════════════════════════════ */

const AU_KM = 149597870.7, RSUN_KM = 695700;
const D2R = Math.PI / 180;

let skyObs = { name: '', lat: 0, lon: 0 };
let skyCache = null;

function skyMoons() {
  const out = [];
  SYSTEM.bodies.forEach(b => (b.moons || []).forEach(m => { if (m.sky) out.push({ host: b, moon: m }); }));
  return out;
}

function vadd(a, b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
function vsub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function vmul(a, k) { return [a[0]*k, a[1]*k, a[2]*k]; }
function vdot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function vcross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function vlen(a) { return Math.sqrt(vdot(a, a)); }
function vnorm(a) { const l = vlen(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
function angBetween(a, b) { return Math.acos(Math.max(-1, Math.min(1, vdot(a, b)))); }

/* Everything the sky view needs at time tY (years since epoch). */
function skyState(host, moon, tY, obs) {
  const sk = moon.sky, inc = sk.inclination_deg * D2R;
  const lamG = 2 * Math.PI * tY / periods[host.id] + (sk.hostLongitude0_deg || 0) * D2R;
  const th   = 2 * Math.PI * tY / periods[moon.id] + (sk.moonPhase0_deg || 0) * D2R;
  const s = [-Math.cos(lamG), -Math.sin(lamG), 0];                         /* direction to the star */
  const r = [Math.cos(th), Math.sin(th) * Math.cos(inc), Math.sin(th) * Math.sin(inc)]; /* moon from host */
  const xb = vmul(r, -1);                                                  /* toward the host */
  const zb = [0, -Math.sin(inc), Math.cos(inc)];                           /* spin axis = orbit normal */
  const yb = vcross(zb, xb);
  const lat = obs.lat * D2R, lon = obs.lon * D2R;
  const ob = [Math.cos(lat)*Math.cos(lon), Math.cos(lat)*Math.sin(lon), Math.sin(lat)];
  const up = vadd(vadd(vmul(xb, ob[0]), vmul(yb, ob[1])), vmul(zb, ob[2]));
  const rMoon = moon.diam_km / 2;
  const gvec = vsub(vmul(xb, moon.km), vmul(up, rMoon));                  /* observer to host centre */
  const gdist = vlen(gvec), g = vmul(gvec, 1 / gdist);
  const gRad = Math.asin(Math.min(1, (host.diam_km / 2) / gdist));
  const sRad = Math.asin(Math.min(1, SYSTEM.star.radius_solar * RSUN_KM / (host.au * AU_KM)));
  return { s, g, up, xb, yb, zb, gRad, sRad, gdist,
           sep: angBetween(g, s),
           sunEl: Math.asin(Math.max(-1, Math.min(1, vdot(s, up)))),
           gEl:   Math.asin(Math.max(-1, Math.min(1, vdot(g, up)))) };
}

/* Eclipses of the star by the host, seen from the observer, found by stepping forward. */
function findEclipses(host, moon, obs, t0, days, stepMin) {
  const out = [];
  const dt = stepMin / (60 * 24 * 365.25);
  const n = Math.ceil(days * 24 * 60 / stepMin);
  let cur = null;
  for (let i = 0; i <= n; i++) {
    const tt = t0 + i * dt;
    const st = skyState(host, moon, tt, obs);
    const overlap = st.sep < st.gRad + st.sRad && st.sunEl > -st.sRad && st.gEl > 0;
    if (overlap) {
      if (!cur) cur = { start: tt, end: tt, minSep: st.sep, total: false };
      cur.end = tt;
      if (st.sep < cur.minSep) cur.minSep = st.sep;
      if (st.sep < st.gRad - st.sRad) cur.total = true;
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}

function skyEclipseList(host, moon, tY) {
  const key = moon.id + '|' + skyObs.lat + '|' + skyObs.lon;
  const WINDOW = 120, REFRESH = 40;
  if (!skyCache || skyCache.key !== key || skyCache.sys !== SYSTEM ||
      tY < skyCache.t0 || tY > skyCache.t0 + REFRESH / 365.25) {
    const t0 = tY - 2 / 365.25;
    skyCache = { key, sys: SYSTEM, t0, list: findEclipses(host, moon, skyObs, t0, WINDOW, 2) };
  }
  return skyCache.list;
}

function fmtImp(tY) {
  const d = getImperialDate(tY);
  return d.year + '.' + String(d.dayOfYear).padStart(3, '0') + ' ' +
         String(d.hour).padStart(2, '0') + ':' + String(d.minute).padStart(2, '0');
}

function drawSkyView(moonId, tY) {
  const found = skyMoons().find(x => x.moon.id === moonId);
  if (!found) return;
  const { host, moon } = found;
  const dark = isDark();
  const textClr = dark ? '#bbb' : '#444', dim = dark ? '#777' : '#888';
  ctx.fillStyle = dark ? '#111' : '#f4f4f0';
  ctx.fillRect(0, 0, W, H);
  bodyPositions = [];

  const st = skyState(host, moon, tY, skyObs);

  /* local horizon frame: east, north, up */
  const up = st.up;
  let north = vsub(st.zb, vmul(up, vdot(st.zb, up)));
  if (vlen(north) < 1e-6) north = vsub(st.yb, vmul(up, vdot(st.yb, up)));
  north = vnorm(north);
  const east = vcross(north, up);
  const proj = v => {                       /* azimuthal equidistant from the zenith */
    const el = Math.asin(Math.max(-1, Math.min(1, vdot(v, up))));
    const az = Math.atan2(vdot(v, east), vdot(v, north));
    return { el, az, rad: (Math.PI / 2 - el) / (Math.PI / 2) };
  };

  /* ── sky dome ── */
  const cx = 250, cy = 262, R = 220;
  const dayF = Math.max(0, Math.min(1, (st.sunEl / D2R + 6) / 24));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  const mix = (a, b, f) => Math.round(a + (b - a) * f);
  g.addColorStop(0, `rgb(${mix(6,40,dayF)},${mix(6,22,dayF)},${mix(16,34,dayF)})`);
  g.addColorStop(0.6, `rgb(${mix(8,120,dayF)},${mix(8,64,dayF)},${mix(18,48,dayF)})`);
  g.addColorStop(1, `rgb(${mix(12,196,dayF)},${mix(10,110,dayF)},${mix(20,66,dayF)})`);
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = dark ? '#444' : '#999'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

  const place = v => { const p = proj(v); return { x: cx + R * p.rad * Math.sin(p.az), y: cy - R * p.rad * Math.cos(p.az), p }; };
  const pxPerRad = R / (Math.PI / 2);

  /* host disc with phase (lit fraction from observer) */
  const gp = place(st.g);
  const gr = Math.max(2, st.gRad * pxPerRad);
  const cosPsi = -vdot(st.g, st.s);
  const lit = (1 + cosPsi) / 2;
  ctx.beginPath(); ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2a22'; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(gp.x, gp.y, gr, 0, Math.PI * 2); ctx.clip();
  const sp0 = place(st.s);
  const ang = Math.atan2(sp0.y - gp.y, sp0.x - gp.x);
  ctx.translate(gp.x, gp.y); ctx.rotate(ang);
  ctx.beginPath(); ctx.ellipse(0, 0, gr, gr, 0, -Math.PI/2, Math.PI/2);
  ctx.ellipse(0, 0, gr * Math.abs(1 - 2 * lit), gr, 0, Math.PI/2, -Math.PI/2, lit < 0.5);
  ctx.fillStyle = '#d9a066'; ctx.fill();
  ctx.restore();

  /* star disc (drawn on top of the host, so a transit/eclipse reads correctly: star behind host) */
  const sp = place(st.s);
  const covered = st.sep < st.gRad + st.sRad;
  if (st.sunEl > -st.sRad) {
    ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(3, st.sRad * pxPerRad), 0, Math.PI * 2);
    ctx.fillStyle = '#ff7a45';
    if (!covered) ctx.fill(); else { ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1; }
  }
  /* horizon cardinal marks */
  ctx.restore();
  ctx.fillStyle = textClr; ctx.font = '11px system-ui';
  ctx.fillText('N', cx - 4, cy - R - 6); ctx.fillText('S', cx - 4, cy + R + 14);
  ctx.fillText('E', cx + R + 6, cy + 4); ctx.fillText('W', cx - R - 16, cy + 4);
  ctx.fillStyle = dim; ctx.font = '10px system-ui';
  ctx.fillText('Sky from ' + (skyObs.name || 'observer') + ' (zenith at centre, true angular sizes)', 20, 22);

  /* ── zoom inset around the host disc ── */
  const ix = 700, iy = H - 132, iw = 150, ih = 118;
  ctx.fillStyle = dark ? '#0b0b10' : '#202028';
  ctx.fillRect(ix, iy, iw, ih);
  const zoom = (iw * 0.45) / (st.gRad * 1.6);   /* px per radian */
  const icx = ix + iw / 2, icy = iy + ih / 2;
  const toHost = vnorm(st.g);
  const e1 = vnorm(vcross(up, toHost).every(c => c === 0) ? east : vcross(up, toHost));
  const e2 = vcross(toHost, e1);
  const local = v => [vdot(v, e1), vdot(v, e2)];
  ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
  ctx.beginPath(); ctx.arc(icx, icy, st.gRad * zoom, 0, Math.PI * 2); ctx.fillStyle = '#7a5a40'; ctx.fill();
  const ls = local(st.s);
  ctx.beginPath(); ctx.arc(icx + ls[0] * zoom, icy - ls[1] * zoom, st.sRad * zoom, 0, Math.PI * 2);
  ctx.fillStyle = '#ff7a45'; ctx.globalCompositeOperation = covered ? 'destination-over' : 'source-over';
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.arc(icx + ls[0] * zoom, icy - ls[1] * zoom, st.sRad * zoom, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,122,69,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = dim; ctx.font = '9px system-ui'; ctx.fillText('eclipse inset', ix, iy - 4);

  /* ── readout ── */
  const rx = 500;
  const ry0 = 128;
  const sunDeg = st.sunEl / D2R, gDeg = st.gEl / D2R;
  const dayLen = 48;
  let h = Math.atan2(vdot(st.s, st.yb), vdot(st.s, st.xb));    /* star azimuth in the locked frame */
  h = (skyObs.lon * D2R) - h;
  let frac = 0.5 + h / (2 * Math.PI); frac -= Math.floor(frac);
  const hh = Math.floor(frac * dayLen), mm = Math.floor((frac * dayLen - hh) * 60);
  const state = sunDeg > 0 ? 'DAY' : (sunDeg > -6 ? 'TWILIGHT' : 'NIGHT');
  const eclNow = covered && st.sunEl > 0 && st.gEl > 0;

  let y = ry0;
  const line = (txt, clr, font) => { ctx.fillStyle = clr || textClr; ctx.font = font || '13px system-ui'; ctx.fillText(txt, rx, y); y += 20; };
  line(moon.name + ' sky, observer ' + (skyObs.name || '') + ' (' + skyObs.lat + '\u00b0, ' + skyObs.lon + '\u00b0)', dark ? '#eee' : '#111', '500 14px system-ui');
  line('Imperial ' + fmtImp(tY), textClr);
  line(state + ',  sun elevation ' + sunDeg.toFixed(1) + '\u00b0', state === 'DAY' ? '#f0b060' : textClr);
  line('Solar time ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' (' + dayLen + ' h day, noon 24:00)');
  line(host.shortName + ' elevation ' + gDeg.toFixed(1) + '\u00b0, ' + (st.gRad / D2R * 2).toFixed(1) + '\u00b0 across, ' + Math.round(lit * 100) + '% lit');
  line('Star ' + (st.sRad / D2R * 2).toFixed(2) + '\u00b0 across');
  line(eclNow ? ('ECLIPSE IN PROGRESS' + (st.sep < st.gRad - st.sRad ? ' (total)' : ' (partial)')) : 'No eclipse now', eclNow ? '#ff8a60' : dim, '500 13px system-ui');
  y += 6;
  line('Next eclipses from here (Imperial date, duration):', dim, '11px system-ui');
  const list = skyEclipseList(host, moon, tY).filter(e => e.end > tY).slice(0, 5);
  if (!list.length) line('none in the next ~120 days from this spot', dim);
  list.forEach(e => {
    const mins = Math.round((e.end - e.start) * 365.25 * 24 * 60) + 2;
    line(fmtImp(e.start) + '   ' + mins + ' min   ' + (e.total ? 'total' : 'partial'), textClr, '12px monospace');
  });
}
