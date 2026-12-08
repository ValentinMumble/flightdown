import {describe, expect, it} from 'vitest';
import {bladeAngles, packResistance, switchMarks} from './insights';

describe('packResistance', () => {
  it('reads how far the volts fall an amp over the whole flight, while the pack drains under it', () => {
    // A 3S pack of 60 mΩ flown 4 minutes: its resting volts fall from 12.4 to 11.2 as it drains, the current swings
    // between 6 and 22 A.
    const time = Array.from({length: 1200}, (_, index) => index * 0.2);
    const current = time.map(second => 14 + 8 * Math.sin(second * 1.3));
    const voltage = time.map((second, index) => 12.4 - (1.2 * second) / 240 - 0.06 * current[index]);
    const resistance = packResistance({id: 'pack', time, channels: {voltage, current}});
    expect(resistance).toBeCloseTo(60, 0);
  });

  it('reads nothing from a log whose current never swings', () => {
    const time = Array.from({length: 600}, (_, index) => index * 0.2);
    const current = time.map(() => 8);
    const voltage = time.map(second => 12.4 - second / 200);
    expect(packResistance({id: 'hover', time, channels: {voltage, current}})).toBeNull();
  });
});

describe('switchMarks', () => {
  it('reads each stretch with SB down as a mark, one still down at the end of the log included', () => {
    const time = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2];
    const sb = [-1, 1, 1, -1, 0, 1, 1];
    expect(switchMarks({id: 'marks', time, channels: {sb}}, '2026-12-08T15:00:00')).toEqual([
      {start: 0.2, end: 0.6},
      {start: 1.0, end: 1.2},
    ]);
  });

  it('reads SD on the GX10, where SB down is throttle hold', () => {
    const time = [0, 0.2, 0.4];
    const sb = [1, 1, 1];
    const sd = [-1, 1, -1];
    expect(switchMarks({id: 'marks', time, channels: {sb, sd}}, '2026-12-10T15:00:00')).toEqual([
      {start: 0.2, end: 0.4},
    ]);
  });
});

describe('bladeAngles', () => {
  it('reads the blade pitch from the collective output, positive the way the heli hovers', () => {
    // A reversed channel (the M2 EVO's): under load with the stick up, CH6 sits under 1500.
    const series = {
      id: 'blade',
      time: [0, 1, 2, 3],
      channels: {current: [8, 8, 8, 8], throttle: [70, 70, 70, -80], ch6: [1372, 1244, 1500, 1756]},
    };
    expect(bladeAngles(series)).toEqual([3, 6, 0, -6]);
  });
});
