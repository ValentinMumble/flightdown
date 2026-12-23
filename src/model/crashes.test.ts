import {describe, expect, it} from 'vitest';
import type {Sortie} from '../types';
import {crashList, withCause, withCrashTimes} from './crashes';

const NOON = '2026-12-22T12:00:00';
const ONE = '2026-12-22T13:00:00';
const sortie = (fields: Partial<Sortie>) => ({crashes: 0, ...fields}) as Sortie;

describe('crashList', () => {
  it('lists the marked crashes in order, then the ones only counted', () => {
    expect(crashList(sortie({crashes: 3, crashTimes: [ONE, NOON], crashCauses: ['Wind', '', 'Tail']}))).toEqual([
      {at: NOON, cause: 'Wind'},
      {at: ONE, cause: ''},
      {at: undefined, cause: 'Tail'},
    ]);
  });

  it('has none for a clean sortie or one not counted', () => {
    expect(crashList(sortie({crashes: 0}))).toEqual([]);
    expect(crashList(sortie({crashes: null}))).toEqual([]);
  });
});

describe('crash causes', () => {
  it('writes one crash its cause and keeps the others', () => {
    expect(withCause(sortie({crashes: 2, crashCauses: ['Wind']}), 1, 'Tail')).toEqual(['Wind', 'Tail']);
  });

  it('keeps each cause with its crash when an earlier one is marked', () => {
    const marked = withCrashTimes(sortie({crashes: 1, crashTimes: [ONE], crashCauses: ['Wind']}), [ONE, NOON]);
    expect(marked).toEqual({crashTimes: [NOON, ONE], crashes: 2, crashCauses: ['', 'Wind']});
  });

  it('gives a counted crash its cause once marked, and keeps it when unmarked', () => {
    const counted = sortie({crashes: 1, crashCauses: ['Wind']});
    const marked = withCrashTimes(counted, [NOON]);
    expect(marked).toEqual({crashTimes: [NOON], crashes: 1, crashCauses: ['Wind']});
    expect(withCrashTimes(sortie(marked), [])).toEqual({crashTimes: [], crashes: 1, crashCauses: ['Wind']});
  });

  it('keeps no causes when none is written', () => {
    expect(withCrashTimes(sortie({}), [NOON])).toEqual({crashTimes: [NOON], crashes: 1});
  });
});
