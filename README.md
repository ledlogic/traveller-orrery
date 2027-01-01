# Traveller Orrery

A canvas-based orbital mechanics visualizer for Traveller star systems. It reads a system data file and renders it in three views, with Kepler orbital periods, clickable bodies, adjustable playback speed, an Imperial date box, and an optional local calendar box. No dependencies, no build step.

## Running it

Serve the folder over http and open `index.html`, for example `python3 -m http.server` from the `traveller-orrery/` folder, then browse to `http://localhost:8000`. The default system (`data/dingir-system.json`) loads with `fetch()`, which browsers block when a page is opened directly from disk (`file://`). If you do open it directly, the page shows a message, and you can still load any system with the file picker, which works either way.

## Views

- Full system (log scale): every body, with moons shown as small clustered dots around their host.
- Inner system (linear): bodies out to `view.innerAuLimit`, with moons spread out around their hosts.
- Moon detail: one view per body that has moons, with moon orbits log-scaled.

Click any body for its name, UWP, description, distance, and orbital period. Speed runs from paused through 1 hr/s, 1 day/s, 10, 50, 200, 300, 400, and 500 day/s.

## Loading a system

Use "Load system or generator export…" in the toolbar. It accepts two kinds of JSON and detects which one you gave it:

- A system file in this project's schema (see below), such as `data/gashidda-system.json`.
- A raw export from the world-generator tool (has an `orbitSets` key), such as `data/gashidda-generator-export.json`, which `js/converter.js` converts on the fly.

"Reset to Dingir example" reloads the default.

## Project layout

```
index.html              page shell
css/style.css           styles, dark and light mode
js/core.js              canvas setup, shared state, Kepler math (load first)
js/calendar.js          Imperial date box, optional local calendar box
js/render.js            the three canvas views
js/interaction.js       click and hover handling, animation loop
js/converter.js         generator export to system schema adapter
js/ui.js                dropdowns, legend, file loading, engine kickoff (load last)
data/dingir-system.json         default example, K3 V primary, local calendar enabled
data/gashidda-system.json       hand-authored Gashidda, G8 IV primary, no local calendar
data/gashidda-generator-export.json   raw generator export, converted on load
data/system-template.json       blank schema to copy for a new system
```

The scripts share globals, so the load order in `index.html` matters.

## System schema

Copy `data/system-template.json` to start a new system. The top-level keys are:

- `meta`: `title` and `creditNote`, shown in the page header and footer.
- `star`: `name`, `class`, `mass_solar`, `color`, `r`, `desc`.
- `bodies`: one flat list of everything orbiting the primary. Each entry has `id` (unique across the whole file, including moon ids), `name`, `shortName`, `type`, `au`, `r`, `color`, `uwp`, `desc`, optionally `mass_earth`, `diam_km`, `highlight`, and a `moons` array. Companion stars go in this same list with `type: "star"` and a large `au`. Moons have `id`, `name`, `type`, `km`, `r`, `color`, `uwp`, `desc`, and optionally `highlight`.
- `epoch`: `imperialYear` and `imperialDay` at simulation start. Always used for the Imperial date box.
- `calendar`: set to `null` to hide the local date box, or provide `enabled`, `name`, `hoursPerDay`, `daysPerMonth`, `monthsPerYear`, `monthNames`, `localEpoch` (year, month, day), and `accentMonthPrefix`.
- `view`: `innerAuLimit`, `logMinAU`, `logMaxAU`.

Moon periods use the host's `mass_earth`. If it is missing, the engine falls back to 100 Earth masses, so give gas giants a real mass.

## Converter assumptions

`js/converter.js` turns a raw generator export into the schema above. Read its header comment before trusting the numbers:

- Orbit number to AU uses the standard Traveller orbit table, interpolated with `baseOrbit` plus `increment` over 10. This matched the original Gashidda data.
- Body mass is density times volume, with density in Earth=1 units and diameter in km.
- Star mass is not in the export, so it is estimated from spectral class and luminosity class. Override it with `starMassOverride` when you have a confirmed value (Gashidda's is 2.18 solar masses).
- Moon distance is assumed to be `m` times the host diameter in km. This was reverse-engineered from Dingir's moon data and is unconfirmed, so treat moon spacing from converted exports as illustrative.

## Known quirks

- Moons of low-mass or distant hosts orbit slowly and can look frozen at low playback speeds. Gashidda's moon in `gashidda-system.json` has a period of about 5.37 years, roughly 33 real minutes per lap at 1 day/s, or about 4 seconds at 500 day/s.
- The "1 hr/s" speed step is actually 0.1 day/s. The other steps are exact.

## License

MIT, see `LICENSE`.

*Last updated: 2026-12-31*
