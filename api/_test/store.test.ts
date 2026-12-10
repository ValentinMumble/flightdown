import {describe, expect, it} from 'vitest';
import {packSeries, unpackSeries} from '../_lib/store';
import type {TelemetrySeries} from '../../src/types';

const series: TelemetrySeries = {
  id: 'log1',
  time: Array.from({length: 500}, (_, index) => index * 0.2),
  channels: {
    voltage: Array.from({length: 500}, () => 11.73),
    throttle: Array.from({length: 500}, (_, index) => index % 100),
  },
};

describe('telemetry in Redis', () => {
  it('comes back as it went in, much smaller', () => {
    const kept = packSeries(series);
    expect(kept.startsWith('gz:')).toBe(true);
    expect(kept.length).toBeLessThan(JSON.stringify(series).length / 4);
    expect(unpackSeries(kept)).toEqual(series);
  });

  it('still reads a log kept before zipping', () => {
    expect(unpackSeries(series)).toEqual(series);
    expect(unpackSeries(null)).toBeNull();
  });
});
