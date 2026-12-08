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
import type {PackLog} from '../../model/packs';
import {useStore} from '../../data/store';
import {buttonBattery, packLabel, sortiePacks} from '../../model/packs';
import {formatDay, formatNumber, fromDay, pad} from '../../model/format';
import {useChartInk} from '../colors';

/** Packs flown before they were given buttons: one grey series, the packs when younger. */
const BEFORE = 'Before buttons';

/** A day back from its time on the axis (local midnight, as fromDay makes it). */
const dayOf = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

interface Reading {
  day: string;
  time: number;
  /** The measure's value: mΩ a cell, mAh, or volts a cell. */
  value: number;
}

export type PackMeasure = 'resistance' | 'mah' | 'low';

/** Each measure: read from a pack flown (null when its log has none), and shown. */
const MEASURES: Record<
  PackMeasure,
  {
    read: (pack: PackLog, cells: number) => number | null;
    axis: (value: number) => string;
    shown: (value: number) => string;
    domain: [number | string, number | string];
    empty: string;
  }
> = {
  resistance: {
    read: (pack, cells) => {
      const values = pack.files.flatMap(file => (file.resistance === undefined ? [] : [file.resistance]));
      return values.length ? values.sort((left, right) => left - right)[Math.floor(values.length / 2)] / cells : null;
    },
    axis: value => `${Math.round(value)} mΩ`,
    shown: value => `${formatNumber(value, 0)} mΩ`,
    domain: [0, 'auto'],
    empty: "No log yet with the volts and current a pack's resistance is read from.",
  },
  mah: {
    read: pack => pack.mAh ?? null,
    axis: value => String(Math.round(value)),
    shown: value => `${formatNumber(value)} mAh`,
    domain: [0, 'auto'],
    empty: 'No pack flown with its mAh in the log yet.',
  },
  low: {
    read: (pack, cells) => (pack.minVoltage !== undefined && pack.minVoltage > 0.5 ? pack.minVoltage / cells : null),
    axis: value => `${formatNumber(value, 2)} V`,
    shown: value => `${formatNumber(value, 2)} V`,
    domain: ['auto', 'auto'],
    empty: 'No pack flown with its volts in the log yet.',
  },
};

/**
 * Each pack's resistance over time, a cell's share in mΩ, named by its 6-position button: read in every log from the
 * volts' fall an amp over the whole flight (the wires and plugs count too, so it reads above a charger's test). It climbs
 * as a pack ages: one at twice its first readings is worn. A dead pack keeps its line, faded.
 */
export function PackResistance({sorties}: {sorties: Sortie[]}) {
  return <PackOverTime sorties={sorties} measure="resistance" />;
}

/**
 * A measure of each pack over time, a chart a pack (small multiples, all on one scale) named by its 6-position button
 * (the packs before buttons grey, a dead one faded), its latest and change since its first on top: its resistance (a
 * cell's share, with the tiring and worn bands from its first or the freshest live pack's, as the Hangar's cards), the
 * mAh a flight took, or its lowest cell under load.
 */
export function PackOverTime({sorties, measure}: {sorties: Sortie[]; measure: PackMeasure}) {
  const shown = MEASURES[measure];
  const {doc} = useStore();
  const ink = useChartInk();

  const packs = useMemo(() => {
    const byName = new Map<string, Reading[]>();
    const deadOn = new Map<string, string>();
    for (const sortie of sorties) {
      for (const pack of sortiePacks(sortie)) {
        const day = pack.start?.slice(0, 10) ?? sortie.date;
        const found = buttonBattery(pack.packButton ?? 0, doc.batteries, day, sortie.heliId);
        const name = found ? packLabel(found.battery, found.pack) : BEFORE;
        const cells = found?.battery.cells ?? 3;
        if (found?.pack.dead) deadOn.set(name, found.pack.dead);
        const value = shown.read(pack, cells);
        if (value === null) continue;
        const readings = byName.get(name) ?? [];
        readings.push({day, time: fromDay(day).getTime(), value});
        byName.set(name, readings);
      }
    }
    return [...byName]
      .map(([name, readings]) => ({
        name,
        dead: deadOn.get(name),
        readings: readings.sort((left, right) => left.time - right.time),
      }))
      .sort((left, right) =>
        left.name === BEFORE ? 1 : right.name === BEFORE ? -1 : left.name.localeCompare(right.name),
      );
  }, [sorties, doc.batteries, shown]);

  if (!packs.length) return <div className="muted">{shown.empty}</div>;
  const first = (readings: Reading[]) => readings[0].value;
  const latest = (readings: Reading[]) => readings[readings.length - 1].value;
  // The freshest live pack's latest resistance: the bands of a live pack start from it when its own first is higher.
  const live = packs.filter(pack => !pack.dead && pack.name !== BEFORE);
  const freshest = live.length ? Math.min(...live.map(pack => latest(pack.readings))) : Infinity;
  const banded = measure === 'resistance';
  const baseOf = (pack: (typeof packs)[number]) =>
    !banded || pack.name === BEFORE
      ? 0
      : pack.dead || !Number.isFinite(freshest)
        ? first(pack.readings)
        : Math.min(first(pack.readings), freshest);
  // One scale for every pack, so a high one sits visibly higher.
  const values = packs.flatMap(pack => pack.readings.map(reading => reading.value));
  const highest = Math.max(...values, banded && Number.isFinite(freshest) ? 2.2 * freshest : 0);
  const lowest = Math.min(...values);
  const domain: [number, number] =
    shown.domain[0] === 0
      ? [0, highest * 1.08]
      : [lowest - (highest - lowest) * 0.1, highest + (highest - lowest) * 0.1];

  return (
    <div className="pack-tiles">
      {packs.map(pack => {
        const base = baseOf(pack);
        const ink3 = (value: number) =>
          base > 0 && value >= 2 * base
            ? 'var(--warning)'
            : base > 0 && value >= 1.5 * base
              ? 'var(--caution)'
              : 'var(--accent)';
        const times = pack.readings.map(reading => reading.time);
        const day = 24 * 3600 * 1000;
        const span: [number, number] =
          times.length > 1 ? [times[0], times[times.length - 1]] : [times[0] - day, times[0] + day];
        const change = pack.readings.length > 1 ? latest(pack.readings) / first(pack.readings) : null;
        return (
          <section key={pack.name} className={`card pack-tile ${pack.dead ? 'dead' : ''}`}>
            <header className="pack-tile-head">
              <span className="pack-tile-name">{pack.name}</span>
              <span className="pack-tile-value tabular">
                <b>{shown.shown(latest(pack.readings))}</b>
                {change !== null && <span className="muted"> ×{formatNumber(change, 1)}</span>}
              </span>
            </header>
            <div className="pack-tile-sub muted">
              {pack.readings.length} {pack.readings.length === 1 ? 'flight' : 'flights'} · first{' '}
              {shown.shown(first(pack.readings))}
              {pack.dead && ` · dead ${formatDay(pack.dead, {weekday: false})}`}
            </div>
            <div
              className="pack-tile-chart"
              role="img"
              aria-label={`${pack.name}: ${pack.readings.map(reading => shown.shown(reading.value)).join(', ')}`}
            >
              <ResponsiveContainer>
                <LineChart data={pack.readings} margin={{top: 6, right: 10, bottom: 0, left: 0}}>
                  <CartesianGrid vertical={false} stroke={ink.grid} />
                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={span}
                    scale="time"
                    tickFormatter={(time: number) => formatDay(dayOf(time), {weekday: false})}
                    tickLine={false}
                    axisLine={{stroke: ink.axis}}
                    tick={{fontSize: 10, fill: ink.muted}}
                    minTickGap={30}
                    height={20}
                  />
                  <YAxis
                    domain={domain}
                    allowDataOverflow
                    tickFormatter={shown.axis}
                    tickLine={false}
                    axisLine={false}
                    tick={{fontSize: 10, fill: ink.muted}}
                    width={50}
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
                      <ReferenceArea
                        y1={2 * base}
                        y2={domain[1]}
                        fill="var(--warning)"
                        fillOpacity={0.12}
                        stroke="none"
                      />
                      <ReferenceLine y={1.5 * base} stroke="var(--caution)" strokeDasharray="3 3" strokeOpacity={0.8} />
                      <ReferenceLine y={2 * base} stroke="var(--warning)" strokeDasharray="3 3" strokeOpacity={0.8} />
                    </>
                  )}
                  <Tooltip
                    cursor={{stroke: ink.axis}}
                    content={({active, payload}) => {
                      const reading = payload?.[0]?.payload as Reading | undefined;
                      if (!active || !reading) return null;
                      return (
                        <div className="tooltip">
                          <div className="tooltip-title">{formatDay(reading.day, {year: true})}</div>
                          <div className="tooltip-row">
                            <span>{pack.name}</span>
                            <b>{shown.shown(reading.value)}</b>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    dataKey="value"
                    stroke={pack.name === BEFORE ? ink.muted : ink.label}
                    strokeOpacity={pack.dead ? 0.4 : 0.7}
                    strokeWidth={2}
                    dot={({cx, cy, payload, index}) => (
                      <circle
                        key={index}
                        cx={cx}
                        cy={cy}
                        r={index === pack.readings.length - 1 ? 5 : 3.5}
                        fill={pack.name === BEFORE ? ink.muted : ink3((payload as Reading).value)}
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
          </section>
        );
      })}
    </div>
  );
}
