import {describe, expect, it} from 'vitest';
import type {Battery, Pack, TelemetryLog, TelemetrySeries} from '../types';
import {
  buttonPack,
  crashesIn,
  groupPacks,
  joinSeries,
  landedReading,
  nextPacks,
  type PackRecord,
  packUsed,
  radioSeconds,
  radioTime,
  withLanded,
} from './packs';

const file = (id: string, start: string | undefined, duration: number, extra: Partial<TelemetryLog> = {}) =>
  ({id, name: `${id}.csv`, start, duration, samples: duration, ...extra}) as TelemetryLog;

describe('volts at rest once landed', () => {
  const log = file('landed', '2026-12-23T15:54:40', 108);

  it('adds the cells up once they are all in', () => {
    const two = withLanded(log, [3.54, 3.7, undefined]);
    expect(landedReading([two], 3)).toEqual({cells: [3.54, 3.7, undefined], total: undefined});
    const three = withLanded(two, [3.54, 3.7, 3.69]);
    expect(landedReading([log, three], 3)).toEqual({cells: [3.54, 3.7, 3.69], total: 10.93});
  });

  it('goes back to nothing when the cells are emptied', () => {
    expect(withLanded(withLanded(log, [3.8]), [undefined])).toEqual(log);
  });

  it('reads a whole pack kept without its cells', () => {
    expect(landedReading([{...log, landedVoltage: 3.78}], 1)).toEqual({cells: [3.78], total: 3.78});
    expect(landedReading([{...log, landedVoltage: 11.34}], 3)).toEqual({
      cells: [undefined, undefined, undefined],
      total: 11.34,
    });
  });
});

describe('groupPacks', () => {
  // The files of 28 Apr 2023: the second pack was logged in two files 5 seconds apart.
  const logs = [
    file('third', '2023-04-28T12:46:01', 161, {mAh: 228, minVoltage: 10.9, maxCurrent: 23.5, avgCurrent: 10}),
    file('first', '2023-04-28T12:18:54', 297, {mAh: 620, minVoltage: 10.41, maxCurrent: 26.1, avgCurrent: 12}),
    file('second', '2023-04-28T12:43:01', 175, {mAh: 368, minVoltage: 10.58, maxCurrent: 23.6, avgCurrent: 7}),
  ];

  it('keeps files a few seconds apart apart when their buttons name two packs', () => {
    const swapped = [
      file('one', '2026-11-12T17:02:07', 263, {packButton: 6}),
      file('two', '2026-11-12T17:06:50', 120, {packButton: 3}),
      file('split', '2026-11-12T17:08:55', 60, {packButton: 3}),
    ];
    expect(groupPacks(swapped).map(pack => pack.files.map(one => one.id))).toEqual([['one'], ['two', 'split']]);
  });

  it('joins the closest files when the sortie says fewer packs, never across two buttons', () => {
    // The K110S on 23 Nov 2026: a crash after 24 s, relaunched on the same pack 48 s later; 3 packs said.
    const day = [
      file('first', '2026-11-23T16:24:56', 321),
      file('crash', '2026-11-23T16:44:52', 24),
      file('again', '2026-11-23T16:46:04', 203),
      file('last', '2026-11-23T17:13:37', 276),
    ];
    expect(groupPacks(day).length).toBe(4);
    expect(groupPacks(day, 3).map(pack => pack.files.map(one => one.id))).toEqual([
      ['first'],
      ['crash', 'again'],
      ['last'],
    ]);
    const buttons = day.map((one, index) => ({...one, packButton: index + 1}));
    expect(groupPacks(buttons, 3).length).toBe(4);
  });

  it('joins files on one button minutes apart: disarmed after a crash and flown on', () => {
    // The K110S on 25 Nov 2026: XK #2 crashed, picked up, armed again 70 s later.
    const day = [
      file('one', '2026-11-25T13:50:09', 40, {packButton: 2}),
      file('two', '2026-11-25T13:51:08', 38, {packButton: 2}),
      file('three', '2026-11-25T13:52:56', 108, {packButton: 2}),
      file('next', '2026-11-25T13:55:51', 202, {packButton: 3}),
    ];
    expect(groupPacks(day).map(pack => pack.files.map(one => one.id))).toEqual([['one', 'two', 'three'], ['next']]);
  });

  it('tells packs apart by their volts at rest: a fresh one starts high, a flown one where it stopped', () => {
    const day = [
      file('flown', '2026-11-20T16:32:08', 133, {startVoltage: 12.51, endVoltage: 11.53}),
      file('on', '2026-11-20T16:35:30', 240, {startVoltage: 11.56, endVoltage: 11.13}),
      file('fresh', '2026-11-20T16:39:40', 236, {startVoltage: 12.36, endVoltage: 10.91}),
    ];
    expect(groupPacks(day).map(pack => pack.files.map(one => one.id))).toEqual([['flown', 'on'], ['fresh']]);
  });

  it('joins files a few seconds apart into one pack, in the order flown', () => {
    const packs = groupPacks(logs);
    expect(packs.map(pack => pack.files.map(one => one.id))).toEqual([['first'], ['second', 'third']]);
  });

  it('sums up a joined pack: its whole span, the lowest voltage, the highest current, the time-weighted average', () => {
    const [, joined] = groupPacks(logs);
    expect(joined).toMatchObject({
      start: '2023-04-28T12:43:01',
      duration: 341,
      mAh: 596,
      minVoltage: 10.58,
      maxCurrent: 23.6,
      samples: 336,
    });
    expect(joined.avgCurrent).toBeCloseTo((7 * 175 + 10 * 161) / 336, 2);
  });

  it("adds up its files' time in the air, and says none when a file does not know its own", () => {
    const first = file('one', '2026-12-22T13:01:41', 374, {flying: 89});
    const next = file('two', '2026-12-22T13:08:00', 60, {flying: 21});
    expect(groupPacks([first, next]).map(pack => pack.flying)).toEqual([110]);
    expect(groupPacks([first, {...next, flying: undefined}])[0].flying).toBeUndefined();
  });

  it('counts a file whose mAh count carried on from the file before from where it started', () => {
    const [pack] = groupPacks([
      file('one', '2026-11-20T16:32:08', 133, {mAh: 290}),
      file('two', '2026-11-20T16:34:23', 240, {mAh: 633, mAhFrom: 290}),
    ]);
    expect(pack.mAh).toBe(633);
  });

  it('keeps files a pack swap apart as separate packs, and a file with no start on its own at the end', () => {
    const packs = groupPacks([file('alone', undefined, 60), ...logs.slice(1)]);
    expect(packs.map(pack => pack.files.map(one => one.id))).toEqual([['first'], ['second'], ['alone']]);
  });
});

describe('joinSeries', () => {
  const series = (id: string, time: number[], channels: Record<string, number[]>): TelemetrySeries => ({
    id,
    time,
    channels,
  });

  it('places each file at its own start in the pack and keeps the sensors every file has', () => {
    const [pack] = groupPacks([file('one', '2023-04-28T12:43:01', 2), file('two', '2023-04-28T12:43:05', 2)]);
    const joined = joinSeries(pack, [
      series('one', [0, 1, 2], {current: [6, 7, 8], rssi: [90, 90, 90]}),
      series('two', [0, 1, 2], {current: [7, 6, 0]}),
    ]);
    expect(joined.time).toEqual([0, 1, 2, 4, 5, 6]);
    expect(Object.keys(joined.channels)).toEqual(['current']);
    expect(joined.channels.current).toEqual([6, 7, 8, 7, 6, 0]);
  });

  it("carries the radio's mAh count on when the second file starts it again from zero", () => {
    const [pack] = groupPacks([file('one', '2023-04-28T12:43:01', 1), file('two', '2023-04-28T12:43:03', 1)]);
    const joined = joinSeries(pack, [
      series('one', [0, 1], {capacity: [100, 368]}),
      series('two', [0, 1], {capacity: [0, 228]}),
    ]);
    expect(joined.channels.capacity).toEqual([100, 368, 368, 596]);
    expect(packUsed(joined)).toBe(596);
  });
});

describe('buttonPack', () => {
  const kind = (id: string, name: string, packs: Pack[]) =>
    ({id, name, cells: 3, capacity: 700, packs, heliIds: []}) as Battery;
  const batteries = [
    kind('omp', 'OMPHobby 3S 750 mAh 60C', [
      {number: 1, button: 3, since: '2026-11-11', dead: '2026-11-12'},
      {number: 2, button: 4, since: '2026-11-11'},
      {number: 3, dead: '2026-11-11'},
    ]),
    kind('gens', 'Gens Ace 3S 700 mAh 60C', [
      {number: 1, button: 1, since: '2026-11-11'},
      {number: 2, button: 2, since: '2026-11-11', dead: '2026-11-12'},
    ]),
    kind('gens-750', 'Gens Ace 3S 750 mAh', [
      {number: 3, button: 2, since: '2026-11-13'},
      {number: 4, button: 3, since: '2026-11-13'},
    ]),
  ];

  it('names a button by the pack that had it that day, a dead one included', () => {
    expect(buttonPack(2, batteries, '2026-11-12')).toBe('Gens Ace #2');
    expect(buttonPack(3, batteries, '2026-11-12')).toBe('OMPHobby #1');
    expect(buttonPack(2, batteries, '2026-11-10')).toBeNull();
  });

  it("names a button only by the flown heli's own kinds of pack", () => {
    const flown = batteries.map(battery => ({...battery, heliIds: battery.id === 'gens' ? ['m2'] : []}));
    expect(buttonPack(1, flown, '2026-11-12', 'm2')).toBe('Gens Ace #1');
    expect(buttonPack(1, flown, '2026-11-12', 'k110s')).toBeNull();
  });

  it("gives a dead pack's button to the pack given it last", () => {
    expect(buttonPack(1, batteries, '2026-11-13')).toBe('Gens Ace #1');
    expect(buttonPack(2, batteries, '2026-11-13')).toBe('Gens Ace #3');
    expect(buttonPack(3, batteries, '2026-11-13')).toBe('Gens Ace #4');
    expect(buttonPack(4, batteries, '2026-11-13')).toBe('OMPHobby #2');
  });

  it('keeps the logs on a button a pack moved off its own until the day it moved', () => {
    const moved = [
      ...batteries.slice(0, 2),
      kind('gens-750', 'Gens Ace 3S 750 mAh', [
        {number: 3, button: 1, since: '2026-11-21', earlier: [{button: 2, since: '2026-11-13', until: '2026-11-21'}]},
        {number: 4, button: 3, since: '2026-11-13'},
      ]),
    ];
    expect(buttonPack(2, moved, '2026-11-20')).toBe('Gens Ace #3');
    expect(buttonPack(1, moved, '2026-11-20')).toBe('Gens Ace #1');
    expect(buttonPack(1, moved, '2026-11-21')).toBe('Gens Ace #3');
    expect(buttonPack(2, moved, '2026-11-21')).toBe('Gens Ace #2');
  });
});

describe('radio times', () => {
  it('measure between two times with no time zone in between', () => {
    expect(radioSeconds('2026-10-25T03:30:00') - radioSeconds('2026-10-25T01:30:00')).toBe(7200);
    expect(radioTime(radioSeconds('2026-11-24T16:09:02') + 58)).toBe('2026-11-24T16:10:00');
  });

  it("find a sortie's crashes in a pack, as seconds of its log", () => {
    const pack = {start: '2026-11-24T16:08:09', duration: 120};
    const crashes = ['2026-11-24T16:09:02', '2026-11-24T16:10:12', '2026-11-24T16:15:08', '2026-11-24T16:08:00'];
    expect(crashesIn(pack, crashes)).toEqual([53, 123]);
    expect(crashesIn({duration: 120}, crashes)).toEqual([]);
  });
});

describe('the packs to take next', () => {
  const record = (number: number, flights: number, last?: string, first?: number, latest?: number, dead?: string) =>
    ({
      battery: {id: 'b', name: 'Gens', cells: 2},
      pack: {number, ...(dead && {dead})},
      label: `#${number}`,
      flights,
      last,
      first,
      latest,
      readings: [],
      mahs: [],
      lows: [],
    }) as unknown as PackRecord;

  it('takes the most rested first, fewer flights on a tie, tiring last, never worn or dead ones', () => {
    const rested = record(1, 10, '2026-11-01', 10, 11);
    const recent = record(2, 4, '2026-11-24', 10, 10);
    const tie = record(3, 2, '2026-11-01', 10, 10);
    const tiring = record(4, 1, '2026-10-01', 10, 16);
    const worn = record(5, 1, '2026-10-01', 10, 22);
    const dead = record(6, 1, '2026-10-01', 10, 10, '2026-11-02');
    const {next} = nextPacks([rested, recent, tie, tiring, worn, dead], '2026-11-25');
    expect(next.map(one => one.label)).toEqual(['#3', '#1', '#2', '#4']);
  });

  it('puts the packs unflown 10 days or more at storage charge, longest first', () => {
    const {storage} = nextPacks(
      [record(1, 3, '2026-11-20'), record(2, 3, '2026-11-01'), record(3, 3, '2026-11-14'), record(4, 0)],
      '2026-11-25',
    );
    expect(storage.map(({record: one, days}) => `${one.label} ${days}`)).toEqual(['#2 24', '#3 11']);
  });
});
