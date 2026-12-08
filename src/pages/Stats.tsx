import {useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router';
import {useStore} from '../data/store';
import {Empty, HeliName, PageHeader, Segmented, spotLabel} from '../components/ui';
import {Panel} from '../components/instruments';
import {CrashTrend} from '../components/charts/CrashTrend';
import {PackCurves} from '../components/charts/PackCurves';
import {PackResistance} from '../components/charts/PackResistance';
import {BarList} from '../components/charts/BarList';
import {DamageMap} from '../components/charts/DamageMap';
import {FleetTimeline} from '../components/charts/FleetTimeline';
import {SeasonRose} from '../components/charts/SeasonRose';
import {SkillLadder} from '../components/charts/SkillLadder';
import {AirtimeDonut} from '../components/charts/AirtimeDonut';
import {PackHealth} from '../components/charts/PackHealth';
import {PowerCurve} from '../components/charts/PowerCurve';
import {CrashPatterns, WindCrashes} from '../components/charts/CrashPatterns';
import {Costs} from '../components/charts/Costs';
import {IdleUpDraw, StickWork, useFlyingStats} from '../components/charts/StickWork';
import {VisitorBanner} from '../components/VisitorBanner';
import {topBarHeight} from '../components/topBar';
import {ago, formatAirtime, formatDay, formatRate, plural} from '../model/format';
import {crashTrend, groupBy, sortSorties, totals} from '../model/stats';
import {CAUSES, crashCauses, milestones, packsPerSortie} from '../model/debrief';
import {addFlips} from '../model/insights';
import type {Sortie, TurnWay} from '../types';
import {PersonalBests} from '../components/PersonalBests';

/** The debrief's sections, each from the panel that opens it. */
const SECTIONS = [
  {id: 'progress', label: 'Progress'},
  {id: 'crashes', label: 'Crashes'},
  {id: 'patterns', label: 'Patterns'},
  {id: 'fleet', label: 'Fleet'},
  {id: 'packs', label: 'Packs'},
  {id: 'flips', label: 'Flips'},
  {id: 'sticks', label: 'Sticks'},
  {id: 'health', label: 'Health'},
  {id: 'skills', label: 'Skills'},
  {id: 'spots', label: 'Spots'},
  {id: 'costs', label: 'Costs'},
];

/** The height of the bar the page scrolls under (the top bar on a phone, the cockpit bar on a wide screen). */

/**
 * A row of section names that stays under the top bar: a tap scrolls to the section, and the one in view is lit.
 */
function JumpBar() {
  const bar = useRef<HTMLElement>(null);
  const [top, setTop] = useState(0);
  const [current, setCurrent] = useState(SECTIONS[0].id);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const under = topBarHeight();
        setTop(under);
        // A section is the current one once its top passes a third of the way down the screen; at the very bottom of
        // the page, the last one is, as it may never get that high.
        const line = under + (bar.current?.offsetHeight ?? 0) + (window.innerHeight - under) / 3;
        const passed = SECTIONS.filter(
          ({id}) => (document.getElementById(id)?.getBoundingClientRect().top ?? 0) <= line,
        );
        const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        setCurrent(bottom ? SECTIONS[SECTIONS.length - 1].id : (passed[passed.length - 1]?.id ?? SECTIONS[0].id));
      });
    };
    update();
    window.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  // On a phone the row is wider than the screen: keep the current section's name in sight.
  useEffect(() => {
    const row = bar.current;
    const button = row?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row || !button || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: 'smooth'});
  }, [current]);

  const jump = (id: string) => {
    const section = document.getElementById(id);
    if (!section) return;
    const offset = topBarHeight() + (bar.current?.offsetHeight ?? 0) + 10;
    window.scrollTo({top: section.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth'});
  };

  return (
    <nav ref={bar} className="jump-bar" style={{top}} aria-label="Sections">
      {SECTIONS.map(({id, label}) => (
        <button key={id} type="button" aria-current={id === current ? 'true' : undefined} onClick={() => jump(id)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

/** Flip counts by the way they went. */
type Flips = Partial<Record<TurnWay, number>>;

const FLIP_LABELS: [TurnWay, string][] = [
  ['back', 'Back flips'],
  ['front', 'Front flips'],
  ['left', 'Rolls left'],
  ['right', 'Rolls right'],
];

/** The flips and rolls of the sorties shown, every log's added up, and the sortie that had the most. */
function FlipTotals({sorties}: {sorties: Sortie[]}) {
  const logged = sorties.filter(sortie => sortie.telemetry.length > 0);
  if (!logged.length) {
    return <div className="muted">No radio log in this period: flips and rolls are counted from the logs.</div>;
  }
  const each = logged.map(sortie => ({
    sortie,
    flips: sortie.telemetry.reduce<Flips>((sum, log) => addFlips(sum, log.flips), {}),
  }));
  const total = each.reduce<Flips>((sum, one) => addFlips(sum, one.flips), {});
  const count = (flips: Flips) => Object.values(flips).reduce((sum, value) => sum + (value ?? 0), 0);
  const most = each.reduce((best, one) => (count(one.flips) > count(best.flips) ? one : best));
  return (
    <>
      <div className="figures">
        {FLIP_LABELS.map(([way, label]) => (
          <div key={way}>
            <div className="figure-label">{label}</div>
            <div className="figure-value">{total[way] ?? 0}</div>
          </div>
        ))}
      </div>
      <p className="caption">
        From {plural(logged.length, 'sortie')} with logs
        {count(most.flips) > 0 &&
          `; the most in one, ${count(most.flips)} on ${formatDay(most.sortie.date, {weekday: false, year: true})}`}
        . A whole turn goes over onto its back and on round the same way.
      </p>
    </>
  );
}

/** The debrief: what the log says about the flying, in the terms a heli pilot counts in. */
export function Stats() {
  const {doc, heli, spot} = useStore();
  const years = useMemo(
    () => [...new Set(doc.sorties.map(sortie => sortie.date.slice(0, 4)))].sort().reverse(),
    [doc.sorties],
  );
  const [period, setPeriod] = useState('all');
  const [heliId, setHeliId] = useState('');

  const sorties = useMemo(
    () =>
      sortSorties(doc.sorties).filter(
        sortie => (period === 'all' || sortie.date.startsWith(period)) && (!heliId || sortie.heliId === heliId),
      ),
    [doc.sorties, period, heliId],
  );
  const all = useMemo(() => totals(sorties), [sorties]);
  const trend = useMemo(() => crashTrend(sorties), [sorties]);
  const causes = useMemo(() => crashCauses(sorties), [sorties]);
  const marks = useMemo(() => milestones(sorties), [sorties]);
  const byHeli = useMemo(() => groupBy(sorties, sortie => sortie.heliId), [sorties]);
  const bySpot = useMemo(() => groupBy(sorties, sortie => sortie.spotId), [sorties]);
  const packs = useMemo(() => packsPerSortie(sorties), [sorties]);
  const packsMax = Math.max(...packs.map(count => count.sorties), 1);
  const fleet = heliId ? doc.helis.filter(one => one.id === heliId) : doc.helis;
  const flown = useFlyingStats(sorties);

  return (
    <div className="page">
      <PageHeader title="Debrief" menuNamed sub="What the log says about your flying" />
      <VisitorBanner />

      <div className="toolbar debrief-toolbar">
        <span className="desktop-only">
          <Segmented
            label="Period"
            value={period}
            onChange={setPeriod}
            options={[{value: 'all', label: 'All time'}, ...years.map(year => ({value: year, label: year}))]}
          />
        </span>
        <select
          className="input phone-only"
          value={period}
          onChange={event => setPeriod(event.target.value)}
          aria-label="Period"
        >
          <option value="all">All time</option>
          {years.map(year => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
        <select className="input" value={heliId} onChange={event => setHeliId(event.target.value)} aria-label="Heli">
          <option value="">Every heli</option>
          {doc.helis.map(one => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </div>

      {!sorties.length ? (
        <div className="panel">
          <Empty emoji="📭">No sortie in this period.</Empty>
        </div>
      ) : (
        <>
          <JumpBar />
          <div className="bento">
            <Panel
              id="progress"
              label="Learning curve"
              note="Crashes every 10 packs, over the last ten sorties: lower is better"
              className="span-8"
            >
              <CrashTrend points={trend} />
            </Panel>

            <Panel label="Milestones" className="span-4">
              <div className="milestones">
                {marks.next.map(mark => (
                  <div key={mark.label} className="milestone-next">
                    <div className="milestone">
                      <b>Next: {mark.label}</b>
                      <span className="when">{mark.toGo}</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{width: `${(mark.progress ?? 0) * 100}%`}} />
                    </div>
                  </div>
                ))}
                {marks.reached.slice(0, 7).map(mark => (
                  <div key={mark.label} className="milestone">
                    <span>{mark.label}</span>
                    <span className="when">{mark.date ? formatDay(mark.date, {weekday: false, year: true}) : ''}</span>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel
              label="Personal bests"
              note={
                heliId
                  ? 'On this heli, over the period picked'
                  : 'Every heli, over the period picked: each says which set it'
              }
              className="span-12"
            >
              <PersonalBests sorties={sorties} named={!heliId} />
            </Panel>

            <Panel
              id="crashes"
              label="Where it breaks"
              note="Parts replaced, by part of the heli: hover one for the detail"
              className="span-7"
            >
              <DamageMap sorties={sorties} />
            </Panel>

            <Panel
              label="What brings it down"
              note={`From the notes of ${plural(all.crashes, 'crash', 'crashes')}`}
              className="span-5"
            >
              <BarList
                color="var(--warning)"
                items={CAUSES.map(cause => ({cause, tally: causes.causes.get(cause.key)!}))
                  .filter(({tally}) => tally.crashes > 0)
                  .sort((left, right) => right.tally.crashes - left.tally.crashes)
                  .map(({cause, tally}) => ({
                    key: cause.key,
                    label: (
                      <>
                        <span aria-hidden>{cause.icon}</span> {cause.label}
                      </>
                    ),
                    value: tally.crashes,
                    display: plural(tally.crashes, 'crash', 'crashes'),
                  }))}
              />
              {causes.silent > 0 && (
                <p className="caption">
                  {plural(causes.silent, 'crash', 'crashes')} with no cause in the notes: write one down next time.
                </p>
              )}
            </Panel>

            <Panel
              id="patterns"
              label="Crash patterns"
              note="What came before the crashes: the sortie before, the place, the days since"
              className="span-7"
            >
              <CrashPatterns sorties={sorties} />
            </Panel>

            <Panel label="Wind" note="How the crashes go with the wind at the spot" className="span-5">
              <WindCrashes sorties={sorties} />
            </Panel>

            <Panel
              id="fleet"
              label="Fleet history"
              note="Each heli from its first sortie to its last: a dot a sortie, a red tick a crash"
              className="span-12"
            >
              <FleetTimeline helis={fleet} sorties={doc.sorties} />
            </Panel>

            <Panel
              id="packs"
              label="Packs under load"
              note="Every telemetry log: volts a cell through the flight. Packs flown harder sag sooner"
              className="span-12"
            >
              <PackCurves sorties={sorties} />
            </Panel>

            <Panel
              id="resistance"
              label="Pack resistance"
              note="A chart a pack by its button, a cell's share, all on one scale: it climbs as a pack ages. 1.5× its first or the freshest pack's is tiring (amber), 2× worn (red)"
              className="span-12"
            >
              <PackResistance sorties={sorties} />
            </Panel>

            <Panel
              id="sticks"
              label="At the sticks"
              note="Read from the radio's logs: the switches and the cyclic, sortie by sortie"
              className="span-8"
            >
              <StickWork flown={flown} />
            </Panel>

            <Panel id="flips" label="Flips and rolls" note="Whole turns, read from the radio's logs" className="span-4">
              <FlipTotals sorties={sorties} />
            </Panel>

            <Panel
              label="A pack in each idle up"
              note="The current drawn, and the time a pack gives"
              className="span-4"
            >
              <IdleUpDraw flown={flown} />
            </Panel>

            <Panel
              id="health"
              label="Pack health"
              note="Each pack's resistance from its first flight to its latest, its trend, and the flights left before it is worn at that rate"
              className="span-8"
            >
              <PackHealth sorties={sorties} />
            </Panel>

            <Panel
              id="curve"
              label="Power curve"
              note="Current against collective, a cloud a pack: one that needs more for the same pitch stands out"
              className="span-12"
            >
              <PowerCurve sorties={sorties} />
            </Panel>

            <Panel id="skills" label="Skill ladder" note="Manoeuvres in the order they are learnt" className="span-4">
              <SkillLadder sorties={sorties} />
            </Panel>

            <Panel label="Flying season" note="Airtime by month of the year" className="span-4">
              <SeasonRose sorties={sorties} />
            </Panel>

            <Panel label="Packs a sortie" note="How many packs a sortie flies" className="span-4">
              <div className="columns" role="img" aria-label="Sorties by number of packs">
                {packs.map(count => (
                  <div
                    key={count.packs}
                    className="column"
                    title={`${plural(count.sorties, 'sortie')} of ${count.packs}`}
                  >
                    <span className="column-value">{count.sorties || ''}</span>
                    <div className="column-bar" style={{height: `${(count.sorties / packsMax) * 100}%`}} />
                    <span className="column-label">{count.packs === 6 ? '6+' : count.packs}</span>
                  </div>
                ))}
              </div>
              <p className="caption">
                {formatRate(all.packs / all.sorties)} packs a sortie on average,{' '}
                {formatAirtime(all.airtime / all.sorties)} in the air.
              </p>
            </Panel>

            <Panel id="spots" label="Spots" note="Where you fly, and how it goes there" className="span-7">
              <div className="spot-table">
                <div className="spot-row head">
                  <span>Spot</span>
                  <span>Sorties</span>
                  <span>Air</span>
                  <span>💥 / 10 packs</span>
                </div>
                {bySpot.map(group => {
                  const per10 = group.packs ? (group.crashes / group.packs) * 10 : 0;
                  return (
                    <Link
                      key={group.key || 'none'}
                      to={group.key ? `/sorties?spot=${group.key}` : '/sorties'}
                      className="spot-row"
                    >
                      <span className="name">
                        <span className="name-main">{spotLabel(spot(group.key)) || 'Nowhere written'}</span>
                        <small className="name-note">{ago(group.last)}</small>
                      </span>
                      <span>{group.sorties}</span>
                      <span>{formatAirtime(group.airtime)}</span>
                      <span
                        style={{color: per10 >= 4 ? 'var(--warning)' : per10 >= 2 ? 'var(--caution)' : 'var(--good)'}}
                      >
                        {formatRate(per10)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </Panel>

            <Panel label="Hours by heli" className="span-5">
              <AirtimeDonut groups={byHeli} heli={heli} />
              <div className="heli-table">
                {[...byHeli]
                  .sort((left, right) => right.airtime - left.airtime)
                  .map(group => (
                    <Link key={group.key} to={`/helis/${group.key}`} className="heli-table-row">
                      <span className="name">
                        <HeliName heli={heli(group.key)} />
                      </span>
                      <span className="tabular">
                        {formatAirtime(group.airtime)}{' '}
                        <small className="muted">
                          {all.airtime ? Math.round((group.airtime / all.airtime) * 100) : 0} %
                        </small>
                      </span>
                      <span className="muted tabular">{plural(group.packs, 'pack')}</span>
                      <span className="muted tabular">💥 {group.crashes}</span>
                    </Link>
                  ))}
              </div>
            </Panel>

            <Panel
              id="costs"
              label="What it costs"
              note="The helis, the gear and the parts the crashes broke"
              className="span-12"
            >
              <Costs sorties={sorties} period={period} heliId={heliId} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
