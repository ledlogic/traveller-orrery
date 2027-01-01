/* ═══════════════════════════════════════════════════════════════
   KNOBS — the Volume, Bass and Treble knobs, the Space bass key and the Power key on the picker.
   They are for show: they turn when you drag them, scroll over them,
   or use the arrow keys, and they are connected to nothing.
   Depends on: the .knobwrap elements in index.html. No other file uses this.
   ═══════════════════════════════════════════════════════════════ */

(function () {
  const SWEEP = 270;   /* degrees of travel, from 7 o'clock to 5 o'clock */

  function ticks() {
    let out = '';
    for (let i = 0; i <= 10; i++) {
      const a = (-SWEEP / 2 + i * SWEEP / 10) * Math.PI / 180;
      const major = i === 0 || i === 5 || i === 10;
      const r1 = major ? 39 : 42, r2 = 48;
      out += '<line class="' + (major ? 'major' : '') + '" x1="' + (Math.sin(a) * r1).toFixed(2) + '" y1="' + (-Math.cos(a) * r1).toFixed(2) +
             '" x2="' + (Math.sin(a) * r2).toFixed(2) + '" y2="' + (-Math.cos(a) * r2).toFixed(2) + '"/>';
    }
    return out;
  }

  function build(host) {
    const label = host.dataset.label || 'Knob';
    let value = Math.min(1, Math.max(0, parseFloat(host.dataset.start)));
    if (!Number.isFinite(value)) value = 0.5;

    host.innerHTML =
      '<div class="knob" role="slider" tabindex="0" aria-label="' + label + ' (decorative, does nothing)" aria-valuemin="0" aria-valuemax="10">' +
        '<svg class="kscale" viewBox="-50 -50 100 100" aria-hidden="true">' + ticks() + '</svg>' +
        '<div class="kcap"><div class="kind"></div></div>' +
      '</div>' +
      '<div class="silk">' + label + '</div>';

    const knob = host.querySelector('.knob'), cap = host.querySelector('.kcap');
    function set(v) {
      value = Math.min(1, Math.max(0, v));
      cap.style.transform = 'rotate(' + (-SWEEP / 2 + value * SWEEP).toFixed(1) + 'deg)';
      knob.setAttribute('aria-valuenow', String(Math.round(value * 10)));
    }
    set(value);

    let startY = 0, startV = 0, dragging = false;
    knob.addEventListener('pointerdown', e => {
      dragging = true; startY = e.clientY; startV = value;
      knob.setPointerCapture(e.pointerId); knob.focus(); e.preventDefault();
    });
    knob.addEventListener('pointermove', e => { if (dragging) set(startV + (startY - e.clientY) / 160); });
    const stop = () => { dragging = false; };
    knob.addEventListener('pointerup', stop);
    knob.addEventListener('pointercancel', stop);
    knob.addEventListener('wheel', e => { e.preventDefault(); set(value - e.deltaY / 1200); }, { passive: false });
    knob.addEventListener('keydown', e => {
      const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key];
      if (step !== undefined) { set(value + step); e.preventDefault(); }
      else if (e.key === 'Home') { set(0); e.preventDefault(); }
      else if (e.key === 'End') { set(1); e.preventDefault(); }
    });
  }

  document.querySelectorAll('.knobwrap').forEach(build);

  /* Space bass: a latching key that lights its lamp and does nothing else. */
  const space = document.getElementById('spaceBass');
  if (space) space.addEventListener('click', () => {
    const on = !space.classList.contains('on');
    space.classList.toggle('on', on);
    space.setAttribute('aria-pressed', String(on));
  });

  /* Power: off dims the whole screen and shuts the rest of the panel (inert),
     on brings it back. The markup starts it off, and a link that names a system
     (?system=alizarin) starts it on, so "Systems..." later shows a lit picker. */
  const pwr = document.getElementById('pwr'), picker = document.getElementById('picker');
  function setPower(on) {
    picker.classList.toggle('off', !on);
    pwr.setAttribute('aria-pressed', String(on));
    pwr.querySelector('.lamp').classList.toggle('lit', on);
    const fp = document.getElementById('fpBody');
    if (fp) fp.inert = !on;
  }
  if (pwr && picker) {
    pwr.addEventListener('click', () => setPower(picker.classList.contains('off')));
    if (new URLSearchParams(location.search).get('system')) setPower(true);
  }
})();
