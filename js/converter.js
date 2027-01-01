/* ═══════════════════════════════════════════════════════════════
   CONVERTER — adapts a raw world-generator export (the full JSON
   your generator tool produces, with orbitSets/mainWorld/etc.) into
   the engine's own SYSTEM schema, so you can load a generator export
   directly instead of hand-transcribing it.

   IMPORTANT CAVEATS (read before trusting the numbers):

   1. Orbit-number → AU uses the standard published Traveller "Orbit
      Number" table, interpolated using baseOrbit + increment/10.
      Verified against your original Gashidda screenshot data
      (baseOrbit 4 + increment 5 → 2.2 AU, matches exactly; several
      other entries matched too). Reasonably trustworthy.

   2. Moon/satellite distance: this export encodes each satellite's
      orbit as { o: <letter>, m: <number> } rather than a raw km
      distance. For a rocky host, distance_km = 0.625 * m *
      host_diameter_km. This matches all 13 moons on the two Alizarin
      generator pages (for example 5 * 0.625 * 14,228 = 44,463 km).
      For a gas-giant host the converter still uses the older guess
      distance_km = m * host_diameter_km, which is NOT confirmed, so
      treat gas-giant moon spacing as illustrative until you can check
      it against the generator's own km figures.

   3. Body mass (mass_earth) is derived from density × volume, using
      density in Earth=1 units (as your generator reports it) and
      diameter in km: mass_earth = density * (diameter_km / 12742)^3.
      This is a real physical relationship, not a guess, so it should
      be solid as long as the generator's density field really is
      Earth=1.

   4. Star mass_solar is NOT given by this export format at all (only
      spectral class + luminosity class, e.g. "G8 IV"). This converter
      uses a rough lookup table by spectral class + luminosity class.
      For anything you care about being accurate (like Gashidda's
      confirmed 2.18 solar mass from TravellerMap/wiki), override
      SYSTEM.star.mass_solar by hand after conversion, or pass a
      starMassOverride to convertGeneratorExport().
   ═══════════════════════════════════════════════════════════════ */

/* Standard Traveller "Orbit Number" table (AU), extended by doubling
   beyond the published range. Index = orbit number. */
const ORBIT_NUMBER_AU = [0.2, 0.4, 0.7, 1.0, 1.6, 2.8, 5.2, 10, 19.6, 38.8, 77.2, 154, 308, 616, 1232, 2464, 4928, 9856, 19712, 39424, 78848];

function orbitNumberToAU(baseOrbit, increment) {
  /* The decimal orbit is base + increment/10, interpolated between the table entries either side
     of it. Below orbit 0 the generator keeps going linearly (orbit -1 = 0.1 AU), so orbit -0.5 is 0.15 AU. */
  const x = baseOrbit + (increment || 0) / 10;
  if (x < 0) return Math.round((0.2 + x * 0.1) * 1000) / 1000;
  const i = Math.min(Math.floor(x), ORBIT_NUMBER_AU.length - 2);
  const lo = ORBIT_NUMBER_AU[i], hi = ORBIT_NUMBER_AU[i + 1];
  const au = lo + (x - i) * (hi - lo);
  return Math.round(au * 1000) / 1000;
}

/* Rough spectral-class + luminosity-class → solar mass lookup.
   Deliberately coarse — override by hand when you have a confirmed
   value (see caveat #4 above). */
const STAR_MASS_TABLE = {
  V:  { O:40, B:8, A:1.8, F:1.3, G:1.0, K:0.7, M:0.3 },
  IV: { O:25, B:6, A:2.2, F:1.6, G:1.4, K:1.0, M:0.5 },  // subgiants, bumped up from V
  III:{ O:20, B:5, A:3,   F:2.5, G:2.0, K:1.5, M:1.0 },  // giants
  I:  { O:30, B:15,A:10,  F:8,   G:6,   K:5,   M:4 },    // supergiants (very rough)
};
function estimateStarMass(spectralClass, spectralSize) {
  const letter = (spectralClass || 'G')[0].toUpperCase();
  const lum = STAR_MASS_TABLE[spectralSize] ? spectralSize : 'V';
  return (STAR_MASS_TABLE[lum] && STAR_MASS_TABLE[lum][letter]) || 1.0;
}

function massEarthFromDensityDiameter(density, diameter_km) {
  if (!density || !diameter_km) return null;
  return Math.round(density * Math.pow(diameter_km / 12742, 3) * 1000) / 1000;
}

/* Traveller UWP digit charset: 0-9 then A-Z, skipping I and O
   (avoids confusion with 1 and 0) */
const UWP_DIGITS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function uwpDigit(n) {
  if (n == null) return '0';
  return UWP_DIGITS[Math.max(0, Math.min(n, UWP_DIGITS.length - 1))];
}
function buildUwpString(uwp) {
  if (!uwp) return '\u2014';
  if (typeof uwp === 'string') return uwp; // gas giants report uwp as a plain "Size: X" string
  const port = uwp.port || 'X';
  return port + uwpDigit(uwp.size) + uwpDigit(uwp.atmos) + uwpDigit(uwp.hydro)
       + uwpDigit(uwp.popul) + uwpDigit(uwp.gov) + uwpDigit(uwp.law) + '-' + uwpDigit(uwp.TL);
}

/* Type/color heuristics from the generator's "generationObject" /
   gas giant marker, matching the color language already used in
   dingir-system.json and gashidda-system.json */
function typeAndColorFor(genObj, isGasGiant, isHighlight) {
  if (isGasGiant) return { type: 'gas', color: '#c87d3a' };
  if (isHighlight) return { type: 'highlight', color: '#4a8fd4' };
  const g = (genObj || '').toLowerCase();
  if (g.includes('ice')) return { type: 'rock', color: '#aaccee' };
  if (g.includes('rad')) return { type: 'rock', color: '#888888' };
  if (g.includes('planetoid')) return { type: 'rock', color: '#999999' };
  if (g.includes('big world')) return { type: 'rock', color: '#aaaaaa' };
  if (g.includes('worldlet')) return { type: 'rock', color: '#888888' };
  return { type: 'rock', color: '#888888' };
}

let convIdCounter = 0;
function slugId(name, fallback) {
  const base = (name || fallback || 'body').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  convIdCounter++;
  return (base || 'body') + '_' + convIdCounter;
}

/* Convert one "contents" object (a planet, gas giant, or belt) into
   our body schema, including a recursive pass over its satellites. */
function convertBody(entry, orbitAU) {
  const c = entry.contents;
  const isGasGiant = c.type === 'gasGiant';
  const isMainWorld = c.type === 'mainWorld' || c.isMainWorld;
  const name = c.name || c.generationObject || (isGasGiant ? 'Gas Giant' : 'World');
  const tc = typeAndColorFor(c.generationObject, isGasGiant, isMainWorld);
  const diam = c.diameter || null;
  const massEarth = massEarthFromDensityDiameter(c.density, diam);
  const tcsStr = c.tcs && c.tcs.classes ? c.tcs.classes.join(' ') : '';

  const body = {
    id: slugId(name, isGasGiant ? 'gasgiant' : 'world'),
    name: name,
    shortName: name.length > 10 ? name.split(' ')[0] : name,
    type: tc.type,
    au: orbitAU,
    r: isGasGiant ? 12 : (isMainWorld ? 8 : 4),
    color: tc.color,
    uwp: buildUwpString(c.uwp),
    diam_km: diam,
    mass_earth: massEarth,
    highlight: isMainWorld,
    desc: [c.generationObject, tcsStr].filter(Boolean).join('. ') || (isGasGiant ? 'Gas giant.' : 'World.')
  };

  const sats = c.satelliteSystem && c.satelliteSystem.sats || [];
  const moons = [];
  sats.forEach(s => {
    const sc = s.contents;
    if (!sc || sc.type === 'ring') return; // rings aren't orbitable bodies — noted in desc instead
    const letter = s.baseOrbit && s.baseOrbit.o;
    const m = s.baseOrbit && s.baseOrbit.m;
    if (!diam || !m) return; // can't place it without a host diameter and an "m" value
    const kmPerM = (isGasGiant ? 1 : 0.625) * diam;
    const moonName = sc.name || (sc.generationObject || 'Moon') + (letter ? ' (' + letter + ')' : '');
    const mtc = typeAndColorFor(sc.generationObject, false, false);
    moons.push({
      id: slugId(moonName, 'moon'),
      name: moonName,
      type: mtc.type,
      km: Math.round(m * kmPerM),
      r: 4,
      color: mtc.color,
      uwp: buildUwpString(sc.uwp),
      desc: [sc.generationObject, sc.tcs && sc.tcs.classes ? sc.tcs.classes.join(' ') : ''].filter(Boolean).join('. ')
    });
  });
  if (moons.length) body.moons = moons;
  if (sats.some(s => s.contents && s.contents.type === 'ring')) {
    body.desc += ' Has a ring system.';
  }
  return body;
}

/* A secondary star and the worlds round it. The orrery only draws one level of orbits, so the
   secondary is shown as a star body at its distance from the primary and its own worlds are
   listed in its description. */
function convertSecondary(set, au) {
  const st = set.centralStar || {};
  const cls = (st.spectral_class || 'M') + ' ' + (st.spectral_size || 'V');
  const worlds = (set.orbits || []).map(e => {
    const c = e.contents || {};
    return (c.generationObject || 'World') + ' ' + buildUwpString(c.uwp) + ' at ' +
      orbitNumberToAU(e.baseOrbit, e.increment) + ' AU' +
      ((c.satelliteSystem && c.satelliteSystem.sats || []).filter(s => s.contents && s.contents.type !== 'ring').length
        ? ' with ' + c.satelliteSystem.sats.filter(s => s.contents && s.contents.type !== 'ring').length + ' moon(s)' : '');
  });
  return {
    id: slugId('secondary ' + cls, 'secondary'),
    name: 'Secondary ' + cls,
    shortName: 'Secondary',
    type: 'star',
    au: au,
    r: 9,
    color: '#ff6a3d',
    uwp: '\u2014',
    desc: 'Secondary star system, ' + cls + '. Orbit treated as a simple Kepler orbit round the primary for display only.' +
          (worlds.length ? ' Its own worlds: ' + worlds.join('; ') + '.' : '')
  };
}

/* Main entry point: pass the parsed generator export JSON, get back
   a SYSTEM-schema object ready for initSystem(). */
function convertGeneratorExport(raw, opts) {
  opts = opts || {};
  convIdCounter = 0;
  const orbitSet = raw.orbitSets[0];
  const star = orbitSet.centralStar || raw.primary;
  const massSolar = opts.starMassOverride || estimateStarMass(star.spectral_class, star.spectral_size);
  const starClass = (star.spectral_class || 'G') + ' ' + (star.spectral_size || 'V');

  const bodies = orbitSet.orbits.map(entry => {
    const au = orbitNumberToAU(entry.baseOrbit, entry.increment);
    const c = entry.contents;
    if (c && c.type === 'orbitSet') return convertSecondary(c, au);
    return convertBody(entry, au);
  });

  /* Disambiguate generic repeated names ("Gas Giant" x3, "Ice world" x2, ...)
     with Roman numerals in orbit order, e.g. "Gas Giant I", "Gas Giant II" */
  const ROMAN = ['I','II','III','IV','V','VI','VII','VIII'];
  const nameCounts = {};
  bodies.forEach(b => { nameCounts[b.name] = (nameCounts[b.name] || 0) + 1; });
  const nameSeen = {};
  bodies.forEach(b => {
    if (nameCounts[b.name] > 1) {
      nameSeen[b.name] = (nameSeen[b.name] || 0) + 1;
      const suffix = ROMAN[nameSeen[b.name] - 1] || nameSeen[b.name];
      b.name = b.name + ' ' + suffix;
      b.shortName = (b.shortName.length > 10 ? b.shortName.split(' ')[0] : b.shortName) + ' ' + suffix;
    }
  });

  return {
    meta: {
      title: (raw.name || 'Converted System') + (opts.titleSuffix || ''),
      creditNote: 'Converted from a raw generator export. Orbit distances via the standard Traveller orbit-number table. ' +
                  'Moon distances and star mass are best-effort estimates \u2014 see converter.js header comments for details.'
    },
    star: {
      name: 'Primary ' + starClass,
      class: starClass,
      mass_solar: massSolar,
      color: '#f5c842',
      r: 18,
      desc: starClass + ' primary. Mass estimated at ' + massSolar + ' solar masses (unconfirmed \u2014 override if you have a real value).'
    },
    bodies: bodies,
    epoch: opts.epoch || { imperialYear: 1116, imperialDay: 1 },
    calendar: opts.calendar || null,
    view: opts.view || { innerAuLimit: 2.5, logMinAU: 0.15, logMaxAU: 45 }
  };
}

/* Format sniffing: does this look like a raw generator export
   (needs conversion) or an already-converted SYSTEM object? */
function looksLikeGeneratorExport(data) {
  return !!(data && data.orbitSets && Array.isArray(data.orbitSets));
}
