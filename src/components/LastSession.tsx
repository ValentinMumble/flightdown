import {useMemo} from 'react';
import {Link} from 'react-router';
import {ChevronRight} from 'lucide-react';
import {useStore} from '../data/store';
import {useSeries} from '../data/useSeries';
import {Empty} from './ui';
import {PhoneFold} from './PhoneFold';
import {Figure} from './readings';
import {InvertedMark, Panel} from './instruments';
import {packTimes} from './PackTimes';
import {crashList} from '../model/crashes';
import {packDebrief, signalQuality, type SignalQuality} from '../model/cockpit';
import {joinSeries, packRecords, sortiePacks} from '../model/packs';
import {clockAt, lastSession, packEvents, type SessionEvent} from '../model/session';
import {modelFromFileName} from '../model/telemetry';
import {ago, formatAirtime, formatDay, plural} from '../model/format';
import {sortSorties} from '../model/stats';
import {holdSwitch, switchRole} from '../radio/roles';
import type {Sortie, TelemetrySeries} from '../types';

/** How many of the four bars light for each grade. */
const SIGNAL_BARS = {strong: 4, fair: 3, weak: 1};

/** A pack's signal as a phone shows it: bars lit by its grade, then its usual reading and its lows. */
function SignalMark({signal}: {signal: SignalQuality}) {
  return (
    <span
      className={`signal-mark ${signal.tone}`}
      title={`Signal in the air: usually ${signal.usual}, above ${signal.low} for 19 readings in 20. The radio warns under 45.`}
    >
      <span className="signal-bars" aria-hidden>
        {[1, 2, 3, 4].map(bar => (
          <i key={bar} className={bar <= SIGNAL_BARS[signal.word] ? 'lit' : undefined} />
        ))}
      </span>
      {signal.word} signal, {signal.usual} <span className="muted">low {signal.low}</span>
    </span>
  );
}

/**
 * One sortie of the day: its heli, its crashes and broken parts, then each pack (time in the air, the charge left, its
 * signal, what its log says of it), what happened in flight by the samples, and its notes. A heli with no telemetry (the K110S) still
 * shows its packs' times, its crashes and its notes.
 */
function DaySortie({sortie}: {sortie: Sortie}) {
  const {doc} = useStore();
  const packs = useMemo(() => sortiePacks(sortie), [sortie]);
  const times = useMemo(() => packTimes(sortie, doc.batteries), [sortie, doc.batteries]);
  const notes = useMemo(
    () => packDebrief(sortie, doc.batteries, packRecords(doc.sorties, doc.batteries)),
    [sortie, doc.batteries, doc.sorties],
  );
  // The samples are read for the events and the signal only, after the rest shows.
  const ids = useMemo(() => packs.flatMap(pack => pack.files.map(file => file.id)), [packs]);
  const loaded = useSeries(ids);
  const {events, signals} = useMemo(() => {
    const found: {pack: string; clock: string; event: SessionEvent}[] = [];
    const heard: (SignalQuality | null)[] = [];
    if (!loaded) return {events: found, signals: heard};
    const model = modelFromFileName(sortie.telemetry[0]?.name ?? '') ?? undefined;
    for (const [index, pack] of packs.entries()) {
      const parts = pack.files.map(file => loaded.get(file.id));
      if (parts.some(part => !part)) continue;
      const series = joinSeries(pack, parts as TelemetrySeries[]);
      heard[index] = signalQuality(series);
      const hold = holdSwitch(pack.start);
      const running = switchRole(model, hold, pack.start)?.running ?? 'up';
      for (const event of packEvents(series, running, hold.toLowerCase())) {
        found.push({pack: times[index]?.name ?? `Pack ${index + 1}`, clock: clockAt(pack.start, event.at), event});
      }
    }
    return {events: found, signals: heard};
  }, [sortie, packs, times, loaded]);

  const heli = doc.helis.find(one => one.id === sortie.heliId);
  const crashes = sortie.crashes ?? 0;
  const lines = [
    ...crashList(sortie).flatMap(crash => (crash.cause ? [`Crash: ${crash.cause}`] : [])),
    ...sortie.notes
      .split('\n')
      .map(line => line.replace(/^\s*-\s*/, '').trim())
      .filter(line => line && line !== 'From the radio logs'),
  ];

  return (
    <section className="session-sortie">
      <header className="session-sortie-head">
        <Link to={`/sorties/${sortie.id}`} className="session-sortie-name">
          {heli?.name ?? 'Sortie'}
        </Link>
        <span className="pack-debrief-notes">
          {crashes > 0 && <span className="pill critical">{plural(crashes, 'crash', 'crashes')}</span>}
          {sortie.broken.map(part => (
            <span key={part.part} className="pill caution" title={part.note}>
              {part.part}
              {part.qty > 1 && ` ×${part.qty}`}
            </span>
          ))}
          {!crashes && !sortie.broken.length && <span className="pill good">Clean</span>}
        </span>
      </header>
      <div className="pack-debrief">
        {times.map((pack, index) => {
          const said = notes.find(one => one.index === index)?.notes ?? [];
          const signal = signals[index];
          return (
            <div key={`${pack.name}-${index}`} className="pack-debrief-row">
              <span className="pack-debrief-name">
                {pack.name}
                <small className="session-pack-time">
                  {formatAirtime(pack.flying)}
                  {pack.left !== null && ` · ${Math.round(pack.left * 100)} % left`}
                </small>
              </span>
              <span className="pack-debrief-notes">
                {signal && <SignalMark signal={signal} />}
                {pack.flips && <span className="muted">{pack.flips}</span>}
                {said.map(note => (
                  <span key={note.text} className={`pill ${note.tone === 'warning' ? 'critical' : note.tone}`}>
                    {note.text}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      {events.length > 0 && (
        <PhoneFold name="session-events" summary={`${plural(events.length, 'warning')} in flight`}>
          <ul className="session-events">
            {events.map(({pack, clock, event}) => (
              <li key={`${pack}-${event.at}-${event.text}`} className={event.tone}>
                <span className="session-event-clock">{clock}</span> {pack}: {event.text}
              </li>
            ))}
          </ul>
        </PhoneFold>
      )}
      {lines.length > 0 && (
        <PhoneFold name="session-notes" summary={plural(lines.length, 'note')}>
          <ul className="session-notes">
            {lines.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </PhoneFold>
      )}
    </section>
  );
}

/**
 * The latest day flown with radio logs, at a glance: its packs, time in the air, time upside down and crashes over
 * every heli flown that day, then each heli's sortie (its packs with what their logs say, its crashes, broken parts
 * and notes).
 */
export function LastSession({className = ''}: {className?: string}) {
  const {doc} = useStore();
  const day = useMemo(() => {
    const sorted = sortSorties(doc.sorties);
    const last = lastSession(sorted);
    return last ? sorted.filter(sortie => sortie.date === last.date && sortie.telemetry.length > 0).reverse() : [];
  }, [doc.sorties]);

  const files = day.flatMap(sortie => sortie.telemetry);
  const flying = files.reduce((sum, file) => sum + (file.flying ?? 0), 0);
  const inverted = files.reduce((sum, file) => sum + (file.inverted ?? 0), 0);
  const packs = day.reduce((sum, sortie) => sum + sortiePacks(sortie).length, 0);
  const crashes = day.reduce((sum, sortie) => sum + (sortie.crashes ?? 0), 0);
  const first = day[0];
  const spots = [...new Set(day.map(sortie => doc.spots.find(one => one.id === sortie.spotId)?.name).filter(Boolean))];

  return (
    <Panel
      label="Last session"
      note={
        first
          ? `${ago(first.date)[0].toUpperCase()}${ago(first.date).slice(1)}, ${formatDay(first.date, {weekday: false})}${spots.length ? ` · ${spots.join(', ')}` : ''}`
          : undefined
      }
      className={className}
      action={
        day.length === 1 && (
          <Link to={`/sorties/${first.id}`} className="button small ghost">
            Sortie <ChevronRight size={14} />
          </Link>
        )
      }
    >
      {!first ? (
        <Empty>No session with radio logs yet: bring them in with `npm run logs`.</Empty>
      ) : (
        <div className="session">
          <div className="figures">
            <Figure label="Packs">{packs}</Figure>
            <Figure label="In the air">{formatAirtime(flying)}</Figure>
            <Figure label="Inverted">
              <span className="figure-picto">
                <InvertedMark size={20} />
                {inverted >= 60 ? formatAirtime(inverted) : `${inverted} s`}
              </span>
            </Figure>
            <Figure label="Crashes">{crashes}</Figure>
          </div>
          {day.map(sortie => (
            <DaySortie key={sortie.id} sortie={sortie} />
          ))}
        </div>
      )}
    </Panel>
  );
}
