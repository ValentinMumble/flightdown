import type {Sortie, TelemetryLog, TelemetrySeries} from '../types';
import {pad} from './format';
import {newId} from './ids';
import {flipCounts, invertedStretches, packResistance} from './insights';
import {motorRunning} from './motor';

export {motorRunning};

/** A cell of a log: text from a CSV, or a number from a spreadsheet (days and times are numbers there). */
export type Cell = string | number | null;

/** The sensors kept from a log, and the EdgeTX columns that can hold each (receivers name them differently). */
export const CHANNELS = {
  voltage: {label: 'Pack voltage', unit: 'V', columns: ['VFAS', 'Bat', 'BtRx', 'RxBt']},
  current: {label: 'Current', unit: 'A', columns: ['Curr']},
  capacity: {label: 'Capacity used', unit: 'mAh', columns: ['Capa', 'Fuel', 'mAh']},
  rssi: {label: 'Signal', unit: 'dB', columns: ['RSSI', '1RSS', 'TRSS', 'RQly']},
  throttle: {label: 'Throttle stick', unit: '%', columns: ['Thr']},
  aileron: {label: 'Aileron stick', unit: '%', columns: ['Ail']},
  elevator: {label: 'Elevator stick', unit: '%', columns: ['Ele']},
  rudder: {label: 'Rudder stick', unit: '%', columns: ['Rud']},
  // The switches, -1 (up), 0 (middle) or 1 (down), and the 6-position buttons, -1024 to 1024 in six steps.
  sa: {label: 'Switch SA', unit: '', columns: ['SA']},
  sb: {label: 'Switch SB', unit: '', columns: ['SB']},
  sc: {label: 'Switch SC', unit: '', columns: ['SC']},
  sd: {label: 'Switch SD', unit: '', columns: ['SD']},
  se: {label: 'Switch SE', unit: '', columns: ['SE']},
  sf: {label: 'Switch SF', unit: '', columns: ['SF']},
  sg: {label: 'Switch SG', unit: '', columns: ['SG']},
  sh: {label: 'Switch SH', unit: '', columns: ['SH']},
  // "6P" until EdgeTX 2.12, which logs the TX16S's knobs and buttons as P1, P2 (the buttons) and P3. The GX10 logs its
  // pack buttons as six switches, SW1 to SW6: readTelemetry turns the one on into this same scale (BUTTON_COLUMNS),
  // whatever its P2 says (the S2 knob, the volume, there).
  buttons: {label: '6-position buttons', unit: '', columns: ['6P', 'P2']},
  // The S1 knob, -1024 to 1024 as the radio reads it: P1 since EdgeTX 2.12 (S1 before), SL1 on the GX10 on 3.0 (a slider
  // there; the TX16S's SL1 is its left slider, but its logs have P1 too, which comes first).
  s1: {label: 'S1 knob', unit: '', columns: ['P1', 'S1', 'SL1']},
  // What the radio sends on its first eight channels, in µs (1500 the centre): the Radio tab's Outputs replays them.
  ch1: {label: 'Output CH1', unit: 'µs', columns: ['CH1']},
  ch2: {label: 'Output CH2', unit: 'µs', columns: ['CH2']},
  ch3: {label: 'Output CH3', unit: 'µs', columns: ['CH3']},
  ch4: {label: 'Output CH4', unit: 'µs', columns: ['CH4']},
  ch5: {label: 'Output CH5', unit: 'µs', columns: ['CH5']},
  ch6: {label: 'Output CH6', unit: 'µs', columns: ['CH6']},
  ch7: {label: 'Output CH7', unit: 'µs', columns: ['CH7']},
  ch8: {label: 'Output CH8', unit: 'µs', columns: ['CH8']},
} as const;

/** An output channel of the log: ch1 to ch8. */
export const isOutput = (channel: string) => /^ch\d$/.test(channel);

/** The 6-position button pressed (1 to 6) from the value logged for them. */
export const buttonOf = (value: number) => Math.max(1, Math.min(6, Math.round((value + 1024) / 409.6) + 1));
/** A button (1 to 6) as the TX16S logs its 6-position buttons: -1024 to 1024 in six steps. */
const buttonValue = (button: number) => Math.round(-1024 + (button - 1) * 409.6);

/**
 * The GX10's pack buttons in its logs: one column a button, -1 off and 1 on, one always on. Not yet seen
 * in a real GX10 log (read from EdgeTX's source on 10 Dec 2026): check the first one.
 */
const BUTTON_COLUMNS = ['SW1', 'SW2', 'SW3', 'SW4', 'SW5', 'SW6'];

export type Channel = keyof typeof CHANNELS;

/**
 * How many points a log keeps per sensor: a 6-minute pack logged 5 times a second fits whole (sharp stick maps), a
 * long log is averaged down, and one log stays near 150 KB.
 */
const MAX_POINTS = 2000;

/** "RxBt(V)" → "RxBt". */
const columnName = (header: Cell) =>
  String(header ?? '')
    .replace(/\(.*$/, '')
    .trim();

function toNumber(value: Cell) {
  if (typeof value === 'number') return value;
  const number = Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

/** Seconds since midnight from "12:18:54.120", or from a fraction of a day as a workbook keeps times. */
function clockSeconds(value: Cell) {
  if (typeof value === 'number') return value * 86_400;
  const match = /^(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(String(value ?? '').trim());
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

/** "2023-04-28", "28/04/2023" or a workbook day number to YYYY-MM-DD. */
export function readDay(value: Cell): string | null {
  if (typeof value === 'number') {
    if (value < 20_000 || value > 80_000) return null;
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000);
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  const text = String(value ?? '').trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (iso) return `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
  const european = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/.exec(text);
  if (european) {
    const year = european[3].length === 2 ? `20${european[3]}` : european[3];
    let day = Number(european[1]);
    let month = Number(european[2]);
    // Day first, as the sheets this was written for; month first only when the day cannot be one.
    if (month > 12 && day <= 12) [day, month] = [month, day];
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${pad(month)}-${pad(day)}`;
  }
  return null;
}

/** True for a table whose header looks like an EdgeTX log: Date, Time and some sensors. */
export function isTelemetryHeader(header: Cell[]) {
  const names = header.map(columnName);
  const sensors = Object.values(CHANNELS).flatMap(channel => channel.columns as readonly string[]);
  return names.includes('Date') && names.includes('Time') && names.some(name => sensors.includes(name));
}

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Thins samples to at most MAX_POINTS, averaging each stretch. */
function thin(time: number[], channels: Record<string, number[]>) {
  if (time.length <= MAX_POINTS) return {time, channels};
  const size = time.length / MAX_POINTS;
  const thinTime: number[] = [];
  const thinChannels: Record<string, number[]> = Object.fromEntries(Object.keys(channels).map(key => [key, []]));
  for (let bucket = 0; bucket < MAX_POINTS; bucket += 1) {
    const from = Math.floor(bucket * size);
    const to = Math.max(from + 1, Math.floor((bucket + 1) * size));
    thinTime.push(Math.round(average(time.slice(from, to)) * 10) / 10);
    for (const [key, values] of Object.entries(channels)) {
      thinChannels[key].push(Math.round(average(values.slice(from, to)) * 100) / 100);
    }
  }
  return {time: thinTime, channels: thinChannels};
}

/** How long a current must last to count as held, not a punch, s. */
const HELD_SECONDS = 2;

/** The highest current held for HELD_SECONDS: the best average over any stretch that long (the whole log if shorter). */
export function heldCurrent(time: number[], currents: number[]): number {
  let best = 0;
  let from = 0;
  let sum = 0;
  for (let to = 0; to < currents.length; to += 1) {
    sum += currents[to] ?? 0;
    while (time[to] - time[from] > HELD_SECONDS) sum -= currents[from++] ?? 0;
    if (time[to] - time[from] >= HELD_SECONDS - 0.5 || to === currents.length - 1)
      best = Math.max(best, sum / (to - from + 1));
  }
  return best;
}

/** Seconds kept before the motor first runs and after it last stops, when a log's quiet start and end are cut. */
const SPAN_MARGIN = 5;

/**
 * The part of a log where something happens: from a few seconds before the motor first runs to a few seconds after it
 * last stops. Null when the motor never runs, or when cutting the rest would save under 10 seconds.
 */
export function activeSpan(series: TelemetrySeries): {from: number; to: number} | null {
  const running = motorRunning(series.channels);
  const first = running.indexOf(true);
  if (first < 0 || !series.time.length) return null;
  const last = running.lastIndexOf(true);
  const start = series.time[0];
  const end = series.time[series.time.length - 1];
  const from = Math.max(start, series.time[first] - SPAN_MARGIN);
  const to = Math.min(end, series.time[last] + SPAN_MARGIN);
  return from - start + (end - to) >= 10 ? {from, to} : null;
}

/**
 * Reads an EdgeTX log (a CSV from the radio's LOGS folder, or the same table pasted in a sheet): the summary kept
 * with the sortie, and the samples kept apart for its charts.
 */
export function readTelemetry(rows: Cell[][], name: string): {log: TelemetryLog; series: TelemetrySeries} | null {
  const headerIndex = rows.findIndex(row => row && isTelemetryHeader(row));
  if (headerIndex < 0) return null;
  const header = rows[headerIndex].map(columnName);
  const dateColumn = header.indexOf('Date');
  const timeColumn = header.indexOf('Time');
  const columns = Object.fromEntries(
    (Object.keys(CHANNELS) as Channel[]).map(channel => [
      channel,
      (CHANNELS[channel].columns as readonly string[]).map(column => header.indexOf(column)).find(index => index >= 0),
    ]),
  ) as Record<Channel, number | undefined>;
  // A model that changed receivers logs its old sensors too, at 0 all along (the M2 EVO OMP has two RSSI columns): the
  // signal is the first column that heard something.
  columns.rssi =
    CHANNELS.rssi.columns
      .flatMap(column => header.flatMap((name, index) => (name === column ? [index] : [])))
      .find(index => rows.slice(headerIndex + 1).some(row => row && (toNumber(row[index] ?? null) ?? 0) !== 0)) ??
    columns.rssi;
  const switchButtons = BUTTON_COLUMNS.map(column => header.indexOf(column));
  const buttonsFromSwitches = switchButtons.every(index => index >= 0);
  if (buttonsFromSwitches) columns.buttons = undefined;

  const time: number[] = [];
  const channels: Record<string, number[]> = {};
  let day: string | null = null;
  let firstClock: number | null = null;
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row) continue;
    const clock = clockSeconds(row[timeColumn] ?? null);
    if (clock === null) continue;
    day ??= readDay(row[dateColumn] ?? null);
    firstClock ??= clock;
    // A log that runs past midnight keeps counting up.
    time.push(clock < firstClock ? clock + 86_400 - firstClock : clock - firstClock);
    for (const channel of Object.keys(columns) as Channel[]) {
      const column = columns[channel];
      if (column === undefined) continue;
      let value = toNumber(row[column] ?? null) ?? 0;
      // Sticks run from -1024 to 1024: throttle shown as 0 to 100 %, the others as -100 to 100 % around centre.
      if (channel === 'throttle') value = Math.round(((value + 1024) / 2048) * 100);
      else if (channel === 'aileron' || channel === 'elevator' || channel === 'rudder') {
        value = Math.round((value / 1024) * 100);
      }
      (channels[channel] ??= []).push(value);
    }
    if (buttonsFromSwitches) {
      const on = switchButtons.findIndex(column => (toNumber(row[column] ?? null) ?? 0) > 0);
      (channels.buttons ??= []).push(buttonValue(on < 0 ? 1 : on + 1));
    }
  }
  if (time.length < 2 || firstClock === null) return null;
  // On OMP the outputs are the receiver's: CH3 the collective (CH6 on the SBUS model), CH6 the idle up, and no motor
  // output, so the time in the air comes from the current (the radio's estimate).
  if (isOmpLog(name)) {
    if (channels.ch3) channels.ch6 = channels.ch3;
    else delete channels.ch6;
    delete channels.ch3;
  }
  // On S-FHSS the model reverses every channel the other way: turned over, they read as the M2 EVO's always do.
  if (isSfhssLog(name)) {
    for (const channel of ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6']) {
      if (channels[channel]) channels[channel] = channels[channel].map(value => 2 * CENTRE - value);
    }
  }

  const duration = time[time.length - 1];
  const round = (value: number) => Math.round(value * 100) / 100;
  const voltages = (channels.voltage ?? []).filter(value => value > 0.5);
  const currents = channels.current ?? [];
  const signals = (channels.rssi ?? []).filter(value => value > 0);
  // At rest at either end: the median of the volts read under 3 A in the first or last 3 s.
  const resting = (near: (second: number) => boolean) => {
    const values = time.flatMap((second, index) => {
      const volts = channels.voltage?.[index] ?? 0;
      return near(second) && volts > 0.5 && (currents[index] ?? 0) < 3 ? [volts] : [];
    });
    return values.length ? round(values.sort((left, right) => left - right)[Math.floor(values.length / 2)]) : undefined;
  };
  let mAh: number | undefined;
  if (channels.capacity?.some(value => value > 0)) mAh = Math.max(...channels.capacity);
  else if (currents.length) {
    let used = 0;
    for (let index = 1; index < time.length; index += 1) {
      used += ((currents[index] + currents[index - 1]) / 2) * ((time[index] - time[index - 1]) / 3600) * 1000;
    }
    mAh = Math.round(used);
  }
  if (!channels.capacity?.some(value => value > 0)) delete channels.capacity;
  const startVoltage = resting(second => second <= 3);
  const endVoltage = resting(second => second >= duration - 3);
  // A count that does not start near 0 was carried on from the file before: the pack counts this file from there.
  const mAhFrom = channels.capacity && channels.capacity[0] > 5 ? Math.round(channels.capacity[0]) : undefined;
  // In the air: each sample with the motor running, as the radio's PACK timer counts it.
  const running = motorRunning(channels);
  let flying = 0;
  for (let index = 1; index < running.length; index += 1) {
    if (running[index]) flying += time[index] - time[index - 1];
  }

  // Upside down, and the whole flips and rolls, read from every sample before they are thinned.
  const upsideDown = invertedStretches({id: '', time, channels}).reduce((sum, stretch) => sum + stretch.seconds, 0);
  const flips = flipCounts({id: '', time, channels});

  const id = newId();
  const clock = Math.floor(firstClock);
  const start = day
    ? `${day}T${pad(Math.floor(clock / 3600))}:${pad(Math.floor((clock % 3600) / 60))}:${pad(clock % 60)}`
    : undefined;
  // The pack: the 6-position button pressed through most of the log.
  const pressed = (channels.buttons ?? []).map(buttonOf);
  const counts = pressed.reduce<Record<number, number>>(
    (tally, button) => ({...tally, [button]: (tally[button] ?? 0) + 1}),
    {},
  );
  const packButton = pressed.length
    ? Number(Object.entries(counts).sort((left, right) => right[1] - left[1])[0][0])
    : undefined;
  // The samples as kept; the pack's resistance from every sample, before they are thinned.
  const series = {id, ...thin(time, channels)};
  const resistance = packResistance({id, time, channels});
  const log: TelemetryLog = {
    id,
    name,
    start,
    duration: Math.round(duration),
    samples: time.length,
    ...(mAh !== undefined && {mAh}),
    ...(mAhFrom !== undefined && {mAhFrom}),
    ...(voltages.length && {minVoltage: round(Math.min(...voltages))}),
    ...(startVoltage !== undefined && {startVoltage}),
    ...(endVoltage !== undefined && {endVoltage}),
    ...(currents.length && {maxCurrent: round(Math.max(...currents)), avgCurrent: round(average(currents))}),
    ...(currents.length && {heldCurrent: round(heldCurrent(time, currents))}),
    ...(signals.length && {minRssi: Math.min(...signals)}),
    ...(packButton !== undefined && {packButton}),
    ...((channels.ch3?.length || currents.length) && {flying: Math.round(flying)}),
    ...(channels.ch6?.length && (currents.length || channels.ch3?.length) && {inverted: Math.round(upsideDown)}),
    ...(Object.keys(flips).length > 0 && {flips}),
    ...(resistance !== null && {resistance: Math.round(resistance)}),
  };
  return {log, series};
}

/** A model flown on a heli's own OMP receiver is named for the heli plus this ("M2 EVO OMP"). */
const OMP_MODEL = /\s+OMP$/i;
/** And one flown on an S-FHSS receiver plus this ("M2 EVO SFHSS"). */
const SFHSS_MODEL = /\s+SFHSS$/i;
/** An output's centre (µs). */
const CENTRE = 1500;

/** The radio's model a log is named after ("M2 EVO SFHSS"). */
const loggedModel = (fileName: string) => /^(.*)-\d{4}-\d{2}-\d{2}-\d{6}\.csv$/i.exec(fileName)?.[1]?.trim();

/**
 * "M2 EVO-2023-04-28-121854.csv" → "M2 EVO", the heli's name as the radio's model names it ("M2 EVO OMP-..." too: the
 * same heli on its own receiver, "M2 EVO SFHSS-..." on the S-FHSS one).
 */
export function modelFromFileName(fileName: string) {
  return loggedModel(fileName)?.replace(OMP_MODEL, '').replace(SFHSS_MODEL, '') ?? null;
}

/** Whether a log is of a model flown on the heli's own OMP receiver, whose outputs are its OMP channels. */
export const isOmpLog = (fileName: string) => OMP_MODEL.test(loggedModel(fileName) ?? '');

/** Whether a log is of a model flown on an S-FHSS receiver, whose outputs run upside down against the FrSky one's. */
export const isSfhssLog = (fileName: string) => SFHSS_MODEL.test(loggedModel(fileName) ?? '');

export const simple = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();

/** Whether a heli is named like the radio's model: the model's name from the start of any word ("WLtoys K110S"). */
export const namedLike = (heliName: string, model: string) => ` ${simple(heliName)}`.includes(` ${simple(model)}`);

/**
 * The sortie a log belongs to: one on the log's day, on the heli named like the radio's model; the longest that day
 * when the log does not name its model. None when the named model did not fly that day.
 */
export function matchSortie(
  log: TelemetryLog,
  model: string | null,
  sorties: Sortie[],
  heliName: (id: string) => string,
) {
  const day = log.start?.slice(0, 10);
  if (!day) return null;
  const sameDay = sorties.filter(sortie => sortie.date === day);
  if (!sameDay.length) return null;
  const candidates = model ? sameDay.filter(sortie => namedLike(heliName(sortie.heliId), model)) : sameDay;
  if (!candidates.length) return null;
  return candidates.reduce((best, sortie) =>
    sortie.packs * (sortie.timer ?? 0) > best.packs * (best.timer ?? 0) ? sortie : best,
  );
}

/** A channel's value at a moment between two samples, drawn in a straight line between them; null with no samples. */
export function sampleAt(time: number[], values: number[] | undefined, second: number): number | null {
  if (!values?.length || !time.length) return null;
  const last = Math.min(time.length, values.length) - 1;
  if (second <= time[0]) return values[0];
  if (second >= time[last]) return values[last];
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (time[middle] <= second) low = middle;
    else high = middle;
  }
  const span = time[high] - time[low] || 1;
  return values[low] + ((values[high] - values[low]) * (second - time[low])) / span;
}

/**
 * A log read again from its file: the new figures, with what no file holds kept from before. That is its id, what was
 * typed in after the flight, and the pack button, set by hand on some (the K110S's, by their order in the day).
 */
export function rereadLog(before: TelemetryLog, fresh: TelemetryLog): TelemetryLog {
  const {id, packButton = fresh.packButton, landedVoltage, landedCells, chargedMah} = before;
  return {
    ...fresh,
    id,
    ...(packButton !== undefined && {packButton}),
    ...(landedVoltage !== undefined && {landedVoltage}),
    ...(landedCells !== undefined && {landedCells}),
    ...(chargedMah !== undefined && {chargedMah}),
  };
}
