# Traveller Orrery

A canvas-based orbital mechanics visualizer for Traveller star systems, started on July 6, 2026. The current version is 0.5.0, shown at the bottom of the page. It opens on a system picker, then renders the chosen system in three orbit views, plus a day, night and eclipse sky view for tidally locked moons. It has Kepler orbital periods, clickable bodies, scroll-wheel zoom and drag panning, adjustable playback speed, a start date you can change, an Imperial date box with the time elapsed since the start, and an optional local calendar box. No dependencies, no build step.

## Running it

Serve the folder over http and open `index.html`, for example `python3 -m http.server` from the `traveller-orrery/` folder, then browse to `http://localhost:8000`. The picker loads `data/systems.json` and each system file with `fetch()`, which browsers block when a page is opened directly from disk (`file://`). If you do open it directly, the page shows a message, and you can still load any system with the file picker, which works either way.

You can skip the picker with a link: `index.html?system=alizarin` opens Alizarin, and `index.html?system=alizarin&year=1150` opens it with the start year set to 1150. The system ids are the `id` values in `data/systems.json`. The orrery opens paused, so you can read the starting positions before anything moves. Add `paused=0` to a link to start it running, for example `index.html?system=alizarin&paused=0`, or set `START_PAUSED` to `false` in `js/core.js` to change the default.

## The picker

The first screen lists every system in `data/systems.json`, sorted A to Z by name whatever order the file keeps. Each card shows the name, sector, hex, UWP, generator seed (when known) and stars, a start Imperial year that defaults to the scenario's year, a "Traveller Worlds" link to the same world on travellerworlds.com. The "Systems…" button on the main page returns to the picker. The picker is styled as a black hi-fi input selector: each system is an input module whose name is the key that opens its orrery, with a lamp on the key (amber on hover, green for the system you have open) and a lit UWP readout, and the keys match the control deck. The Volume, Bass and Treble knobs at the right are decorative. They turn when you drag them, scroll over them or use the arrow keys, and they are connected to nothing. The "Space bass" key latches its lamp and does nothing else. The Power key at the top right switches the picker off, which dims the whole screen and locks the inputs until you press it again. The picker opens with the power off, so press Power first, unless the link names a system (`?system=alizarin`), which starts it on. It stays on or off as you left it when you return to the picker with "Systems…". Below 820 px wide the knobs move under the inputs.

To add a system, put its JSON in `data/` and add an entry to `data/systems.json`. An entry has `id`, `file`, `name`, `sector`, `subsector`, `hex`, `uwp`, `seed`, `stars`, `note`, `scenarioYear`, and a `tw` object of travellerworlds.com query parameters (`hex`, `sector`, `name`, `uwp`, `tc` as a list, `iX`, `eX`, `cX`, `pbg`, `worlds`, `bases`, `travelZone`, `nobz`, `allegiance`, `stellar`, `seed`, `place_nobz`). Leave out any parameter you do not have. An entry with no `file` still shows its card and link, with the Open button greyed out.

## Views

- Full system (log scale): every body, with moons shown as small clustered dots around their host. Bodies beyond `view.logMaxAU` are listed in a note at the top.
- Inner system (linear): bodies out to `view.innerAuLimit`, with moons spread out around their hosts.
- Moon detail: one view per body that has moons, with moon orbits log-scaled.
- Sky: one view per moon that has a `sky` block (see below). It shows the sky from a spot on the moon, with true angular sizes, day or night, the host's phase, and the next eclipses by Imperial date.

In the three orbit views, scroll to zoom toward the cursor (0.2x to 80x), drag to pan, and double-click to reset. Bodies and labels keep their size as the orbits stretch. The sky view does not zoom. The sky view has Lat and Lon boxes for the observer, where longitude 0 is the point directly under the host.

Click any body for its name, UWP, description, distance, and orbital period, shown on one line under the display (hover it for the full text if it is cut off). The View menu sits at the left of that line, followed by left and right arrow keys that step through the bodies in the current view, ringing the selected one. Click empty space to deselect, and the line goes back to the hint text at 0.25 opacity. The colour key sits in a "System" lights panel to the right of the display, one lamp per kind of body, and drops below the display on narrow windows.

## Speed, start date and elapsed time

The controls sit on a black cassette-deck panel. Play and Pause are separate keys, and the one that matches the current state stays latched down in amber. Pause works as a toggle, so pressing it again resumes. The speed shows in a fixed-width readout, so the keys beside it never move. Speed steps are paused, 1 sec/s, 15 sec/s, 30 sec/s, 60 sec/s, 90 sec/s, 120 sec/s, 5 min/s, 15 min/s, 30 min/s, 1 hr/s, 2 hr/s, 4 hr/s, 6 hr/s, 8 hr/s, 12 hr/s, 1 day/s (the default), 7 day/s, 10 day/s, 30 day/s, 60 day/s, 90 day/s, 200 day/s and 1 yr/s. The steps live in `SPEED_STEPS` in `js/core.js`, so adding one there is all it takes.

The "Edit start dt" key in the controls opens a dialog with the Imperial year and day boxes that set the date the run starts from. Press Go to jump to that date, or "Scenario date" to return to the system's `epoch`, and either one closes the dialog. Close, Esc or a click outside leaves the date alone. The bodies sit where they would be on that date, measured from the orbital angles set at the epoch, so the layout only moves if you pick a different date. The picker's year box does the same for the year.

The Imperial date box shows the year, day of 365, and standard time, with the time elapsed since the start in the bottom right corner, for example "(+2d 23h)". It counts from the last open, Go or Scenario date. An Imperial year is 365 days of 24 hours, and day 1 is Holiday.

## Starting positions

No system has real orbital positions, so bodies start spread round the star by the golden angle (137.5 degrees), which keeps neighbours from lining up. A per-system offset, taken from the title, keeps each layout different. A body or moon can fix its own angle with `phase0_deg`. A moon with a `sky` block takes its angle from that block, and so does its host, so the orbit views and the sky view agree.

## Loading a system

Use "Load system or generator export…" in the toolbar or on the picker. It accepts two kinds of JSON and detects which one you gave it:

- A system file in this project's schema (see below), such as `data/gashidda-system.json`.
- A raw export from the world-generator tool (has an `orbitSets` key), which `js/converter.js` converts on the fly. No export files are kept in `data/`, so keep your own copy of any export you want to convert again.

A file loaded by hand starts at its own `epoch`.

## Project layout

```
index.html              page shell
css/style.css           styles, dark and light mode, picker
js/core.js              canvas setup, shared state, Kepler math, starting angles (load first)
js/calendar.js          Imperial date box, elapsed time, local calendar boxes
js/render.js            the three orbit views
js/sky.js               day, night and eclipse sky view for tidally locked moons
js/interaction.js       click, hover, zoom and pan handling, animation loop
js/converter.js         generator export to system schema adapter
js/knobs.js             decorative knobs, Space bass key and Power key on the picker (load before ui.js)
js/ui.js                picker, dropdowns, legend, start date, file loading, engine kickoff (load last)
data/systems.json                     the picker index
data/palin-system.json                Palin, with the sky view, M1 V primary and M1 V secondary
data/alizarin-system.json             Alizarin, seed 41793970, M1 V primary, M8 V secondary at 114.5 AU
data/dingir-system.json               Dingir, K3 V primary, local calendar enabled
data/gashidda-system.json             hand-authored Gashidda, G8 IV primary, starts 1116 day 120
data/system-template.json             blank schema to copy for a new system
```

The scripts share globals, so the load order in `index.html` matters.

## System schema

Copy `data/system-template.json` to start a new system. The top-level keys are:

- `meta`: `title` and `creditNote`, shown in the page header and footer.
- `star`: `name`, `class`, `mass_solar`, `color`, `r`, `desc`, and `radius_solar` if the system has a sky view.
- `bodies`: one flat list of everything orbiting the primary. Each entry has `id` (unique across the whole file, including moon ids), `name`, `shortName`, `type`, `au`, `r`, `color`, `uwp`, `desc`, optionally `mass_earth`, `diam_km`, `highlight`, `phase0_deg`, and a `moons` array. Companion stars go in this same list with `type: "star"` and a large `au`. Moons have `id`, `name`, `type`, `km`, `r`, `color`, `uwp`, `desc`, and optionally `highlight`, `diam_km`, `phase0_deg` and `sky`.
- `epoch`: `imperialYear` and `imperialDay` at simulation start. This is the scenario date, and the orbital angles are set for it. Always used for the Imperial date box.
- `calendar`: set to `null`, or `{ "enabled": false }`, to hide the local date box. For a month-based calendar provide `enabled`, `name`, `hoursPerDay`, `daysPerMonth`, `monthsPerYear`, `monthNames`, `localEpoch` (year, month, day), and `accentMonthPrefix`. For a year-and-day calendar with no months provide `enabled`, `name`, `yearDayOnly: true`, `hoursPerDay`, either `yearBody` (the id of the body whose orbit is the year) or `daysPerYear`, and `localEpoch` (year, day), which is the local date at the epoch.
- `view`: `innerAuLimit`, `logMinAU`, `logMaxAU`.

Moon periods use the host's `mass_earth`. If it is missing, the engine falls back to 100 Earth masses, so give gas giants a real mass.

The `sky` block on a moon turns on the sky view for it: `inclination_deg` (the moon's orbit inclination to the host's orbit round the star), `hostLongitude0_deg` and `moonPhase0_deg` (the angles at the epoch), and `observer` with `name`, `lat_deg` and `lon_deg`. The moon and its host need `diam_km`, and the star needs `radius_solar`. The model assumes circular orbits, fixed orbit nodes, a tidally locked moon and a star at infinity. See `data/palin-system.json`.

## Converter assumptions

`js/converter.js` turns a raw generator export into the schema above. Read its header comment before trusting the numbers:

- Orbit number to AU uses the standard Traveller orbit table, interpolated at the decimal orbit, which is `baseOrbit` plus `increment` over 10. Below orbit 0 it continues linearly, so orbit -0.5 is 0.15 AU. This matches the Alizarin generator page.
- Body mass is density times volume, with density in Earth=1 units and diameter in km.
- Star mass is not in the export, so it is estimated from spectral class and luminosity class. Override it with `starMassOverride` when you have a confirmed value (Gashidda's is 2.18 solar masses, and Alizarin and Palin use 0.5 for an M1 V).
- Moon distance around a rocky host is `0.625 * m * host diameter in km`, which matches every moon on the two Alizarin generator pages. Around a gas giant the converter still uses `m * host diameter in km`, which is unconfirmed, so treat gas giant moon spacing as illustrative.
- A secondary star system in the export becomes a `type: "star"` body at its distance, and its own worlds are listed in its description, because the orrery draws one level of orbits.

## Known quirks

- Moons of low-mass or distant hosts orbit slowly and can look frozen at low playback speeds. Gashidda's moon in `gashidda-system.json` has a period of about 5.37 years, roughly 33 real minutes per lap at 1 day/s, or about 10 seconds at 200 day/s.
- The generator does not check orbital stability. A moon can sit well outside its host's Hill sphere, as Alizarin did in an earlier seed, so check distances before building a scenario on them.
- Palin's starting angles, its star mass (0.5 solar) and its observer position are assumptions, so its eclipse dates are illustrative until a real starting moment and location are fixed.

## Versioning

The project uses semantic versioning, MAJOR.MINOR.PATCH, while it is still below 1.0.0. A new feature or data format change bumps the minor number, and a fix or a data correction bumps the patch number. To release, change `APP_VERSION` in `js/core.js`, add an entry to the version history below, commit, and tag the commit, for example `git tag v0.5.0` then `git push --tags`.

## Version history

| Version | Date | Summary |
|---------|------|---------|
| 0.5.0 | 2026-12-31 | Opens paused by default, with `?paused=0` to start running. Control bar restyled as a black cassette deck with separate Play and Pause keys. Speed steps 1, 15, 30, 60, 90 and 120 sec/s and 5 min/s. Picker restyled as a hi-fi input selector with decorative Volume and Bass knobs. `js/system.js` removed. |
| 0.4.0 | 2026-12-31 | Alizarin rebuilt from generator seed 41793970 with the generator's own distances, start day 040-1142. Speed steps 15 min/s and 30 min/s, fixing the mislabelled 1 hr/s step. Elapsed time since the start shown in the Imperial date box. Converter fixes for rocky-host moon spacing, orbits below 0, decimal orbit interpolation and secondary stars. Version shown on the page. README rewritten. |
| 0.3.0 | 2026-12-31 | More systems in the orrery, with a system picker as the first screen, Palin with the sky view, Alizarin and Dingir, start year and start date controls, spread-out starting positions, and scroll-wheel zoom and drag panning. Gashidda updated to match the scenario Operation Deep Current, starting 1116 day 120. Cleanup. Custom local calendar removed for Alizarin. |
| 0.2.0 | 2026-07-07 | JavaScript structured into separate files by function. |
| 0.1.0 | 2026-07-06 | Initial commit. |

## Title font

The page title and the picker title use Caviara through the `--title-font` variable at the top of `css/style.css`. The font is used from the viewer's installed copy, because a desktop licence does not normally allow embedding it in a web page, so it is not included in the project. If it does not show, add the exact family name from your font list to `--title-font`. Without it installed, the title falls back to the system sans-serif.

*Last updated: 2026-12-31*
