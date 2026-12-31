import {describe, expect, it} from 'vitest';
import type {Sortie} from '../types';
import {parseCsv} from './csv';
import {
  activeSpan,
  heldCurrent,
  matchSortie,
  modelFromFileName,
  motorRunning,
  readDay,
  rereadLog,
  readTelemetry,
  sampleAt,
} from './telemetry';
import {
  describeFlips,
  estimateCells,
  flipCounts,
  invertedStretches,
  packOf,
  telemetryInsights,
  turnOvers,
} from './insights';

/** A made-up EdgeTX log of a 3S pack: hover, then the pack sags and the ESC cuts with the throttle up. */
function edgeTxLog() {
  const lines = ['Date,Time,RSSI(dB),RxBt(V),Curr(A),VFAS(V),Thr'];
  for (let second = 0; second < 60; second += 1) {
    const flying = second >= 5 && second < 50;
    const amps = flying ? 12 + (second % 5 === 0 ? 8 : 0) : 0;
    const volts = flying ? 12.2 - second * 0.06 - (second % 5 === 0 ? 0.3 : 0) : second < 5 ? 12.5 : 10.4;
    const throttle = second >= 5 ? 700 : -1024;
    lines.push(
      `2023-05-03,12:48:${String(second).padStart(2, '0')}.100,${flying ? 80 : 100},5.0,${amps},${volts.toFixed(2)},${throttle}`,
    );
  }
  return lines.join('\n');
}

describe('readDay', () => {
  it('reads ISO days, European days and spreadsheet day numbers', () => {
    expect(readDay('2023-05-03')).toBe('2023-05-03');
    expect(readDay('03/05/2023')).toBe('2023-05-03');
    expect(readDay(44538)).toBe('2021-12-08');
    expect(readDay(2021)).toBeNull();
  });
});

describe('readTelemetry', () => {
  it('sums up an EdgeTX log', () => {
    const read = readTelemetry(parseCsv(edgeTxLog()), 'M2 EVO-2023-05-03-124800.csv');
    expect(read).not.toBeNull();
    expect(read!.log.start).toBe('2023-05-03T12:48:00');
    expect(read!.log.duration).toBe(59);
    expect(read!.log.maxCurrent).toBe(20);
    expect(read!.log.mAh).toBeGreaterThan(150);
    expect(read!.series.channels.throttle[10]).toBe(84);
    // In the air from 5 s to 50 s: the motor under load (12 A and more).
    expect(read!.log.flying).toBe(45);
  });

  it('reads the 6-position button from EdgeTX 2.12 logs, where it is P2', () => {
    const lines = [
      'Date,Time,VFAS(V),P1,P2,P3',
      '2026-11-12,16:10:32.210,0.00,-1024,615,0',
      '2026-11-12,16:10:32.410,0.00,-1024,615,0',
    ];
    const read = readTelemetry(parseCsv(lines.join('\n')), 'M2 EVO-2026-11-12-161032.csv');
    expect(read!.log.packButton).toBe(5);
  });

  it('reads the S1 knob from EdgeTX 2.12 logs, where it is P1, as the radio reads it', () => {
    const lines = [
      'Date,Time,VFAS(V),P1,P2',
      '2026-11-20,16:38:43.010,12.4,-10,615',
      '2026-11-20,16:38:43.210,12.4,512,615',
    ];
    const read = readTelemetry(parseCsv(lines.join('\n')), 'M2 EVO-2026-11-20-163843.csv');
    expect(read!.series.channels.s1).toEqual([-10, 512]);
  });

  it('reads the GX10 logs: S1 as SL1 and the pack button from SW1 to SW6', () => {
    const lines = [
      'Date,Time,VFAS(V),SL1,SL2,SC,SW1,SW2,SW3,SW4,SW5,SW6',
      '2026-12-20,10:00:00.000,12.4,-10,0,-1,-1,-1,-1,1,-1,-1',
      '2026-12-20,10:00:00.200,12.4,512,0,-1,-1,-1,-1,1,-1,-1',
    ];
    const read = readTelemetry(parseCsv(lines.join('\n')), 'M2 EVO-2026-12-20-100000.csv');
    expect(read!.series.channels.s1).toEqual([-10, 512]);
    expect(read!.log.packButton).toBe(4);
  });

  it('reads the pack button from SW1 to SW6 on a GX10 on EdgeTX 2.12, where P2 is the S2 knob', () => {
    const lines = [
      'Date,Time,VFAS(V),P1,P2,SW1,SW2,SW3,SW4,SW5,SW6',
      '2026-12-20,10:00:00.000,12.4,-10,1024,-1,1,-1,-1,-1,-1',
      '2026-12-20,10:00:00.200,12.4,512,1024,-1,1,-1,-1,-1,-1',
    ];
    const read = readTelemetry(parseCsv(lines.join('\n')), 'M2 EVO-2026-12-20-100000.csv');
    expect(read!.series.channels.s1).toEqual([-10, 512]);
    expect(read!.log.packButton).toBe(2);
  });

  it('counts the time in the air from the motor output, low current or not', () => {
    // CH3 at cut (2012 µs, reversed) while the pack draws nothing; on from 2 s to 6 s, drawing 0.5 A at moments.
    const lines = ['Date,Time,Curr(A),CH3(us)'];
    for (let second = 0; second < 10; second += 1) {
      const on = second >= 2 && second < 6;
      lines.push(`2026-11-12,17:17:0${second}.000,${on ? (second % 2 ? 0.5 : 6) : 0},${on ? 1424 : 2012}`);
    }
    expect(readTelemetry(parseCsv(lines.join('\n')), 'M2 EVO-2026-11-12-171700.csv')!.log.flying).toBe(4);
  });

  it('finds the sortie of the log, on the heli named like the model', () => {
    const read = readTelemetry(parseCsv(edgeTxLog()), 'M2 EVO-2023-05-03-124800.csv')!;
    const base = {
      packs: 3,
      timer: 280,
      crashes: 0,
      broken: [],
      skills: [],
      notes: '',
      links: [],
      telemetry: [],
      loggedAt: '',
    };
    const sorties: Sortie[] = [
      {...base, id: 'a', date: '2023-05-03', heliId: 'm1'},
      {...base, id: 'b', date: '2023-05-03', heliId: 'm2'},
      {...base, id: 'c', date: '2023-05-03', heliId: 'k1'},
    ];
    const names: Record<string, string> = {m1: 'M1', m2: 'M2 EVO 🟠', k1: 'WLtoys K110S'};
    expect(modelFromFileName('M2 EVO-2023-05-03-124800.csv')).toBe('M2 EVO');
    expect(modelFromFileName('M2 EVO OMP-2026-12-23-124800.csv')).toBe('M2 EVO');
    expect(matchSortie(read.log, 'M2 EVO', sorties, id => names[id])?.id).toBe('b');
    // The model's name may start any word of the heli's, not only its first.
    expect(matchSortie(read.log, 'K110S', sorties, id => names[id])?.id).toBe('c');
    expect(matchSortie(read.log, 'M4', sorties, id => names[id])).toBeNull();
    expect(matchSortie(read.log, 'EVO 2', sorties, id => names[id])).toBeNull();
  });
});

describe('a log flown on the S-FHSS receiver', () => {
  const text = 'Date,Time,CH3(us),CH6(us)\n2026-12-23,13:01:41.000,988,1500\n2026-12-23,13:01:42.000,1700,1800';

  it('is the M2 EVO, its outputs turned over to read as on the FrSky one', () => {
    expect(modelFromFileName('M2 EVO SFHSS-2026-12-23-130141.csv')).toBe('M2 EVO');
    const flipped = readTelemetry(parseCsv(text), 'M2 EVO SFHSS-2026-12-23-130141.csv')?.series.channels;
    const plain = readTelemetry(parseCsv(text), 'M2 EVO-2026-12-23-130141.csv')?.series.channels;
    expect(plain?.ch3).toEqual([988, 1700]);
    expect(flipped?.ch3).toEqual([2012, 1300]);
    expect(flipped?.ch6).toEqual([1500, 1200]);
  });
});

describe('a log with two RSSI columns', () => {
  it('reads the one that heard something, not the old receiver left at 0', () => {
    const rows = parseCsv(
      'Date,Time,RSSI(dB),Curr(A),RSSI\n2026-12-22,13:01:41.000,0,6.6,0\n2026-12-22,13:01:42.000,0,6.6,46\n2026-12-22,13:01:43.000,0,6.6,33',
    );
    const read = readTelemetry(rows, 'M2 EVO OMP-2026-12-22-130141.csv');
    expect(read?.series.channels.rssi).toEqual([0, 46, 33]);
    expect(read?.log.minRssi).toBe(33);
  });
});

describe('invertedStretches', () => {
  // Hover at +1.5° on a reversed CH6 (1436 µs); upside down at -9° (1884 µs) from 5 s to 10 s, a 1 s flip at 12 s.
  const time = Array.from({length: 41}, (_, index) => index / 2);
  const ch6 = time.map(second => ((second >= 5 && second < 10) || (second >= 12 && second < 13) ? 1884 : 1436));
  const series = {id: 'pack', time, channels: {ch6, current: time.map(() => 6)}};

  it('finds the pitch held past the other side of hover under load, not a flip', () => {
    expect(invertedStretches(series)).toEqual([{start: 5, seconds: 5}]);
  });

  it('says so in the pack analysis', () => {
    const texts = telemetryInsights({}, {...series, channels: {...series.channels, current: time.map(() => 6)}}).map(
      insight => insight.text,
    );
    expect(texts.join('\n')).toContain('Inverted once: 5 s in all, the longest 5 s');
  });

  it('needs the motor under load', () => {
    expect(invertedStretches({...series, channels: {ch6, current: time.map(() => 0)}})).toEqual([]);
  });

  it('knows upright by the collective stick, on a pack flown mostly inverted', () => {
    // Upright (stick at 70%, 1436 µs) for the first 4 s, then inverted (stick at 25%, 1884 µs) to the end.
    const mostly = time.map(second => (second < 4 ? 1436 : 1884));
    const stick = time.map(second => (second < 4 ? 70 : 25));
    const inverted = {id: 'pack', time, channels: {ch6: mostly, throttle: stick, current: time.map(() => 6)}};
    expect(invertedStretches(inverted)).toEqual([{start: 4, seconds: 16}]);
  });
});

describe('telemetryInsights', () => {
  it('sees the pack run flat and the ESC cut the motor', () => {
    const read = readTelemetry(parseCsv(edgeTxLog()), 'log.csv')!;
    const insights = telemetryInsights(read.log, read.series, {cells: 3, capacity: 150});
    const texts = insights.map(insight => insight.text).join('\n');
    expect(texts).toContain('Power cut at 0:45 with the throttle still up');
    expect(texts).toMatch(/mAh used from a 150 mAh pack/);
    expect(insights.find(insight => insight.icon === '📉')?.tone).toBe('critical');
  });

  it('reads a pack from the hangar or from the heli line', () => {
    const heli = {id: 'h', name: 'M2', color: 0, status: 'active' as const, createdAt: '', battery: '3S 750 mAh'};
    expect(packOf(heli, [])).toEqual({cells: 3, capacity: 750});
    expect(
      packOf(heli, [
        {id: 'b', name: 'Big', cells: 6, capacity: 1300, packs: [{number: 1}, {number: 2}], heliIds: ['h']},
      ]),
    ).toEqual({
      cells: 6,
      capacity: 1300,
    });
    expect(estimateCells(12.56)).toBe(3);
    expect(estimateCells(22.2)).toBe(6);
  });
});

describe('sampleAt', () => {
  const time = [0, 1, 2, 4];
  const values = [0, 10, -10, 30];

  it('reads a sample, or between two in a straight line', () => {
    expect(sampleAt(time, values, 1)).toBe(10);
    expect(sampleAt(time, values, 1.5)).toBe(0);
    expect(sampleAt(time, values, 3)).toBe(10);
  });

  it('holds the first and last samples outside the log', () => {
    expect(sampleAt(time, values, -2)).toBe(0);
    expect(sampleAt(time, values, 9)).toBe(30);
    expect(sampleAt(time, undefined, 1)).toBeNull();
  });
});

describe('packOf with several kinds of packs', () => {
  const heli = {id: 'h', name: 'M2 EVO', color: 1, status: 'active' as const, createdAt: '2023-01-01'};
  const numbered = (count: number, dead = 0) =>
    [...Array(count).keys()].map(index => ({number: index + 1, ...(index < dead && {dead: '2026-11-12'})}));
  const packs = [
    {id: 'a', name: 'OMPHobby 700', cells: 3, capacity: 700, packs: numbered(4, 2), heliIds: ['h']},
    {id: 'b', name: 'Gens Ace 750', cells: 3, capacity: 750, packs: numbered(2), heliIds: ['h']},
    {id: 'c', name: 'Eachine 500', cells: 3, capacity: 500, packs: numbered(1), heliIds: ['h']},
  ];

  it('takes the kind with most live packs, the bigger one on a tie', () => {
    expect(packOf(heli, packs)).toEqual({cells: 3, capacity: 750});
    expect(packOf(heli, [{...packs[0], packs: numbered(4)}, packs[1]])).toEqual({cells: 3, capacity: 700});
  });
});

describe('heldCurrent', () => {
  it('reads the highest current held for 2 s, not a punch', () => {
    const time = [...Array(51).keys()].map(index => index / 5);
    // 8 A, a 1 s punch at 30 A, then 3.4 s at 20 A.
    const currents = time.map(second => (second >= 2 && second < 3 ? 30 : second >= 5 && second < 8.4 ? 20 : 8));
    expect(heldCurrent(time, currents)).toBeCloseTo(20, 0);
  });
});

describe('motorRunning', () => {
  it('reads a log with no current by its motor output, cut at an end of its travel', () => {
    // The K110S logs only once its motor may run: it starts in Low RPM (1602 µs), and a cut is at -100 % (988 µs).
    expect(motorRunning({ch3: [1602, 1602, 1807, 988, 1909]})).toEqual([true, true, true, false, true]);
    // Reversed, the cut is at +100 %.
    expect(motorRunning({ch3: [2012, 1400, 2012]})).toEqual([false, true, false]);
  });
});

describe('activeSpan', () => {
  // A log of 100 s: the motor (CH3) cut at 1000 µs with the pack drawing nothing, running from 30 s to 60 s.
  const series = (running: (second: number) => boolean) => {
    const time = [...Array(101).keys()];
    return {
      id: 'log',
      time,
      channels: {
        ch3: time.map(second => (running(second) ? 1500 : 1000)),
        current: time.map(second => (running(second) ? 8 : 0)),
      },
    };
  };

  it('keeps the flight and 5 s either side of it', () => {
    expect(activeSpan(series(second => second >= 30 && second <= 60))).toEqual({from: 25, to: 65});
  });

  it('cuts nothing when the motor never runs, or when little would go', () => {
    expect(activeSpan(series(() => false))).toBeNull();
    expect(activeSpan(series(second => second >= 3 && second <= 97))).toBeNull();
  });
});

describe('flipCounts', () => {
  // 20 s at five samples a second, hovering with the pitch at 1400 µs; on the other side of hover past 1628 µs.
  const time = [...Array(101).keys()].map(index => Math.round(index * 2) / 10);
  const within = (second: number, from: number, to: number) => second >= from - 0.001 && second <= to + 0.001;
  const series = {
    id: 'flips',
    time,
    channels: {
      current: time.map(() => 8),
      ch6: time.map(second =>
        within(second, 4, 5) || within(second, 8, 8.6) || within(second, 12, 13) || within(second, 16, 17)
          ? 1700
          : 1400,
      ),
      // Back through the first pass; none through the second (a dive); forward going over the third, back coming out.
      elevator: time.map(second =>
        within(second, 3.6, 5.4) ? -60 : within(second, 11.6, 12.4) ? 50 : within(second, 12.6, 13.4) ? -50 : 0,
      ),
      // Right through the fourth: a roll.
      aileron: time.map(second => (within(second, 15.6, 17.4) ? 70 : 0)),
    },
  };

  it('finds the turns over that the cyclic took, not the dives', () => {
    expect(turnOvers(series).map(turn => `${turn.going}/${turn.coming}`)).toEqual([
      'back/back',
      'front/back',
      'right/right',
    ]);
  });

  it('counts whole turns only: over and on round the same way', () => {
    expect(flipCounts(series)).toEqual({back: 1, right: 1});
    expect(describeFlips(flipCounts(series))).toBe('1 back flip, 1 roll right');
    expect(describeFlips({})).toBeNull();
  });

  it('reads a log with no current (the K110S) by its motor output, the other side past half its upright pitch', () => {
    // Hovering on +20 % pitch (1602 µs), a back flip through -15 % (1423 µs): not a quarter of the travel.
    const k110s = {
      id: 'k110s',
      time,
      channels: {
        ch3: time.map(() => 1602),
        ch6: time.map(second => (within(second, 4, 5) ? 1423 : 1602)),
        elevator: time.map(second => (within(second, 3.6, 5.4) ? -60 : 0)),
        aileron: time.map(() => 0),
      },
    };
    expect(flipCounts(k110s)).toEqual({back: 1});
    // With current, a quarter of the travel still: -15 % is no flip.
    expect(flipCounts({...k110s, channels: {...k110s.channels, current: time.map(() => 8)}})).toEqual({});
  });
});

describe('rereadLog', () => {
  const fresh = {id: 'new', name: 'K110S.csv', duration: 200, samples: 900, flying: 180, packButton: 1};

  it('takes the new figures and keeps what was typed in', () => {
    const typed = {packButton: 3, landedVoltage: 11.12, landedCells: [3.7, 3.72, null], chargedMah: 512};
    const before = {id: 'old', name: 'K110S.csv', duration: 199, samples: 800, minRssi: 40, ...typed};
    expect(rereadLog(before, fresh)).toEqual({...fresh, id: 'old', ...typed});
  });

  it('takes the button from the file when the log had none, and adds no empty fields', () => {
    const before = {id: 'old', name: 'K110S.csv', duration: 199, samples: 800};
    expect(rereadLog(before, fresh)).toStrictEqual({...fresh, id: 'old'});
  });
});
