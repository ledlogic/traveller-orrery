/* ═══════════════════════════════════════════════════════════════
   RENDER — the three canvas views (system / inner / moon detail)
   Depends on: core.js (ctx, W, H, SYSTEM, periods, bodyById, logMap,
   registerBody, isDark)
   ═══════════════════════════════════════════════════════════════ */

function drawBody(x, y, r, color, label, labelColor, bold) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (label) {
    ctx.fillStyle = labelColor;
    ctx.font = (bold ? '500 ' : '') + '11px system-ui';
    ctx.fillText(label, x + r + 3, y + 4);
  }
}

function drawOrbit(cx, cy, r, color, lineWidth) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth || 0.5;
  ctx.stroke();
}

/* ═══════════════════════════════════════════════════════════════
   VIEW 1 — Full system, log scale
   ═══════════════════════════════════════════════════════════════ */
function drawSystemView(tY) {
  const dark = isDark();
  const bg = dark ? '#111' : '#f4f4f0';
  const orbitClr = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const textClr  = dark ? '#bbb' : '#444';
  const mutedClr = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
  const v = SYSTEM.view;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  bodyPositions = [];

  const cx0 = W * 0.13, cy0 = H / 2;
  viewC0 = { x: cx0, y: cy0 };
  const cx = cx0 + viewPX, cy = cy0 + viewPY;
  const minPx = cx0 + 22, maxPx = W - 14;
  const beyondRange = [];

  SYSTEM.bodies.forEach(b => {
    if (b.au === 0) return;
    if (b.au > v.logMaxAU) beyondRange.push(b);
    const displayAU = Math.min(b.au, v.logMaxAU);
    const orbitR = (logMap(displayAU, v.logMinAU, v.logMaxAU, minPx, maxPx) - cx0) * viewK;

    drawOrbit(cx, cy, orbitR, orbitClr);

    const angle = bodyAngle(b.id, tY);
    const bx = cx + orbitR * Math.cos(angle);
    const by = cy + orbitR * Math.sin(angle);

    const shortName = b.shortName || b.name.split(' ')[0];
    const showLabel = b.au <= (v.innerAuLimit + 0.1) || b.type === 'star';
    drawBody(bx, by, b.r, b.color, showLabel ? shortName : '', textClr, false);
    registerBody(b.id, bx, by, b.r, b);

    if (b.moons && b.moons.length) {
      const maxMoonR = 28, minMoonR = b.r + 4;
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, maxMoonR + 4, 0, Math.PI * 2);
      ctx.clip();
      b.moons.forEach((m, i) => {
        const frac = (i + 1) / (b.moons.length + 1);
        const mOff = minMoonR + frac * (maxMoonR - minMoonR);
        const mAngle = bodyAngle(m.id, tY);
        const mx = bx + mOff * Math.cos(mAngle), my = by + mOff * Math.sin(mAngle);
        drawOrbit(bx, by, mOff, dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)');
        drawBody(mx, my, 2.5, m.color, '', '', false);
        registerBody(m.id, mx, my, 2.5, m);
      });
      ctx.restore();
    }
  });

  drawBody(cx, cy, SYSTEM.star.r, SYSTEM.star.color, SYSTEM.star.class, textClr, false);
  registerBody('star', cx, cy, SYSTEM.star.r, { name: SYSTEM.star.name, uwp:'\u2014', desc: SYSTEM.star.desc });

  ctx.fillStyle = mutedClr;
  ctx.font = '10px system-ui';
  const axisSteps = [v.logMinAU, v.logMinAU*3, v.logMinAU*10, v.logMaxAU*0.1, v.logMaxAU*0.5, v.logMaxAU]
    .filter((v2,i,arr)=>arr.indexOf(v2)===i);
  axisSteps.forEach(val => {
    const px = cx + (logMap(val, v.logMinAU, v.logMaxAU, minPx, maxPx) - cx0) * viewK;
    if (px < 0 || px > W - 30) return;
    ctx.fillText((val >= 1 ? Math.round(val) : val.toFixed(2)) + ' AU', px - 10, H - 6);
  });

  if (beyondRange.length) {
    const txt = beyondRange.map(b => (b.shortName||b.name) + ' (' + b.au + ' AU)').join(' / ');
    ctx.fillText(txt + ' beyond chart range \u2192', cx0 + 20, 16);
  }
}

/* ═══════════════════════════════════════════════════════════════
   VIEW 2 — Inner system, linear scale
   ═══════════════════════════════════════════════════════════════ */
function drawInnerView(tY) {
  const dark = isDark();
  const bg = dark ? '#111' : '#f4f4f0';
  const orbitClr = dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
  const textClr = dark ? '#bbb' : '#444';
  const v = SYSTEM.view;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  bodyPositions = [];

  viewC0 = { x: W / 2, y: H / 2 };
  const cx = W / 2 + viewPX, cy = H / 2 + viewPY;
  const SCALE = (Math.min(W, H) * 0.42) / v.innerAuLimit * viewK;
  const inner = SYSTEM.bodies.filter(b => b.au > 0 && b.au <= v.innerAuLimit);

  inner.forEach(b => {
    const orbitR = b.au * SCALE;
    drawOrbit(cx, cy, orbitR, orbitClr);

    const angle = bodyAngle(b.id, tY);
    const bx = cx + orbitR * Math.cos(angle), by = cy + orbitR * Math.sin(angle);
    const shortName = b.shortName || b.name.split(' ')[0];

    drawBody(bx, by, b.r, b.color, shortName, textClr, false);
    registerBody(b.id, bx, by, b.r, b);

    if (b.moons && b.moons.length) {
      const kms = b.moons.map(m => m.km);
      const logMin = Math.log(Math.min(...kms));
      const logMax = Math.log(Math.max(...kms) * 1.3);
      const distToStar = Math.sqrt((bx - cx) * (bx - cx) + (by - cy) * (by - cy));
      const maxMoonPx = Math.min(distToStar * 0.55, 75);
      const minMoonPx = b.r + 8;
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, maxMoonPx + 6, 0, Math.PI * 2);
      ctx.clip();
      b.moons.forEach((m, i) => {
        const logV = Math.log(m.km);
        const frac = (logV - logMin) / (logMax - logMin || 1);
        const moonR = minMoonPx + frac * (maxMoonPx - minMoonPx);
        const mAngle = bodyAngle(m.id, tY);
        const mx = bx + moonR * Math.cos(mAngle), my = by + moonR * Math.sin(mAngle);

        drawOrbit(bx, by, moonR, m.highlight
          ? (dark ? 'rgba(160,102,204,0.35)' : 'rgba(140,80,200,0.25)')
          : orbitClr, m.highlight ? 1 : 0.5);

        drawBody(mx, my, m.r * 0.75, m.color, m.name, m.highlight ? '#a066cc' : textClr, !!m.highlight);
        registerBody(m.id, mx, my, m.r * 0.75, m);
      });
      ctx.restore();
    }
  });

  drawBody(cx, cy, SYSTEM.star.r, SYSTEM.star.color, '', textClr, false);
  ctx.fillStyle = textClr;
  ctx.font = '11px system-ui';
  ctx.fillText(SYSTEM.star.class, cx - 12, cy + 30);
  registerBody('star', cx, cy, SYSTEM.star.r, { name: SYSTEM.star.name, uwp:'\u2014', desc: SYSTEM.star.desc });

  ctx.fillStyle = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.18)';
  ctx.font = '10px system-ui';
  [0.25, 0.5, 0.75, 1.0].forEach(f => {
    const val = f * v.innerAuLimit;
    ctx.fillText(val.toFixed(2) + ' AU', cx + val * SCALE - 12, cy - 4);
  });
}

/* ═══════════════════════════════════════════════════════════════
   VIEW 3 — Moon detail view for a chosen host body
   ═══════════════════════════════════════════════════════════════ */
function drawMoonView(hostId, tY) {
  const host = bodyById[hostId];
  if (!host || !host.moons) return;
  const dark = isDark();
  const bg = dark ? '#111' : '#f4f4f0';
  const orbitClr = dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
  const textClr = dark ? '#bbb' : '#444';
  const monoClr = dark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  bodyPositions = [];

  viewC0 = { x: W / 2, y: H / 2 };
  const cx = W / 2 + viewPX, cy = H / 2 + viewPY;
  const maxR = Math.min(W, H) * 0.44;
  const kms = host.moons.map(m => m.km);
  const logMin = Math.log(Math.min(...kms));
  const logMax = Math.log(Math.max(...kms) * 1.25);

  host.moons.forEach((m, i) => {
    const logV = Math.log(m.km);
    const frac = host.moons.length === 1 ? 0.55 : (logV - logMin) / (logMax - logMin || 1);
    const orbitR = (30 + frac * (maxR - 30)) * viewK;
    const mAngle = bodyAngle(m.id, tY);
    const mx = cx + orbitR * Math.cos(mAngle), my = cy + orbitR * Math.sin(mAngle);

    drawOrbit(cx, cy, orbitR, m.highlight
      ? (dark ? 'rgba(160,102,204,0.4)' : 'rgba(140,80,200,0.25)')
      : orbitClr, m.highlight ? 1.2 : 0.7);

    drawBody(mx, my, m.r, m.color, m.name + (m.highlight ? ' \u2605' : ''),
      m.highlight ? '#a066cc' : textClr, !!m.highlight);
    registerBody(m.id, mx, my, m.r, m);

    ctx.fillStyle = monoClr;
    ctx.font = '10px monospace';
    ctx.fillText(m.km.toLocaleString() + ' km', cx + orbitR + 3, cy + 3);
  });

  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fillStyle = host.color;
  ctx.fill();
  ctx.fillStyle = textClr;
  ctx.font = '12px system-ui';
  ctx.fillText(host.name, cx - host.name.length * 3, cy + 36);
  registerBody(host.id, cx, cy, 22, host);

  ctx.fillStyle = monoClr;
  ctx.font = '10px system-ui';
  ctx.fillText('Orbital distances log-scaled  \u00b7  Click a moon for details  \u00b7  Scroll to zoom, drag to pan', 10, 16);
}
