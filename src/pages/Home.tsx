import {Fragment, useMemo} from 'react';
import type {Sortie} from '../types';
import {Link} from 'react-router';
import {ChevronRight} from 'lucide-react';
import {useStore} from '../data/store';
import {Empty, PageHeader, useOverlay} from '../components/ui';
import {Figure} from '../components/readings';
import {FlightStrip} from '../components/SortieRow';
import {MinuteMeter, Panel, Rotor, RotorMark, Stamp} from '../components/instruments';
import {Knob, LevelMeter} from '../components/readings';
import {SortieForm} from '../components/forms/SortieForm';
import {VisitorBanner} from '../components/VisitorBanner';
import {FlyingWeather} from '../components/FlyingWeather';
import {LastSession} from '../components/LastSession';
import {RadioChanges} from '../components/RadioChanges';
import {ago, formatAirtime, formatDay, formatMonth, formatNumber, formatRate, plural, today} from '../model/format';
import {daysSinceCrash, groupBy, monthOf, packsSinceCrash, sortSorties, streaks, totals} from '../model/stats';
import {SHOW_SPARES, spareStock} from '../model/parts';
import {nextPacks, packRecords, packWear, STORAGE_DAYS} from '../model/packs';
import {HeliPhoto} from '../components/HeliPhoto';
import {usePhone} from '../components/usePhone';

/**
 * The cockpit: the instruments a pilot glances at before going out to fly: the airtime and the crash gauges, the last
 * sorties beside the helis ready to fly, the last session at a glance beside the flying weather, then the packs beside
 * what changed on the radio (Debrief keeps the skills and the months). A phone starts with what the next flight needs:
 * the helis, the weather, the packs, then what was flown.
 */
export function Home() {
  const {doc} = useStore();
  const {open} = useOverlay();
  const phone = usePhone();
  const sorties = useMemo(() => sortSorties(doc.sorties), [doc.sorties]);
  const all = useMemo(() => totals(sorties), [sorties]);
  const recent = useMemo(() => totals(sorties.slice(-20)), [sorties]);
  const runs = useMemo(() => streaks(sorties), [sorties]);
  const tallies = useMemo(
    () => new Map(groupBy(sorties, sortie => sortie.heliId).map(group => [group.key, group])),
    [sorties],
  );
  const flightLine = doc.helis.filter(heli => heli.status === 'active' || heli.status === 'grounded');
  const last = sorties[sorties.length - 1];
  const best = runs.longestCrashFree?.packs ?? 0;
  const newest = [...sorties].reverse().slice(0, phone ? 3 : 5);
  // The newest sorties by month, the latest month first.
  const newestByMonth: {month: string; sorties: Sortie[]}[] = [];
  for (const sortie of newest) {
    const month = monthOf(sortie.date);
    const latest = newestByMonth[newestByMonth.length - 1];
    if (latest?.month === month) latest.sorties.push(sortie);
    else newestByMonth.push({month, sorties: [sortie]});
  }
  // The packs that fly the flight line, the live ones by their buttons: how often, how lately, how worn.
  const lineIds = new Set(flightLine.map(heli => heli.id));
  const lineBatteries = doc.batteries.filter(battery => battery.heliIds.some(id => lineIds.has(id)));
  const records = packRecords(sorties, lineBatteries);
  const rack = records
    .filter(record => !record.pack.dead)
    .sort((left, right) => (left.pack.button ?? 7) - (right.pack.button ?? 7) || left.label.localeCompare(right.label));
  const deadPacks = records.length - rack.length;
  // The packs to take on the next sortie (as many as the last sorties flew), and those to put at storage charge.
  const picks = nextPacks(records);
  const usual = Math.max(
    1,
    Math.round(
      sorties.slice(-5).reduce((sum, sortie) => sum + sortie.packs, 0) / Math.max(1, Math.min(5, sorties.length)),
    ),
  );
  const takeNext = picks.next.slice(0, usual);
  const toStore = new Set(picks.storage.map(({record}) => record));
  // The freshest pack flown: the lowest latest resistance, what the others compare to.
  const freshest = Math.min(...rack.flatMap(record => (record.latest === undefined ? [] : [record.latest])));
  const logSortie = () => open(<SortieForm />);
  const ppc = all.packsPerCrash;
  const sinceCrash = daysSinceCrash(sorties);
  const lastCrash = [...sorties].reverse().find(sortie => sortie.crashes);
  const heliName = (id: string) => doc.helis.find(heli => heli.id === id)?.name ?? 'a heli';
  // The packs' keys, a rack a heli: those that fly both, or none of them, under their own name.
  const racks = [...new Set(rack.map(record => record.battery.heliIds.map(heliName).join(', ')))].map(name => ({
    name,
    records: rack.filter(record => record.battery.heliIds.map(heliName).join(', ') === name),
  }));

  return (
    <div className="page">
      <PageHeader title="Cockpit" menuNamed phone={{title: 'Flightdown', icon: <RotorMark size={28} />}} />
      <VisitorBanner />

      <section className="airtime" aria-label="Airtime">
        <Rotor />
        <div className="airtime-group">
          <div className="airtime-count">
            <div className="figure-label">Minutes in the air</div>
            <MinuteMeter seconds={all.airtime} />
            <div className="caption">
              {formatAirtime(all.airtime, true)}
              {sorties.length > 0 && ` since ${formatDay(sorties[0].date, {weekday: false, year: true})}`}
            </div>
          </div>
          <div className="figures">
            <Figure label="Sorties">{all.sorties}</Figure>
            <Figure label="Packs">{all.packs}</Figure>
            <Figure label="Days">{all.flyingDays}</Figure>
            <Figure label="Helis">{tallies.size}</Figure>
          </div>
        </div>

        <div className="airtime-group">
          <h2 className="airtime-heading">Packs per crash</h2>
          <div className="airtime-row">
            <Knob
              value={ppc}
              recent={recent.packsPerCrash}
              max={10}
              label={`${formatRate(ppc)} packs per crash, ${formatRate(recent.packsPerCrash)} over the last 20 sorties`}
            />
            {/* The same in time: how long in the air between crashes. */}
            <div className="airtime-column">
              <Figure label="All time">{formatRate(ppc)}</Figure>
              <Figure label={<span className="recent">Last 20</span>}>{formatRate(recent.packsPerCrash)}</Figure>
            </div>
          </div>
          <div className="caption">
            {all.timePerCrash === null ? 'No crash yet' : `${formatAirtime(all.timePerCrash)} in the air per crash`}
            {all.timePerCrash !== null &&
              `, ${recent.timePerCrash === null ? 'none' : formatAirtime(recent.timePerCrash)} over the last 20`}
          </div>
        </div>

        <div className="airtime-group">
          <h2 className="airtime-heading">Since the last crash</h2>
          <div className="airtime-row">
            <LevelMeter
              levels={[
                {label: 'Now', value: runs.crashFreePacks},
                {label: 'Best', value: best},
              ]}
              label={`${plural(runs.crashFreePacks, 'pack')} since the last crash, of a best ${best}`}
            />
            <div className="airtime-column">
              <Figure label="Packs">{runs.crashFreePacks}</Figure>
              {sinceCrash !== null && <Figure label="Days">{sinceCrash}</Figure>}
              <Figure label="Best">{best}</Figure>
            </div>
          </div>
          <div className="caption">
            {lastCrash
              ? `${formatDay(lastCrash.date, {weekday: false, year: true})}, on ${heliName(lastCrash.heliId)}`
              : 'No crash yet'}
            {runs.longestCrashFree &&
              `; best until ${formatDay(runs.longestCrashFree.to, {weekday: false, year: true})}`}
          </div>
        </div>
      </section>

      <div className="bento">
        {/* The last sorties beside the helis ready to fly, then the last session beside the weather. */}
        <Panel
          label="Last sorties"
          note={last ? `The latest ${ago(last.date)}` : undefined}
          className="span-7 at-5"
          action={
            <span className="panel-actions">
              <button className="button small solid" onClick={logSortie}>
                Log a sortie
              </button>
              <Link to="/sorties" className="button small ghost">
                All <ChevronRight size={14} />
              </Link>
            </span>
          }
        >
          {last ? (
            // By month, as on the Sorties page: each month's heading, its strips under it with their weekday and day.
            <div>
              {newestByMonth.map(group => (
                <section key={group.month} className="log-month">
                  <div className="month-head">
                    <h3>{formatMonth(group.month, true)}</h3>
                  </div>
                  <div className="strip-board screen">
                    {group.sorties.map((sortie, index) => (
                      <Fragment key={sortie.id}>
                        <FlightStrip sortie={sortie} inMonth />
                        {/* A small gap after today's sorties, before the older ones. */}
                        {sortie.date === today() &&
                          group.sorties[index + 1] &&
                          group.sorties[index + 1].date !== today() && <div className="today-gap" aria-hidden />}
                      </Fragment>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <Empty>Nothing logged yet.</Empty>
          )}
        </Panel>

        <Panel label="Flight line" note="Helis ready to fly" className="span-5 at-1">
          {flightLine.length ? (
            <div className="stack">
              {flightLine.map(heli => {
                const tally = tallies.get(heli.id);
                const own = sorties.filter(sortie => sortie.heliId === heli.id);
                const low = doc.spares.filter(
                  spare => (spare.heliId === heli.id || !spare.heliId) && spareStock(spare, doc.sorties) < spare.min,
                ).length;
                return (
                  <Link key={heli.id} to={`/helis/${heli.id}`} className="flight-line">
                    <span className="flight-line-main">
                      <span className="heli-name">{heli.name}</span>
                      <Stamp status={heli.status} />
                      <span className="flight-line-photo">{heli.photo ? <HeliPhoto url={heli.photo} /> : '🚁'}</span>
                      <span className="caption">
                        {tally
                          ? `${formatAirtime(tally.airtime)} in the air, last flown ${ago(tally.last)}`
                          : 'Not flown yet'}
                      </span>
                      {SHOW_SPARES && low > 0 && <span className="pill caution">{plural(low, 'spare')} to buy</span>}
                    </span>
                    <span className="flight-line-info">
                      <Figure label="Minutes">
                        <MinuteMeter seconds={tally?.airtime ?? 0} small />
                      </Figure>
                      <Figure label="Clean packs">{packsSinceCrash(own)}</Figure>
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <Empty>No heli on the flight line. Set one to flying in the hangar.</Empty>
          )}
        </Panel>

        <LastSession className="span-7 at-4" />

        <FlyingWeather className="span-5 at-2" />

        {/* The packs beside what changed on the radio since the last flight. */}
        <Panel
          label="Packs"
          note={`By their buttons. The lit ones fly next, the most rested first; storage charge after ${STORAGE_DAYS} days unflown${deadPacks ? `; ${plural(deadPacks, 'dead pack')} left out` : ''}`}
          className="span-7 at-3"
          action={
            <Link to="/hangar/batteries" className="button small ghost">
              Hangar <ChevronRight size={14} />
            </Link>
          }
        >
          {rack.length ? (
            racks.map(({name, records: keys}) => (
              <section key={name} className="rack-group">
                <h3 className="rack-heli">{name}</h3>
                <div className="rack">
                  {keys.map(record => {
                    // Twice its own first reading, or twice the freshest pack's, is worn; half again is tiring.
                    const change = packWear(record, freshest);
                    const nextAt = takeNext.indexOf(record);
                    const worn = change !== null && change >= 2;
                    const tiring = change !== null && change >= 1.5;
                    return (
                      <Link
                        key={`${record.battery.id}#${record.pack.number}`}
                        to={`/hangar/batteries?battery=${record.battery.id}`}
                        className={nextAt >= 0 ? 'rack-key next' : 'rack-key'}
                      >
                        <b title={record.pack.button ? `Button ${record.pack.button}` : 'No button'}>
                          {record.pack.button ?? '–'}
                        </b>
                        <span className="name">{record.label}</span>
                        <span className={worn ? 'warning' : tiring ? 'caution' : undefined}>
                          {record.latest !== undefined ? `${formatNumber(record.latest, 0)} mΩ` : 'no reading'}
                          {tiring && `, ${worn ? 'worn' : 'tiring'}`}
                        </span>
                        <span>
                          {plural(record.flights, 'flight')}, {record.last ? ago(record.last) : 'not yet'}
                        </span>
                        {nextAt >= 0 && <span className="next-word">next {nextAt + 1}</span>}
                        {toStore.has(record) && <span className="caution">storage charge</span>}
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <Empty>No packs for the flight line yet: add them in the Hangar, a button each.</Empty>
          )}
        </Panel>

        <RadioChanges className="span-5 at-6" />
      </div>
    </div>
  );
}
