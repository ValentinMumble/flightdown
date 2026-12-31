# How Flightdown works

Flightdown is a flight log fed by the radio. What it shows is in the [README](../README.md); this page is about how its
parts fit together. The radio's side is in
[edge-tx's page](https://github.com/ValentinMumble/edge-tx/blob/main/docs/how-it-works.md).

## The parts

```
 The radio                 The Mac                            Vercel, in London
 ┌──────────────┐  USB    ┌──────────────────────┐           ┌─────────────────────────────┐
 │ LOGS/*.csv   │────────▶│ npm run logs         │──────────▶│ the shared Redis            │
 └──────────────┘         │  copies the CSVs too │           │ (flightdown:*)              │
                          └──────────────────────┘           │              ▲              │
 The app, on a phone or a computer                           │              ▼              │
 ┌────────────────────────────────────┐                      │ /api/data, /api/telemetry   │
 │ the log, the charts, the sim       │◀────────────────────▶│ /api/album  ──▶ iCloud      │
 │ IndexedDB: the log, samples, card  │                      │ /api/photo  ──▶ photo links │
 │ localStorage: changes not sent yet │                      │ /api/place  ──▶ Maps links  │
 └──────────────────┬─────────────────┘                      │ /api/radio  ──▶ edge-tx     │
                    └──▶ Open-Meteo, GitHub, map tiles       └─────────────────────────────┘
```

- **The app** (`src/`) does the thinking: reading a log, grouping files into packs, the figures, the sim. The scripts use
  the same code (`src/model/`, `src/sim/`), so they agree with the page.
- **The server** (`api/`) checks the owner's key, and reads and writes Redis. It also fetches what a page may not fetch
  from another site: the shared album, photos, Maps links, the radio's card.
- **The scripts** (`scripts/`) run on the Mac and write straight to the live Redis, without the server.

Without the owner's key the app never touches the log: a visitor sees a made-up one, or keeps their own in their browser.

## What is kept where

| What                                           | Where                                                | Key                    |
| ---------------------------------------------- | ---------------------------------------------------- | ---------------------- |
| Helis, spots, sorties, spares, packs, gear     | Redis, one hash a kind, one field an item            | `flightdown:<kind>`    |
| A log's figures (duration, mAh, flips...)      | Inside its sortie                                    | `flightdown:sorties`   |
| A log's samples, 2,000 points a sensor at most | Redis, gzipped, one field a log                      | `flightdown:telemetry` |
| Photos lifted out of their background          | Redis                                                | `flightdown:cutouts`   |
| The album's link, and its last reading         | Redis                                                | `flightdown:album*`    |
| The raw CSV files                              | The folder `SEED_LOGS_DIR` on the Mac                | none                   |
| The radio's card                               | [edge-tx](https://github.com/ValentinMumble/edge-tx) | none                   |

A sortie holds its logs' figures but not their samples, so the whole log loads at once and samples only when a chart, or
the sim, needs them.

## From the radio to a sortie

1. The radio writes a CSV a pack, a line every 0.2 s: sticks, switches, outputs, and the heli's sensors when it has any.
2. `npm run logs` finds the radio under `/Volumes` and copies the new files to `SEED_LOGS_DIR`.
3. It skips a file whose name is already in the log, one under 20 s, and one that never draws 4 A (a bench check). A heli
   with no current sensor keeps all of its files over 20 s.
4. `readTelemetry()` (`src/model/telemetry.ts`) turns the CSV into figures and samples. The pack is the 6-position button
   that was on for most of the file.
5. The log goes to the sortie of that day, on the heli named like the radio's model. ` OMP` and ` SFHSS` at the end of a
   model's name mean the same heli on another receiver: their outputs are put back the usual way round.
6. With no sortie that day the log is only listed; `--create` makes one.

"Add a log" on a sortie's page does steps 4 and 5 for files you pick. Those CSVs are not copied anywhere.

**Files become packs** each time a page shows them (`groupPacks()` in `src/model/packs.ts`), nothing is stored. Two files
are one pack when:

- both were read at rest, the second starts no more than 4 % above where the first stopped, and at most 10 minutes later;
- or, with no volts to compare, when they are 30 s apart at most, or 10 minutes on the same button.

Two different buttons are always two packs. If that still makes more packs than the sortie says were flown, the closest ones
are joined.

**In the air** means the motor's output (CH3) is away from its cut position. With no such output, it means 2 A or more
(`src/model/motor.ts`).

**Switches moved over time**, so a log is read with those of its day: `logSwitches()` in `src/radio/roles.ts` (the GX10's
from 9 December 2026) and `onPractice()` in `src/model/flying.ts`.

## What happens when something is changed in the app

1. The screen changes at once, and the change goes in a waiting list on the device.
2. The list is sent, oldest first, one tab at a time. Most edits send only the fields they change.
3. With no signal it waits. It is tried again when the network is back, and every 30 seconds.
4. The app reads the log again when you come back to it, 10 seconds or more after the last time.

When two devices change the same field, the last one wins. The scripts write a whole sortie at a time: don't edit a sortie
while one runs.

The weather is filled in by the app itself, from Open-Meteo, for each past outdoor sortie at a spot with a GPS point.

## How the sim replays a pack

A log holds what the pilot did, not what the heli did. Played alone, its sticks crash the sim's heli within seconds,
because they answered a heli that was somewhere else. So a replay has three layers (`src/sim/`):

1. **The log's outputs**, CH1 to CH6, read as if the radio were plugged in (`replay.ts`). They already hold the radio's
   rates and curves.
2. **The flip guide** (`FlipGuide` in `standIn.ts`). It finds the flips and rolls in the sticks before the replay starts,
   and makes the sim's heli turn as many whole turns as the real one did.
3. **The stand-in pilot** (`standIn()`, same file). Between manoeuvres it brings the heli back to level, near the pad and
   at a sane height, and puts it down before a motor cut. It stays out of the way during a flip, except for the height.

Before a crash marked on the timeline, both let go for 6 seconds, so the log alone crashes the heli.

`physics.ts` flies the result 240 times a second. A heli's numbers come from its weight and rotor size, and from its
calibration flight (`MEASURED`, and the M2 EVO's in `heliParams()`).

On the Sim page a replay that crashes is picked up into a hover and goes on. **`npm run replay`** flies every pack since
2026 the same way but stops at the first crash, and prints for each heli:

- the packs flown to the end, and the share of the time flown;
- the flips and rolls made, out of those in the logs;
- each marked crash, beside when the sim crashed.

It only reads. It is the test for any change to `physics.ts` or `standIn.ts`: run it before and after, all helis
together, since a change that saves one pack often loses another.

## Where the radio's screens come from

`/api/radio` reads `sd-card/` from edge-tx: from GitHub when live, from the checkout beside this one with `npm run dev`. The
Radio tab and the sim then run its Lua in the browser, and work out the model's outputs from its own mixes.

A push to edge-tx shows after about 5 minutes. The first visit after that may still get the old card, the next one the new.

Only the models named in `KEEP` (`api/_lib/edgetx.ts`) are shown: a new model needs its name there. The M2 EVO's copies for
other receivers are left out on purpose.

## When something is missing

| Case                                 | What happens                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| No signal at the field               | The app opens from the device: the log, the latest 40 logs' samples, the radio's card    |
| A change the server refuses          | It is dropped and the reason shows. After a lost sign-in it is kept until you sign in    |
| The device's storage is full         | The change is sent right away. With no signal too, it is lost, and the app says so       |
| Redis is down                        | The app shows its last copy, and changes wait                                            |
| The sign-in is lost                  | The visitor's log shows, and the device's copy is dropped. Changes not sent yet stay     |
| GitHub does not answer               | The Radio tab shows the last card the device read. "Radio changes" says there is no link |
| Apple does not give the album        | The last reading is used. Its photo addresses expire after a few hours                   |
| Usage does not give the colours      | The last ones kept, else the built-in ones                                               |
| A heli with no telemetry (the K110S) | Its logs have sticks only: type the volts at rest after landing to get its charge        |
| A log's CSV is not in the backup     | `npm run reread` leaves that log as it was                                               |

## Where each part runs, and how it is updated

| Part              | Runs on                     | Updated by                                                                |
| ----------------- | --------------------------- | ------------------------------------------------------------------------- |
| App and functions | Vercel                      | A push to `main`. An open app reloads into it, at once or when you return |
| Scripts           | The Mac, from this checkout | Nothing: they run the code as it is                                       |
| The log           | Redis                       | The app, `npm run logs`                                                   |
| The radio's card  | GitHub                      | A push to edge-tx, no deploy here                                         |
| Lifted photos     | Redis                       | `npm run cutouts`, after a new photo                                      |
| Older logs        | Redis                       | `npm run reread`, after `readTelemetry()` learned something (see below)   |

`npm run reread` keeps what no file holds: the volts at rest after landing, the mAh the charger put back, and the pack
button (`rereadLog()` in `src/model/telemetry.ts`). A new field typed in by hand has to be added there, or it is lost.

`npm run dev` and the scripts use the store in `.env.local`: with the live one there, what they change is real.

## When something looks wrong

| What you see                             | Where to look                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| A flight is missing after `npm run logs` | Its output: `?` has no sortie that day, `·` was too short or a bench check                   |
| A log you removed came back              | Its file is still on the radio: the script only knows the logs in a sortie                   |
| One pack shows as two, or two as one     | The volts at rest at each end, and the button: `groupPacks()`                                |
| A flight is on the wrong pack            | The button pressed that day, and the day the pack got it (Hangar)                            |
| Times are an hour off                    | The radio's clock, in the Hangar: it does not change to winter time by itself (`clockAhead`) |
| Air time is far too long                 | How the motor's cut is read for that model: `motorRunning()`                                 |
| A new receiver's sticks look upside down | The model's ending (` SFHSS`, ` OMP`) in `telemetry.ts`                                      |
| "2 waiting" at the top does not go away  | No network, or the sign-in is lost: sign in again in Settings                                |
| The Radio tab shows an old screen        | Is edge-tx pushed? Then wait 5 minutes and reload twice                                      |
| A lifted photo is missing                | `npm run cutouts` was not run since it was set                                               |
| Every function fails after a deploy      | An import in `api/` without its `.js` ending: it works in dev, not on Vercel                 |

## Changing it

- **A new sensor or switch** goes in `CHANNELS` (`src/model/telemetry.ts`). Older logs get it from their CSVs with
  `npm run reread`.
- **A switch that changes job on the radio** needs its date here, or every older log is read wrong.
- **A new field in the log** needs a default in `upgrade()` (`src/data/store.tsx`) if a page counts on it.
- **Edit part of an item with `patch`, not `put`**: `put` sends the whole item, and an old copy would go over newer logs.
- **At most 12 functions** fit in one deployment on this Vercel plan. There are 8.
