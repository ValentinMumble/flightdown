# Flightdown 🚁

A flight log for RC helicopters: every sortie, nice stats, the fleet, and what keeps it flying.

[How it works](docs/how-it-works.md): the parts, from the radio's logs to a sortie, how the sim replays a pack, what
happens when something is missing, and where to look when something looks wrong.

## What it does

It looks like a small machine in the spirit of Teenage Engineering's: a near-black case, keys with an orange light,
red digits in small black windows, a knob and level meters, thin lowercase type, and small square capitals over each
reading (the rules are in `papyrus/design/teenage-engineering.md`). Dark only. Its main colours come from the author's Usage page,
shared with Tillroll, Chords and HK (the script in `index.html`, remove it to keep your own).

- **Cockpit:** the minutes in the air on an odometer (its drums roll up on a click) beside a rotor that spins on a click,
  packs per crash on a knob and the time in the air per crash (all time, and the last 20 sorties), the crash-free run
  in packs and days on level meters, the last five sorties by month beside the helis on the flight line (each with its own minutes,
  as in the Hangar), the last day flown at a glance (every heli of
  the day, its crashes and broken parts, each pack with its charge left, signal (strong, fair or weak) and notes, a throttle hold undone in flight,
  the link lost, a hard stop) beside the flying weather at your latest spot for three days (Open-Meteo, each day a go,
  careful or no-go from how often you crash in its wind), then the live packs (the next to take, most rested first, and
  those to put at storage charge)
  by their buttons (flights, last flown, resistance, tiring or worn against their first reading and the freshest
  pack's) beside what changed on the radio since the last flight (edge-tx's commits).
- **Sorties:** every sortie as a flight strip (today's and yesterday's say so), a month at a time, the airtime in
  minutes, with the session's length (first log to last, long breaks left out) under it (each sortie's page has its own, headed by the heli's photo and its crashes, spot and indoors set in one tap, the spots folded to the one set until Change). Search notes,
  parts, places and days; filter by heli, spot, crashes, a broken part, sorties with a radio log or flown indoors
  (behind one Filters button on a phone).
- **Photos:** they stay in Apple Photos, in an iCloud shared album with its public website on (its link goes in
  Settings). A sortie shows the album's photos taken that day, or the ones picked in its form.
- **Log a sortie:** heli, day, packs and time per pack (minus and plus, or typed), crashes, the last flown spots (the
  rest one tap away) and indoors, broken parts, manoeuvres practised, notes and links. Quick with one hand at the field; changes
  made without signal wait and sync later.
- **Telemetry:** add EdgeTX logs (the radio's `LOGS` folder) to a sortie. It shows a card per pack, named by the
  6-position button pressed for it (SW1 to SW6 on the GX10; packs get buttons in the Hangar; files a few seconds apart are one pack, the radio
  splits a log when the link drops, unless their buttons differ, and so are files on the same button within 10 minutes,
  disarmed and armed again on that pack; with volts in the log, a file starting at rest where the one before stopped
  is that pack flown on, one starting higher a fresh pack; one row pinned under the top bar, so another pack is
  one tap away from anywhere in the charts), the chosen pack's volts at rest once landed typed in or stepped under them, a field a cell (Enter to the
  next, their sum and the charge they mean beside; what the K110S, with no telemetry, has) and the mAh the charger put back (the
  pack's true count, with how far the log's was off), and for the chosen pack: voltage, current, signal and
  throttle as lanes of one recorder (each reads out at the cursor; the flight only, the quiet start and end cut, or the
  whole log; its exceedances marked along the top; crashes marked by a tap at their moment, a red line across the
  lanes and on its pack's card, its cause typed in the debrief; each flip and roll a gold band, its way marked, the pack's count above; a calibration flight's marks (SB, SD on the GX10) numbered blue bands; the lines broken between a pack's files), under it a replay of the sticks with throttle and power
  dials, the pack as a ring of ticks going out (its % left in the middle, the mAh left under), a blade pitch dial (the blade's profile turned to its pitch against the rotor plane, drawn 3× so a few degrees show, the readout in true degrees) (the power with a mark for what the pack could still give before a cell drops to 3.3 V, from its resistance;
  the ring from the pack's charge at rest when plugged in, less the mAh used, else its voltage) and an attitude ball (banked and pitched by
  the sticks, turned over through each flip the way they took it, the small heli fixed in its middle), then a caution
  panel (LOW VOLT, HIGH AMP, DEEP, LINK, NOT FULL, PACK WORN, STRIKE, RESCUE, INVERTED, each lit amber, red or green
  with why), its figures, what the log says (the pack ran flat, how much of it was used, sag per cell, when 80 % was
  used, pack resistance (how far the volts fall an amp, fitted over the whole flight), the radio link, the time upside down, the flips and rolls: whole turns, the way read from the
  cyclic), its exceedance events as flight data monitoring lists them (over current, a cell under 3.3 V, the link low,
  past 85 % of the pack, a strike: the current jumping then the motor stopping), and a map of the sticks. A sortie
  flown with logs shows its exact air time, then a row a pack: a bar (named by its button, the name a link to its
  battery in the Hangar, the inverted part in violet), the % left at landing (amber past 80 % used, red past 85 %), its
  flips, its volts at rest once landed and a word or two on it (sagged, past its rating for 2 s, flown hard, tiring or worn, or within its limits; none for a pack with no
  telemetry); the share upside down as a ring when it flew inverted, and its flips and rolls, how often they came.
  Notes show a paragraph a line and lines starting "- " as a list (a sortie's strip shows the first line). `npm run logs` brings them from the plugged-in radio.
- **Debrief:** a bar to jump between its sections, the learning curve (crashes every 10 packs), milestones, personal bests
  over every heli (each naming the heli that set it), where the
  heli breaks (a damage map on a 3D Huey you turn by dragging, a part's breaks on hover or tap; the flat drawing
  while it loads; the low-poly Huey by Sami, CC BY 4.0, turned into the zones by `scripts/huey.ts`, see
  `assets/huey/CREDIT.md`), what brings it down (from each crash's written cause, else the notes), crash patterns (after a crash,
  indoors, days since the last sortie) and crashes by wind, the fleet's
  history, the skill ladder, the flying season, packs a sortie, spots, hours by heli (each heli's share as a ring, in
  its chart colour), every pack's voltage under load, each pack's resistance over time (a chart a pack on one scale,
  with the tiring and worn bands), the flips and rolls added up, pack health (resistance first to latest, tiring or worn against its first reading or the freshest pack, its trend a flight, the flights left
  before it is worn at that rate, mAh a flight, lowest cell), the power curve (current against collective, a cloud
  a pack and the line they all make), the sticks from the logs (rescues, self-level, practice rates (SF middle or down on the GX10), idle ups, cyclic
  work, sortie by sortie), the current each idle up draws and the time a pack gives in it, and what it costs (helis
  and gear bought, crash parts priced from the spares, each heli an hour).
- **Weather:** each outdoor sortie at a located spot gets the wind, gusts, temperature and rain over the hours it flew
  (its logs', else 12 to 17), from Open-Meteo's history, filled in by the app and shown on the sortie, with an emoji
  on its strip (rain, wind, frost, or how cloudy).
- **Sim:** fly the low-poly Huey (in the heli's colour, windows added) on a page of its own, from the pilot's spot,
  with the TX16S plugged in as a USB joystick (Classic mode: the model's own outputs, so its rates, curves, idle ups
  and holds, plus arming and hold as buttons on CH10 and CH11: SC and SE on the GX10, SA and SF on the TX16S), a game controller (mode 2, drawn beside the view while one is flown, with the radio switch each control stands for; the
  keyboard's keys drawn the same way when nothing is plugged in) or the
  keyboard, these two flown through the model's own mixer from the card (its rates, curves and switches; it gives back
  the logged outputs from the logged sticks). A logged pack replays: Watch it (its sticks fly the heli, a stand-in pilot adding the corrections a log
  cannot hold, each flip and roll read from the sticks and flown to the whole turns the real heli made, the heli put down
  before each motor cut, inverted flight levelled upside down (scored on every 2026 log: 45 of the M2 EVO's 49 packs fly to
  the end, 409.5 of their 450 flips and rolls made, `npm run replay` scoring it again after new logs; before a crash marked on the timeline the
  stand-in lets go, and the K110S's two real crashes come back within 2 s; a crash is picked up
  and the log goes on); touching a stick takes over), or Follow it (you fly, an amber mark on each stick where the real
  pack's was, scored by the share of time on the marks, the best kept by pack). Replays play at 1×, ½× or ¼×, their
  flips and rolls and real crashes marked along the seek bar, with a button to the next flip. Its current draw is fitted to the logs, its hover pitch and rates to each heli's calibration flights
  (10 s hovers, flips and rolls at full stick, 3 counted pirouettes each way, each marked with SB): the M2 EVO 1.9°,
  300°/s, tail 600°/s (24 and 26 Nov 2026), the K110S 2.7°, 375°/s, tail 535°/s (26 Nov 2026). Flybarless rate-mode physics sized from the heli's weight and rotor: rates that settle with a little
  overshoot, momentum (it keeps a lean and carries its speed, the FBL taking out most of the disc's blowback), a quick soft start, turbulence, translational lift, tail kick, a governor that sags, hold and autorotation, the
  rescue, self-level, ground effect, wind, crashes; the rotor and motor heard. The eyes see through a fixed lens (the heli
  shrinks as it goes away), with a zoom slider on the view; they step back from a heli flown too close, and turn at once
  before it leaves the view. The radio's screen in a corner (the TX16S or the GX10, as picked in the Radio tab), its own
  widgets (the Cockpit, the top bar) running on the sim's flight and a simulated pack (current from the load, sized on
  the logs, volts sagging). Free flight to start with, and two drills: hover in a box over the pad in each facing, and
  soft landings graded by touchdown speed, and autorotations (cut the motor past 5 m, land on the rotor's spin).
- **Hangar:** the flight line and the helis that left (stamped sold or lost), the radio (and whether its clock runs an hour ahead, as it keeps summer time) and other gear (a tab), packs and their
  cycles (the kinds whose every pack died in a Dead section under them; each pack numbered for good, with its button and the day it died: a new pack can take a dead one's button,
  the dead one keeps its logs and charts; a pack moved to another button keeps its logs on the old one), their health over
  time under them, heli by heli, a card a pack (fresh, tiring, worn or dead; its resistance a cell flight by flight,
  every card on one scale, against amber tiring and red worn bands, the flights left before it is worn, its mAh a flight and lowest cell first to
  latest), notes. Helis and packs keep the day they were bought, helis and radios
  their price, helis their class, rotor size and weight (under the maker and model). Each heli has a data plate page (its personal bests: in a pack the longest in the air, inverted, flips, flip chain and current; in a day the most
  airtime and packs; in a row the clean packs and flying days; each part's time since it last broke there, against how long it
  lasts) and its own chart colour (picked in its form). Helis, radios, packs and
  spares take a photo link; photos are lifted out of their background (`npm run cutouts`, with Apple's Vision on the Mac;
  others are cut out in the page). Spare parts in their own tab, a group a heli: each counted on a day, each break logged since
  taking one off, how long each lasts at the rate it breaks and you fly now, and a shopping list for the minimum plus 4
  weeks; those below what to keep on the Cockpit's flight line (`SHOW_SPARES` in `src/model/parts.ts` hides them).
- **Radio:** a tab of its own: the GX10 (the default) or the TX16S (picked there; the GX10's 320 × 240 screen with EdgeTX's sizes scaled to 0.8 and its small fonts, `radios.ts`), running the Lua that goes on it (in the browser, with Fengari), its switches
  around the screen where they sit on the radio, each saying what it does on the model where it is set (`roles.ts`,
  written by hand from the model files). Model screens: the M2 EVO's and the K110S's screens as the radio draws them
  (the K110S's Pack timer counting with its throttle), from its card, every widget in its zone (EdgeTX's own ones redrawn, LVGL ones drawn from their labels, rectangles, lines,
  triangles, circles, images and boxes). One widget: a widget built in
  [edge-tx](https://github.com/ValentinMumble/edge-tx), in a zone of its size, its Lua to edit (kept in the browser,
  downloadable as `main.lua`). Logic: under the screen, the model's logic and the radio's in words, live with the
  switches and a replay: controls, conditions, what each channel is made of now and why (a
  curve drawn, a dot where its input is), special and global functions,
  timers; pick one to light what it reads and what reads it (`logic.ts`). Idle ups: the throttle and the pitch across
  the collective stick in each idle up, practice rates dashed, from the model's own mixer, and each one's values, read
  at the stick or wherever the chart is pointed (`idleUps.ts`). Set the switches by hand (a click on one moves
  it; SH, the red rescue switch, springs back, down only while held; SE starts in hold: on the GX10, SE holds and SC arms; older logs keep the TX16S's SF and SA), the 6-position buttons and the S1
  knob above the screen, the two sticks under it (dragged; all but the throttle spring back), or
  replay a logged pack: its log drives the sensors, the buttons, the S1 knob, the switches (their real positions; in older logs, the
  arming ones follow the rotor, on while the pack draws 2 A) and the outputs; a log with no mAh sensor counts the mAh
  from the current, as the radio does. Widgets read the model's global variables (mAhRe its cell count), and its timers
  run as on the radio, on its logical switches (`timers.ts`); its outputs come from its own inputs, curves and mixes
  when no log drives them (`mixer.ts`).
- **Spots:** every flying spot on a satellite map (spots close together share a pin with a count until you zoom in),
  with a button to show where you are.
  Set a spot's GPS point by tapping the map, pasting coordinates or a Maps link, or from the phone's position; each
  sortie then shows its spot from above.
- **Phones:** a liquid glass dock (as in `papyrus/design/liquid-glass.md`): Cockpit, Sorties, Hangar, Debrief and More
  (Radio, Spots, Sim, Settings), with a round log button; swipe sideways to change tab, down to close a sheet. The Sorties title counts them. Long
  sections and older years fold to a line, and the Debrief shows one section at a time. Add it to the home screen: it
  opens like an app, with its own icon, at once and offline at the field (as in `papyrus/guidelines/web-apps.md`),
  and reloads into a new deploy by itself. The log, the latest 40 logs' samples (and any opened since) and the radio's
  card stay on the phone (IndexedDB), so packs, the Debrief and replays work with no signal.

Visitors see a made-up log, or keep their own in their browser.

## Run it

```sh
npm install
npm run dev
```

It opens on http://127.0.0.1:5194 and serves `/api/*` itself, with the variables of `.env.local` (see
[.env.example](.env.example)). Without them it shows the made-up log.

**Owner mode** keeps the log in Upstash Redis, under `flightdown:*` keys. Set `OWNER_KEY` and the store's
`KV_REST_API_URL` and `KV_REST_API_TOKEN`, then open `/#owner=<OWNER_KEY>` once (or type the key in Settings).

**Seed** the store once from a Google Sheets log and the radio's logs: `npm run seed` reads `SEED_SHEET_ID` and
`SEED_LOGS_DIR`. `--dry-run` only prints what it read; `--force` replaces a log already there.

**Radio logs:** on the radio, give each heli a special function "SD Logs" on the switch `Telem` (telemetry streaming) at
0.2 s: it then logs every pack, one file each, from plug-in to unplug. Plug the radio in as USB storage and run `npm run
logs`. It backs up new CSV files to `SEED_LOGS_DIR` and adds each new flight log to the sortie of its day on the heli
named like the radio's model. `--create` makes a sortie for logs with none, on the heli of that name still flying, its
time per pack the logs' time with the motor under load; a sortie counts at least the packs its logs show, and
`--recount` checks every sortie for that; `--clean` then removes the backed-up logs from the radio; `--dry-run` only
prints what it would do.

**Heli photos:** `npm run cutouts` lifts every heli photo out of its background with Apple's Vision framework (macOS
14 or later) and keeps them in Redis as WebPs (needs `brew install webp`); run it after setting a new photo. `--force`
lifts them all again. Radio logs are kept gzipped in Redis.

**Radio:** the Radio tab reads the radio's card from [edge-tx](https://github.com/ValentinMumble/edge-tx), whose
`sd-card/` is the card as it should be: `/api/radio` gives the kept models' screens and logic, the radio's settings,
and the Lua widgets and pictures they use. On Vercel it reads GitHub (kept five minutes, so a push there shows within
that); in `npm run dev` it reads the edge-tx checkout beside this one (`EDGETX_DIR` for another place), its built
widgets fresh from `npm run dev` there, so a save shows at once. `EDGETX_SOURCE=github` reads GitHub locally too.

**Reading logs again:** `npm run reread` reads every log Flightdown has from its backup in `SEED_LOGS_DIR` again, so
what the reader learned since (the switches, the 6-position button) reaches older logs. `--dry-run` only prints.

**App icons:** `sh design/render-icons.sh` draws them into `public/` from `design/app-icon.svg` (an f whose crossbar is
a rotor).

## Stack

Vite, React, TypeScript, Recharts and Leaflet; eight Vercel functions in `api/`; Upstash Redis. Satellite tiles from
Esri, the street map from CARTO and OpenStreetMap. `npm test` runs the Vitest
tests, `npm run format` runs Prettier.
