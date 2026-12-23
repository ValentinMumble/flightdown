import {describe, expect, it} from 'vitest';
import type {Sortie} from '../types';
import {crashTrend, daysSinceCrash, monthly, monthRange, sessionLength, streaks, totals} from './stats';

let count = 0;
const sortie = (date: string, packs: number, crashes: number | null, timer: number | null = 300): Sortie => ({
  id: `s${(count += 1)}`,
  date,
  heliId: 'h',
  packs,
  timer,
  crashes,
  broken: [],
  skills: [],
  notes: '',
  links: [],
  telemetry: [],
  loggedAt: `${date}T20:00:00`,
});

describe('totals', () => {
  it('leaves sorties with an unknown crash count out of the rates', () => {
    const all = totals([sortie('2026-01-01', 4, 2), sortie('2026-01-02', 2, null), sortie('2026-01-02', 4, 0)]);
    expect(all.airtime).toBe(10 * 300);
    expect(all.crashes).toBe(2);
    expect(all.packsPerCrash).toBe(4);
    // 8 known packs of 5 min, 2 crashes: 20 min in the air per crash.
    expect(all.timePerCrash).toBe((8 * 300) / 2);
    expect(all.crashesPerHour).toBeCloseTo(2 / ((8 * 300) / 3600));
    expect(all.flyingDays).toBe(2);
  });

  it('counts no airtime without a timer', () => {
    expect(totals([sortie('2026-01-01', 3, 0, null)]).airtime).toBe(0);
  });
});

describe('monthly', () => {
  it('keeps empty months between two sorties', () => {
    const months = monthly([sortie('2025-11-20', 2, 0), sortie('2026-02-01', 1, 1)]);
    expect(months.map(month => month.month)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(months[1].airtime).toBe(0);
    expect(monthRange('2025-12', '2026-01')).toEqual(['2025-12', '2026-01']);
  });
});

describe('streaks', () => {
  it('finds the current and the longest crash-free runs', () => {
    const runs = streaks(
      [sortie('2026-01-01', 3, 0), sortie('2026-01-02', 5, 0), sortie('2026-01-03', 2, 1), sortie('2026-01-10', 4, 0)],
      '2026-01-12',
    );
    expect(runs.crashFreePacks).toBe(4);
    expect(runs.longestCrashFree?.packs).toBe(8);
    expect(runs.daysSinceLast).toBe(2);
    expect(runs.longestBreak?.days).toBe(7);
  });

  it('orders a day by when its sorties flew, not when they were written down', () => {
    // 24 Nov 2026: the K110S crashed at Soye at 13:17, then the M2 EVO flew 5 packs; both written down together.
    const flown = (start: string) => [{id: start, name: `${start}.csv`, start, duration: 200, samples: 1000}];
    const crashed = {
      ...sortie('2026-11-24', 1, 1),
      telemetry: flown('2026-11-24T13:15:04'),
      loggedAt: '2026-11-24T14:00:00',
    };
    const after = {
      ...sortie('2026-11-24', 5, 0),
      telemetry: flown('2026-11-24T13:19:53'),
      loggedAt: '2026-11-24T14:00:00',
    };
    expect(streaks([after, crashed], '2026-11-24').crashFreePacks).toBe(5);
  });
});

describe('sessionLength', () => {
  const logs = (...starts: string[]) =>
    starts.map(start => ({id: start, name: `${start}.csv`, start, duration: 200, samples: 1000}));
  const session = (...starts: string[]) =>
    sessionLength({...sortie('2026-12-22', starts.length, 0), telemetry: logs(...starts)});

  it('counts the time between packs', () => {
    expect(session('2026-12-22T13:00:00', '2026-12-22T13:30:00')).toBe(2000);
  });

  it('leaves out a break of an hour or more', () => {
    expect(session('2026-12-22T15:38:00', '2026-12-22T13:00:00', '2026-12-22T13:10:00')).toBe(1000);
  });
});

describe('crashTrend', () => {
  it('slides a window over the sorties with a known count', () => {
    const sorties = Array.from({length: 12}, (_, index) =>
      sortie(`2026-01-${String(index + 1).padStart(2, '0')}`, 2, index < 6 ? 1 : 0),
    );
    const trend = crashTrend(sorties, 10);
    expect(trend).toHaveLength(3);
    expect(trend[0].rate).toBeCloseTo(6 / ((20 * 300) / 3600));
    expect(trend[2].rate).toBeCloseTo(4 / ((20 * 300) / 3600));
  });
});

describe('daysSinceCrash', () => {
  it('counts the days from the last crash, whatever came after it', () => {
    const log = [sortie('2025-07-01', 3, 1), sortie('2025-07-20', 2, 2), sortie('2025-08-10', 3, 0)];
    expect(daysSinceCrash(log, '2025-08-20')).toBe(31);
  });

  it('is null with no crash at all', () => {
    expect(daysSinceCrash([sortie('2025-08-10', 3, 0), sortie('2025-08-11', 2, null)], '2025-08-20')).toBeNull();
  });
});
