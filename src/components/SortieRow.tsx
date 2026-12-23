import {Link} from 'react-router';
import {Activity, Camera, House, Wrench} from 'lucide-react';
import type {Sortie} from '../types';
import {useStore} from '../data/store';
import {sortiePhotos, useAlbum} from '../data/album';
import {airtime, loggedTimes, sessionLength} from '../model/stats';
import {daysBetween, formatAirtime, formatDay, formatTimer, plural, fromDay, today} from '../model/format';
import {Digits} from './readings';
import {weatherEmoji, weatherTitle} from '../model/pastWeather';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** How it ended: a light and a word, green for clean, red for crashes; a question mark when not noted. */
export function CrashPill({crashes}: {crashes: number | null}) {
  if (crashes === null) return <span className="pill label">Crashes?</span>;
  if (crashes === 0) return <span className="pill good">Clean</span>;
  return <span className="pill critical">{plural(crashes, 'crash', 'crashes')}</span>;
}

/**
 * A sortie as a flight strip, the paper strip air traffic controllers keep for each flight, here a row on a screen: the
 * day in red digits, the heli and spot, the packs, the airtime and how it ended.
 */
export function FlightStrip({
  sortie,
  inMonth = false,
}: {
  sortie: Sortie;
  /** The strip sits under its month's heading, so it shows the weekday and the day only. */
  inMonth?: boolean;
}) {
  const {heli, spot} = useStore();
  const one = heli(sortie.heliId);
  const place = spot(sortie.spotId);
  const date = fromDay(sortie.date);
  // Today's and yesterday's sorties say so in place of their weekday.
  const days = daysBetween(sortie.date, today());
  const near = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : null;
  const parts = sortie.broken.reduce((sum, broken) => sum + broken.qty, 0);
  const shots = sortiePhotos(sortie, useAlbum()).length;
  return (
    <Link to={`/sorties/${sortie.id}`} className="flight-strip">
      <span className="strip-date" title={formatDay(sortie.date, {year: true})}>
        <Digits text={String(date.getDate()).padStart(2, '0')} height={19} />
        <span className="strip-day">
          <span>{near ?? WEEKDAYS[date.getDay()]}</span>
          {!inMonth && (
            <span>
              {MONTHS[date.getMonth()]} {date.getFullYear()}
            </span>
          )}
        </span>
      </span>
      <span className="strip-main">
        <span className="strip-heli">{one?.name ?? 'Unknown heli'}</span>
        <span className="strip-spot">
          {place ? `${place.emoji ? `${place.emoji} ` : ''}${place.name}` : 'Somewhere'}
          {sortie.weather && !sortie.indoor && (
            <span className="strip-weather" title={weatherTitle(sortie.weather)}>
              {' '}
              {weatherEmoji(sortie.weather)}
            </span>
          )}
          {sortie.notes && (
            <span className="strip-notes"> · {sortie.notes.split('\n')[0].replace(/^\s*-\s*/, '')}</span>
          )}
        </span>
      </span>
      <span className="strip-cell strip-packs">
        <b>{sortie.packs}</b>
        {/* From its logs, each pack's own time makes the airtime: no time a pack to show. */}
        <small>
          {loggedTimes(sortie) ? (sortie.packs === 1 ? 'pack' : 'packs') : `× ${formatTimer(sortie.timer)}`}
        </small>
      </span>
      <span className="strip-cell strip-time">
        <b>{formatAirtime(airtime(sortie))}</b>
        {/* Its session at the field, the time between packs included, from its logs. */}
        <small>
          {sessionLength(sortie) === null ? 'in the air' : `of ${formatAirtime(sessionLength(sortie) ?? 0)}`}
        </small>
      </span>
      <span className="strip-cell strip-end">
        <CrashPill crashes={sortie.crashes} />
        <span className="strip-icons">
          {sortie.indoor && (
            <span className="pill label" title="Flown indoors">
              <House size={12} /> <span className="strip-word">Indoor</span>
            </span>
          )}
          {parts > 0 && (
            <span className="pill caution" title={`${parts} broken parts`}>
              <Wrench size={12} /> {parts}
            </span>
          )}
          {shots > 0 && (
            <span className="pill label" title={`${shots} photos`}>
              <Camera size={12} /> {shots}
            </span>
          )}
          {sortie.telemetry.length > 0 && (
            <span className="pill label" title="Telemetry">
              <Activity size={12} /> <span className="strip-word">Log</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
