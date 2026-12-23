import {useCallback, useMemo, useRef, useState, type ReactNode} from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {TelemetrySeries} from '../../types';
import {activeSpan, CHANNELS, type Channel} from '../../model/telemetry';
import {
  describeFlips,
  flipCounts,
  bladeAngles,
  invertedStretches,
  switchMarks,
  telemetryInsights,
  turnOvers,
} from '../../model/insights';
import {INVERTED} from '../PackTimes';
import {StickMap} from './StickMap';
import {formatTimer, plural} from '../../model/format';
import {PhoneFold} from '../PhoneFold';
import {useChartInk} from '../colors';
import {StickReplay} from './StickReplay';
import {cautions, exceedances} from '../../model/cockpit';
import {CautionPanel, EventList, EventStrip} from './FlightMonitor';

/** A colour a sensor, the case's own: white volts, orange amps, blue throttle. */
const TRACE: Partial<Record<Channel, string>> = {
  voltage: 'var(--ink)',
  current: 'var(--accent)',
  rssi: '#1fc47a',
  throttle: '#2f7dff',
};

/** The lanes in order; the mAh used is the replay's pack ring, not a lane. */
const ORDER: Channel[] = ['voltage', 'current', 'rssi', 'throttle'];

/** Below this the radio lost the voltage for a sample. */
const NO_VOLTAGE = 0.5;
/** Samples further apart than this (s) have a gap between them, a pack's two files: the lines break there. */
const GAP = 2;
/** A crash's line across the lanes. */
const CRASH = 'var(--warning)';
/** A flip or roll's band across the lanes, from going over to coming back. */
const FLIP = '#e8c547';
/** A calibration mark's band across the lanes (SB down), numbered on the top one. */
const MARK = '#5ec8e5';
/** A flip's mark on the top lane, by the way it went over. */
const FLIP_MARK = {back: '↶', front: '↷', left: '⟲', right: '⟳'} as const;

/** A sensor's value as the radio shows it: volts to the hundredth, amps to the tenth, the rest whole. */
const reading = (channel: Channel, value: number) =>
  channel === 'voltage' ? value.toFixed(2) : channel === 'current' ? value.toFixed(1) : String(Math.round(value));

/**
 * One pack's log as a flight data recorder: a thin lane a sensor, stacked on one time axis, each with its own scale
 * (never two on one chart) and its reading at the shared cursor, the time upside down as pale bands across them, then
 * the replay of the sticks, its figures and notes, the stick map, and its file. It shows the flight only (the quiet start and end cut, see
 * activeSpan), or the whole log on demand.
 */
export function TelemetryCharts({
  series,
  mAh,
  pack,
  start,
  packs = [],
  summary,
  details,
  ohms,
  wear,
  crashes = [],
  onCrashes,
}: {
  series: TelemetrySeries;
  /** The mAh the pack used, for the notes. */
  mAh?: number;
  pack?: {cells?: number; capacity?: number};
  /** When the log started (ISO, radio time): which radio's switches it kept. */
  start?: string;
  /** Every pack size the heli flies (mAh). */
  packs?: number[];
  /** The pack's figures, under the lanes. */
  summary?: ReactNode;
  /** The pack's file (its name, when it started, how to remove it), at the end. */
  details?: ReactNode;
  /** The pack's resistance from this log (the whole pack, Ω), for the replay's power margin. */
  ohms?: number;
  /** Its resistance against its first reading or the freshest pack's, for the caution panel. */
  wear?: number;
  /** When it crashed (s, the log's time): a line across the lanes. */
  crashes?: number[];
  /** Marks and unmarks the crashes, a tap on a lane at the moment: left out where the log cannot be changed. */
  onCrashes?: (crashes: number[]) => void;
}) {
  const ink = useChartInk();
  const [marking, setMarking] = useState(false);
  // The replay's moment, a line across every lane: moved in CSS (--cursor, 0 to 1 along the time axis), so the
  // charts are not drawn again on each frame of the replay.
  const lanes = useRef<HTMLDivElement>(null);
  const span = useMemo(() => activeSpan(series), [series]);
  const [whole, setWhole] = useState(false);
  // The samples drawn: the flight only, unless the whole log is asked for. Times stay the log's own.
  const shown = useMemo(() => {
    // The blade pitch beside the sensors, from the collective output over the whole log, for the replay's blade dial.
    const blade = bladeAngles(series);
    const lanes: TelemetrySeries = blade ? {...series, channels: {...series.channels, blade}} : series;
    if (!span || whole) return lanes;
    const keep = lanes.time.map(second => second >= span.from && second <= span.to);
    return {
      ...lanes,
      time: lanes.time.filter((_, index) => keep[index]),
      channels: Object.fromEntries(
        Object.entries(lanes.channels).map(([key, values]) => [key, values.filter((_, index) => keep[index])]),
      ),
    };
  }, [series, span, whole]);

  const first = shown.time[0] ?? 0;
  const last = shown.time[shown.time.length - 1] ?? 0;
  const moveCursor = useCallback(
    (second: number | null) => {
      const node = lanes.current;
      if (!node) return;
      if (second === null || last <= first) {
        delete node.dataset.cursor;
        return;
      }
      node.dataset.cursor = '';
      node.style.setProperty('--cursor', String(Math.min(1, Math.max(0, (second - first) / (last - first)))));
    },
    [first, last],
  );

  // A row a sample; between two samples far apart (a pack's two files), an empty one, so the lines break there.
  const rows = useMemo(
    () =>
      shown.time.flatMap((second, index) => {
        const row = Object.fromEntries([
          ['time', second],
          ...Object.entries(shown.channels).map(([key, values]) => [key, values[index]]),
        ]);
        const next = shown.time[index + 1];
        return next !== undefined && next - second > GAP ? [row, {time: (second + next) / 2}] : [row];
      }),
    [shown],
  );
  const markAt = (state: {activeLabel?: unknown}) => {
    const second = Number(state.activeLabel);
    if (!marking || !onCrashes || !Number.isFinite(second)) return;
    onCrashes([...crashes, second].sort((left, right) => left - right));
    setMarking(false);
  };

  const insights = useMemo(
    () => telemetryInsights({mAh, ...(ohms !== undefined && {resistance: ohms * 1000})}, series, pack),
    [mAh, ohms, series, pack],
  );
  // The whole log's exceedances and caution lights (not only the part shown).
  const events = useMemo(() => exceedances(series, pack), [series, pack]);
  const lights = useMemo(() => cautions(series, pack, wear), [series, pack, wear]);
  // Upside down: a pale band across every lane, named on the top one.
  const inverted = useMemo(() => invertedStretches(series), [series]);
  // Each turn over (flips and rolls, or half of one): a band across every lane, its way marked on the top one.
  const turns = useMemo(() => turnOvers(series), [series]);
  const flipWords = useMemo(() => describeFlips(flipCounts(series)), [series]);
  // A calibration flight's marks (SB held down, SD on the GX10): a band across every lane, its number on the top one.
  const marks = useMemo(() => switchMarks(series, start), [series, start]);

  const channels = ORDER.filter(channel => shown.channels[channel]?.length);
  return (
    <>
      {(span || inverted.length > 0 || turns.length > 0 || marks.length > 0 || onCrashes || crashes.length > 0) && (
        <div className="lanes-span">
          {span && (
            <button type="button" className="chip" aria-pressed={!whole} onClick={() => setWhole(current => !current)}>
              Flight only
            </button>
          )}
          {span && (
            <span className="muted tabular">
              {whole
                ? `The whole log, ${formatTimer(series.time[series.time.length - 1] - series.time[0])}`
                : `${formatTimer(span.from)} to ${formatTimer(span.to)} of ${formatTimer(series.time[series.time.length - 1])}`}
            </span>
          )}
          {inverted.length > 0 && (
            <span className="lane-legend">
              <i style={{background: INVERTED}} aria-hidden /> inverted
            </span>
          )}
          {turns.length > 0 && (
            <span className="lane-legend" title="↶ back, ↷ front, ⟲ left, ⟳ right">
              <i style={{background: FLIP}} aria-hidden /> {flipWords ?? 'turns over'}
            </span>
          )}
          {marks.length > 0 && (
            <span className="lane-legend" title="SB held down: a calibration flight's marks, numbered">
              <i style={{background: MARK}} aria-hidden />{' '}
              {marks.length === 1 ? '1 SB mark' : `${marks.length} SB marks`}
            </span>
          )}
          {crashes.map(second =>
            onCrashes ? (
              <button
                key={second}
                type="button"
                className="chip"
                title="Unmark this crash"
                onClick={() => onCrashes(crashes.filter(other => other !== second))}
              >
                💥 {formatTimer(second)} ×
              </button>
            ) : (
              <span key={second} className="lane-legend">
                💥 crash at {formatTimer(second)}
              </span>
            ),
          )}
          {onCrashes && (
            <button type="button" className="chip" aria-pressed={marking} onClick={() => setMarking(on => !on)}>
              {marking ? 'Tap the moment on a chart' : 'Mark a crash'}
            </button>
          )}
        </div>
      )}
      <div className="telemetry-lanes" ref={lanes}>
        <EventStrip events={events} first={first} last={last} />
        {channels.map((channel, index) => {
          const {label, unit} = CHANNELS[channel];
          const stroke = TRACE[channel] ?? 'var(--ink)';
          const last = index === channels.length - 1;
          const values = (shown.channels[channel] ?? []).filter(value => channel !== 'voltage' || value >= NO_VOLTAGE);
          const low = values.length ? Math.min(...values) : 0;
          const high = values.length ? Math.max(...values) : 0;
          return (
            <div key={channel} className="telemetry-lane">
              <div className="telemetry-label">
                <span className="lane-key" style={{background: stroke}} aria-hidden />
                {label.toLowerCase()}
                <span className="lane-range">
                  {reading(channel, low)} to {reading(channel, high)} {unit}
                </span>
              </div>
              <div className={last ? 'lane-chart axis' : 'lane-chart'}>
                <ResponsiveContainer>
                  <AreaChart
                    data={rows}
                    syncId={`telemetry-${shown.id}`}
                    margin={{top: 4, right: 6, bottom: 0, left: 0}}
                    onClick={markAt}
                    style={marking ? {cursor: 'crosshair'} : undefined}
                  >
                    <CartesianGrid vertical={false} stroke={ink.grid} />
                    <XAxis
                      dataKey="time"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={(second: number) => formatTimer(second)}
                      tickLine={false}
                      axisLine={{stroke: ink.axis}}
                      minTickGap={24}
                      hide={!last}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      domain={channel === 'voltage' ? ['auto', 'auto'] : [0, 'auto']}
                      width={34}
                      tickCount={3}
                      tickFormatter={(value: number) => String(Math.round(value * 10) / 10)}
                    />
                    <Tooltip
                      cursor={{stroke: ink.axis}}
                      position={{y: 0}}
                      allowEscapeViewBox={{x: false, y: true}}
                      isAnimationActive={false}
                      content={({active, payload}) => {
                        const row = payload?.[0]?.payload as Record<string, number> | undefined;
                        if (!active || !row || row[channel] === undefined) return null;
                        return (
                          <div className="lane-reading" style={{borderColor: stroke}}>
                            {index === 0 && <span>{formatTimer(row.time)}</span>}
                            <b>
                              {reading(channel, row[channel])} {unit}
                            </b>
                          </div>
                        );
                      }}
                    />
                    {inverted.map(stretch => (
                      <ReferenceArea
                        key={stretch.start}
                        x1={stretch.start}
                        x2={stretch.start + stretch.seconds}
                        fill={INVERTED}
                        fillOpacity={0.14}
                        stroke="none"
                        ifOverflow="hidden"
                      />
                    ))}
                    {turns.map(turn => (
                      <ReferenceArea
                        key={`turn-${turn.start}`}
                        x1={turn.start}
                        x2={Math.max(turn.end, turn.start + 0.4)}
                        fill={FLIP}
                        fillOpacity={0.22}
                        stroke="none"
                        ifOverflow="hidden"
                        label={
                          index === 0
                            ? {value: FLIP_MARK[turn.going], position: 'insideTop', fontSize: 12, fill: FLIP}
                            : undefined
                        }
                      />
                    ))}
                    {marks.map((mark, number) => (
                      <ReferenceArea
                        key={`mark-${mark.start}`}
                        x1={mark.start}
                        x2={Math.max(mark.end, mark.start + 0.4)}
                        fill={MARK}
                        fillOpacity={0.16}
                        stroke={MARK}
                        strokeOpacity={0.5}
                        strokeDasharray="3 3"
                        ifOverflow="hidden"
                        label={
                          index === 0
                            ? {value: String(number + 1), position: 'insideTopLeft', fontSize: 11, fill: MARK}
                            : undefined
                        }
                      />
                    ))}
                    {crashes.map(second => (
                      <ReferenceLine
                        key={second}
                        x={second}
                        stroke={CRASH}
                        strokeWidth={1.5}
                        ifOverflow="hidden"
                        label={index === 0 ? {value: '💥', position: 'insideTopLeft', fontSize: 12} : undefined}
                      />
                    ))}
                    <Area
                      type="monotone"
                      dataKey={channel}
                      stroke={stroke}
                      strokeWidth={1.6}
                      fill={stroke}
                      fillOpacity={0.1}
                      dot={false}
                      activeDot={{r: 3.5, stroke: ink.surface, strokeWidth: 2}}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
                <div className="lane-cursor" aria-hidden />
              </div>
            </div>
          );
        })}
      </div>
      <StickReplay key={shown.time[0]} series={shown} pack={pack} packs={packs} ohms={ohms} onTime={moveCursor} />
      <CautionPanel lights={lights} />
      {summary}
      {insights.length > 0 && (
        <div className="insights">
          {insights.map(insight => (
            <div key={insight.text} className={`insight ${insight.tone}`}>
              <span className="insight-icon" aria-hidden>
                {insight.icon}
              </span>
              <span>{insight.text}</span>
            </div>
          ))}
        </div>
      )}
      {events.length > 0 && (
        <PhoneFold name="events" summary={plural(events.length, 'event')}>
          <EventList events={events} />
        </PhoneFold>
      )}
      <PhoneFold name="stick-map" summary="Where the sticks went">
        <StickMap series={shown} />
      </PhoneFold>
      {details}
    </>
  );
}
