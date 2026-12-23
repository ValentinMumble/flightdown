import type {Sortie} from '../types';

/**
 * A sortie's crashes, one by one: the ones marked on a pack's timeline first, in the order they happened, then the ones
 * only counted; each with its cause, empty when none is written.
 */
export function crashList(sortie: Pick<Sortie, 'crashes' | 'crashTimes' | 'crashCauses'>) {
  if (!sortie.crashes) return [];
  const times = [...(sortie.crashTimes ?? [])].sort();
  return Array.from({length: Math.max(sortie.crashes, times.length)}, (_, index) => ({
    at: times[index] as string | undefined,
    cause: sortie.crashCauses?.[index] ?? '',
  }));
}

/** The causes with one of them written, changed or emptied. */
export function withCause(sortie: Sortie, index: number, cause: string): string[] {
  return crashList(sortie).map((crash, place) => (place === index ? cause : crash.cause));
}

/**
 * What marking or unmarking crashes on a timeline changes: their times, their count, and the causes, which stay with
 * their crash. A crash marked now takes the cause of one that was only counted; one unmarked is only counted again.
 */
export function withCrashTimes(sortie: Sortie, times: string[]) {
  const before = crashList(sortie);
  const sorted = [...times].sort();
  const loose = before.filter(crash => !crash.at || !sorted.includes(crash.at)).map(crash => crash.cause);
  const causes = sorted.map(time => before.find(crash => crash.at === time)?.cause ?? loose.shift() ?? '');
  const all = [...causes, ...loose];
  return {
    crashTimes: sorted,
    crashes: Math.max(sortie.crashes ?? 0, sorted.length),
    ...(all.some(Boolean) && {crashCauses: all}),
  };
}
