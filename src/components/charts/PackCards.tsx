import {useMemo} from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {Sortie} from '../../types';
import {useStore} from '../../data/store';
import {packRecords} from '../../model/packs';
import {packHealth, type PackHealth} from '../../model/cockpit';
import {formatDay, formatNumber} from '../../model/format';
import {useChartInk} from '../colors';

/** A pack's state, by its resistance against its first reading or the freshest live pack's. */
type State = 'fresh' | 'tiring' | 'worn' | 'dead' | 'unread';
const PILL: Record<State, string> = {
  fresh: 'good',
  tiring: 'caution',
  worn: 'critical',
  dead: 'label',
  unread: 'label',
};
const WORD: Record<State, string> = {
  fresh: 'Fresh',
  tiring: 'Tiring',
  worn: 'Worn',
  dead: 'Dead',
  unread: 'No readings',
};

/** First → latest of a measure, or the one value, or a dash. */
function span(values: number[], shown: (value: number) => string) {
  if (!values.length) return '–';
  if (values.length === 1) return shown(values[0]);
  return `${shown(values[0])} → ${shown(values[values.length - 1])}`;
}

/** Where a reading sits against a pack's base: fresh, tiring (1.5×) or worn (2×), and the colour that says it. */
const zoneOf = (value: number, base: number) => (value >= 2 * base ? 'worn' : value >= 1.5 * base ? 'tiring' : 'fresh');
const ZONE_INK = {fresh: 'var(--accent)', tiring: 'var(--caution)', worn: 'var(--warning)'};

/**
 * One pack: its state, its resistance a flight against the tiring and worn bands, and how it is going. `top` is the
 * scale every card of the heli shares, so a high pack sits visibly higher than a fresh one.
 */
function PackCard({health, freshest, top}: {health: PackHealth; freshest: number; top: number}) {
  const ink = useChartInk();
  const {record, trend, flightsLeft} = health;
  const {first, latest, readings} = record;
  const change = first && latest ? latest / first : null;
  const againstFreshest = !record.pack.dead && latest && Number.isFinite(freshest) ? latest / freshest : null;
  const wear = Math.max(change ?? 1, againstFreshest ?? 1);
  const state: State = record.pack.dead
    ? 'dead'
    : !readings.length
      ? 'unread'
      : wear >= 2
        ? 'worn'
        : wear >= 1.5
          ? 'tiring'
          : 'fresh';
  const data = readings.map((value, index) => ({flight: index + 1, value}));
  // The bands start from what the state is judged against: its first reading, or the freshest live pack's if lower.
  const base = first ? (againstFreshest !== null ? Math.min(first, freshest) : first) : 0;

  return (
    <article className={`card health-card ${record.pack.dead ? 'dead' : ''}`}>
      <header className="health-card-head">
        <span className="health-card-name">{record.label}</span>
        <span className={`pill ${PILL[state]}`}>{WORD[state]}</span>
      </header>
      <div className="health-card-sub muted">
        {record.flights} {record.flights === 1 ? 'flight' : 'flights'}
        {record.last && ` · last ${formatDay(record.last, {weekday: false})}`}
        {record.pack.dead && ` · dead ${formatDay(record.pack.dead, {weekday: false})}`}
      </div>
      {readings.length ? (
        <>
          <div className="health-card-hero">
            <b className="tabular">{formatNumber(latest ?? 0, 0)} mΩ</b>
            <span className="muted">
              a cell
              {wear > 1.05 && ` · ×${formatNumber(wear, 1)} ${wear === change ? 'its first' : 'the freshest'}`}
            </span>
          </div>
          <div
            className="health-card-chart"
            role="img"
            aria-label={`${record.label}: ${readings.map(value => Math.round(value)).join(', ')} mΩ a cell, flight by flight`}
          >
            <ResponsiveContainer>
              <LineChart data={data} margin={{top: 6, right: 8, bottom: 0, left: 0}}>
                <CartesianGrid vertical={false} stroke={ink.grid} />
                <XAxis
                  dataKey="flight"
                  type="number"
                  domain={[1, Math.max(2, data.length)]}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={{stroke: ink.axis}}
                  tick={{fontSize: 10, fill: ink.muted}}
                  tickFormatter={(flight: number) => `#${flight}`}
                  height={18}
                />
                <YAxis
                  domain={[0, top]}
                  allowDataOverflow
                  tickLine={false}
                  axisLine={false}
                  tick={{fontSize: 10, fill: ink.muted}}
                  tickFormatter={(value: number) => String(Math.round(value))}
                  width={28}
                />
                {base > 0 && (
                  <>
                    <ReferenceArea
                      y1={1.5 * base}
                      y2={2 * base}
                      fill="var(--caution)"
                      fillOpacity={0.1}
                      stroke="none"
                    />
                    <ReferenceArea y1={2 * base} y2={top} fill="var(--warning)" fillOpacity={0.12} stroke="none" />
                    <ReferenceLine
                      y={1.5 * base}
                      stroke="var(--caution)"
                      strokeDasharray="3 3"
                      strokeOpacity={0.8}
                      label={{
                        value: `tiring ${formatNumber(1.5 * base, 0)}`,
                        position: 'insideBottomRight',
                        fontSize: 10,
                        fill: ink.muted,
                      }}
                    />
                    <ReferenceLine
                      y={2 * base}
                      stroke="var(--warning)"
                      strokeDasharray="3 3"
                      strokeOpacity={0.8}
                      label={{
                        value: `worn ${formatNumber(2 * base, 0)}`,
                        position: 'insideBottomRight',
                        fontSize: 10,
                        fill: ink.muted,
                      }}
                    />
                  </>
                )}
                <Tooltip
                  cursor={{stroke: ink.axis}}
                  content={({active, payload}) => {
                    const point = payload?.[0]?.payload as {flight: number; value: number} | undefined;
                    if (!active || !point) return null;
                    return (
                      <div className="tooltip">
                        <div className="tooltip-title">Flight {point.flight}</div>
                        <div className="tooltip-row">
                          <span>Resistance</span>
                          <b>{formatNumber(point.value, 0)} mΩ</b>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  dataKey="value"
                  stroke={ink.label}
                  strokeOpacity={record.pack.dead ? 0.4 : 0.7}
                  strokeWidth={2}
                  dot={({cx, cy, payload, index}) => (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={index === data.length - 1 ? 5 : 3.5}
                      fill={ZONE_INK[zoneOf((payload as {value: number}).value, base)]}
                      stroke={ink.surface}
                      strokeWidth={2}
                    />
                  )}
                  activeDot={{r: 6}}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <div className="health-card-empty muted">
          Its logs read no resistance (no current sensor): its volts once landed tell its charge instead.
        </div>
      )}
      <dl className="health-card-figures">
        <div>
          <dt>Worn in</dt>
          <dd>
            {record.pack.dead || !readings.length
              ? '–'
              : flightsLeft === null
                ? trend === null
                  ? 'too few flights'
                  : 'steady'
                : `~${flightsLeft} ${flightsLeft === 1 ? 'flight' : 'flights'}`}
          </dd>
        </div>
        <div>
          <dt>mAh a flight</dt>
          <dd>{span(record.mahs, value => formatNumber(value))}</dd>
        </div>
        <div>
          <dt>Lowest cell</dt>
          <dd>{span(record.lows, value => `${formatNumber(value, 2)} V`)}</dd>
        </div>
      </dl>
    </article>
  );
}

/**
 * Each pack's health as its own card (small multiples, so packs never tangle on one chart): its state in words, its
 * resistance a cell flight by flight on one scale for all, against the bands where it is tiring (1.5× its first or the
 * freshest pack's, whichever is lower) and worn (2×), each dot in its band's colour, the flights
 * left at its trend, and its mAh a flight and lowest cell from first to latest. The live packs first, the dead after.
 */
export function PackCards({sorties}: {sorties: Sortie[]}) {
  const {doc} = useStore();
  const rows = useMemo(
    () =>
      packRecords(sorties, doc.batteries)
        .filter(record => record.flights > 0)
        .map(packHealth)
        .sort(
          (left, right) =>
            Number(Boolean(left.record.pack.dead)) - Number(Boolean(right.record.pack.dead)) ||
            left.record.label.localeCompare(right.record.label),
        ),
    [sorties, doc.batteries],
  );
  if (!rows.length)
    return <div className="muted">No pack flown with its button pressed yet: give packs buttons in the Hangar.</div>;
  // The freshest live pack's resistance: a pack far past it is worn, even one that started out high.
  const freshest = Math.min(
    ...rows.filter(row => !row.record.pack.dead && row.record.latest).map(row => row.record.latest!),
  );
  // One scale for every card: the highest reading, with room above the freshest pack's worn line.
  const readings = rows.flatMap(row => row.record.readings);
  const top = 1.08 * Math.max(...readings, Number.isFinite(freshest) ? 2.2 * freshest : 0, 1);
  return (
    <div className="health-cards">
      {rows.map(health => (
        <PackCard
          key={`${health.record.battery.id}#${health.record.pack.number}`}
          health={health}
          freshest={freshest}
          top={top}
        />
      ))}
    </div>
  );
}
