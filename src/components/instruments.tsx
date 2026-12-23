import {useEffect, useId, useState, type ReactNode} from 'react';
import type {GearGone, HeliStatus} from '../types';
import {formatAirtime, formatNumber} from '../model/format';
import {ChevronDown} from 'lucide-react';
import {INVERTED} from './PackTimes';
import {useFold, usePhone} from './usePhone';

/**
 * A section of the case: its name along the top, under a line. With `fold`, a phone shows only that line until it is
 * tapped, and keeps it open or folded for next time under that name.
 */
export function Panel({
  label,
  note,
  action,
  children,
  className = '',
  id,
  fold,
}: {
  label?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
  fold?: string;
}) {
  const phone = usePhone();
  const {open, toggle} = useFold(fold);
  if (fold && phone) {
    return (
      <section id={id} className={`panel folds ${className}`}>
        <div className="panel-head">
          <h2 className="panel-label">
            <button type="button" className="panel-fold" aria-expanded={open} onClick={toggle}>
              {label} <ChevronDown size={18} aria-hidden />
            </button>
          </h2>
          {open && action}
        </div>
        {open && children}
      </section>
    );
  }
  return (
    <section id={id} className={`panel ${className}`}>
      {(label || action) && (
        <div className="panel-head">
          <div>
            {label && <h2 className="panel-label">{label}</h2>}
            {note && <div className="panel-note">{note}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Rolling up from zero, unless motion is to be reduced. */
const firstPhase = (): RollPhase => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'ready');
/** Full turns a reel makes at most before it settles: enough to read as rolling, short enough to wait for. */
const MAX_TURNS = 3;

/** Waiting: the log is not loaded yet (zero minutes), so the roll waits for the real number. */
type RollPhase = 'waiting' | 'ready' | 'rolling' | 'still';

/** A drum's ten faces make a decagon, each face one digit high (em): this far from its axle. */
const FACE = 1.1;
const AXLE = FACE / (2 * Math.tan(Math.PI / 10));

/**
 * Where each drum stands, left to right, in digits turned. The last one creeps on with the seconds, and a drum moves
 * the one on its left only while it turns from 9 to 0, as the gears of a real counter carry.
 */
function drumPositions(seconds: number, places: number) {
  const exact = seconds / 60;
  let lower = exact % 10;
  const positions = [lower];
  for (let place = 1; place < places; place++) {
    lower = (Math.floor(exact / 10 ** place) % 10) + Math.max(0, lower - 9);
    positions.unshift(lower);
  }
  return positions;
}

/**
 * One digit as a drum seen through its window: the digits round a cylinder, the one before and the one after curving
 * away above and below. On the first load it rolls up from zero, after as many full turns as a counter counting up from
 * zero would make (capped).
 */
function Drum({position, turns, phase}: {position: number; turns: number; phase: RollPhase}) {
  const turned = phase === 'rolling' ? turns * 10 + position : phase === 'still' ? position : 0;
  return (
    <span
      className="hobbs-drum"
      style={{
        transform: `translateZ(-${AXLE.toFixed(4)}em) rotateX(${(turned * 36).toFixed(2)}deg)`,
        transitionDuration: phase === 'rolling' ? `${900 + turns * 300}ms` : '0ms',
      }}
    >
      {Array.from({length: 10}, (_, digit) => (
        <span key={digit} style={{transform: `rotateX(${-digit * 36}deg) translateZ(${AXLE.toFixed(4)}em)`}}>
          {digit}
        </span>
      ))}
    </span>
  );
}

/**
 * The airtime counter: drums of minutes in the air, the last one white and creeping on with the seconds, like the hour
 * meter of a real aircraft but counting minutes. Each time it appears (a change of tab) the drums roll up from zero.
 * Small, a heli's own meter: the same drums. The one reading that is not in red digits.
 */
export function MinuteMeter({seconds, small = false}: {seconds: number; small?: boolean}) {
  const minutes = Math.floor(seconds / 60);
  const digits = String(minutes).padStart(5, '0').split('');
  const positions = drumPositions(seconds, digits.length);
  const [phase, setPhase] = useState<RollPhase>(() => (minutes === 0 ? 'waiting' : firstPhase()));

  useEffect(() => {
    if (phase === 'waiting') {
      if (minutes > 0) setPhase(firstPhase());
      return;
    }
    if (phase === 'ready') {
      let frame = requestAnimationFrame(() => {
        // A frame at zero first, so the move to the number is a transition.
        frame = requestAnimationFrame(() => setPhase('rolling'));
      });
      return () => cancelAnimationFrame(frame);
    }
    if (phase === 'rolling') {
      // Once the drums have settled, they stand still on the same faces without the extra turns.
      const done = window.setTimeout(() => setPhase('still'), 900 + MAX_TURNS * 300 + 100);
      return () => window.clearTimeout(done);
    }
  }, [phase, minutes]);

  return (
    <span
      className={small ? 'hobbs small' : 'hobbs'}
      role="img"
      aria-label={`${minutes.toLocaleString('en-GB')} minutes in the air`}
      title={formatAirtime(seconds, true)}
      // A click rolls the drums up from zero again.
      onClick={() => minutes > 0 && setPhase(firstPhase())}
    >
      {digits.map((_, index) => {
        const place = digits.length - 1 - index;
        const turns = Math.min(MAX_TURNS, Math.floor(minutes / 10 ** (place + 1)));
        return (
          <span key={index} className={`hobbs-digit ${index === digits.length - 1 ? 'tenth' : ''}`}>
            <Drum position={positions[index]} turns={turns} phase={phase} />
          </span>
        );
      })}
    </span>
  );
}

const STAMP_LABEL: Record<HeliStatus | GearGone, string> = {
  active: 'Flying',
  grounded: 'Grounded',
  retired: 'Retired',
  sold: 'Sold',
  lost: 'Lost',
  stolen: 'Stolen',
};

/** A heli's status, or how a piece of gear left the hangar: a small light and a word. */
export function Stamp({status}: {status: HeliStatus | GearGone}) {
  return <span className={`stamp ${status}`}>{STAMP_LABEL[status]}</span>;
}

/** A point on a circle around (centre, centre), the angle in degrees clockwise from twelve o'clock. */
function around(centre: number, radius: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  return {x: centre + radius * Math.sin(radians), y: centre - radius * Math.cos(radians)};
}

/** An arc of that circle, clockwise from one angle to the other. */
function sweep(centre: number, radius: number, from: number, to: number) {
  const start = around(centre, radius, from);
  const end = around(centre, radius, to);
  const large = to - from > 180 ? 1 : 0;
  return `M${start.x.toFixed(2)},${start.y.toFixed(2)} A${radius},${radius} 0 ${large} 1 ${end.x.toFixed(2)},${end.y.toFixed(2)}`;
}

/** A dial's scale runs clockwise from half past seven (empty) to half past four (full), as on an aircraft's gauges. */
const DIAL_FROM = -135;
const DIAL_SWEEP = 270;

export type DialBand = {to: number; tone: 'good' | 'caution' | 'warning'};

/**
 * A round engine instrument, as on a helicopter's panel: a 270° scale with ticks and numbers, coloured range arcs where
 * the scale has them (green, amber, red), a needle, and the exact value in a box under the hub. A bug on the rim marks
 * a second value, such as the highest the needle went. The scale ends on a whole number of steps.
 */
export function Dial({
  value,
  max,
  step,
  minor = 2,
  color,
  readout,
  label,
  number = String,
  bands = [],
  bug,
}: {
  value: number;
  max: number;
  /** The gap between numbered ticks, with `minor` ticks to each. */
  step: number;
  minor?: number;
  color: string;
  readout: string;
  label: string;
  /** The number printed by a major tick, or null to leave it bare. */
  number?: (at: number) => string | null;
  bands?: DialBand[];
  bug?: number;
}) {
  const angle = (at: number) => DIAL_FROM + (Math.max(0, Math.min(max, at)) / max) * DIAL_SWEEP;
  const count = Math.round(max / step) * minor;
  const ticks = Array.from({length: count + 1}, (_, index) => ({
    at: (index * step) / minor,
    major: index % minor === 0,
  }));
  const edge = (at: number, radius: number) => around(50, radius, angle(at));
  return (
    <svg viewBox="0 0 100 100" className="dial-face" role="img" aria-label={`${label}: ${readout}`}>
      <circle cx={50} cy={50} r={48} className="stick-gate" />
      <circle cx={50} cy={50} r={45.5} className="dial-lip" />
      <path d={sweep(50, 41, DIAL_FROM, DIAL_FROM + DIAL_SWEEP)} className="dial-track" />
      {bands.map((band, index) => (
        <path
          key={band.to}
          d={sweep(50, 43.4, angle(bands[index - 1]?.to ?? 0), angle(band.to))}
          className={`dial-band ${band.tone}`}
        />
      ))}
      {ticks.map(({at, major}) => {
        const outer = edge(at, 41);
        const inner = edge(at, major ? 34 : 37.5);
        const text = major ? number(at) : null;
        const spot = edge(at, 27);
        return (
          <g key={at}>
            <line
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              className={major ? 'dial-tick major' : 'dial-tick'}
            />
            {text && (
              <text
                x={spot.x}
                y={spot.y}
                className={at === 0 || at === max || Math.abs(at - max / 2) < 1e-6 ? 'dial-number key' : 'dial-number'}
              >
                {text}
              </text>
            )}
          </g>
        );
      })}
      {bug !== undefined && (
        <polygon
          points={[edge(bug, 41.5), around(50, 47, angle(bug) - 4), around(50, 47, angle(bug) + 4)]
            .map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`)
            .join(' ')}
          fill={color}
          className="dial-bug"
        />
      )}
      <rect x={32} y={75.5} width={36} height={13} rx={2.5} className="dial-window" />
      <text x={50} y={82.3} className="dial-readout">
        {readout}
      </text>
      <path
        d="M50 11 L51.5 50 L51 59 L49 59 L48.5 50 Z"
        fill={color}
        transform={`rotate(${angle(value)} 50 50)`}
        className="dial-needle"
      />
      <circle cx={50} cy={50} r={4.4} className="dial-hub" />
      <circle cx={50} cy={50} r={1.5} className="dial-pin" />
    </svg>
  );
}

/** The tank's inside, in the dial's 100 × 100 box: from its top to its bottom, and its sides. */
const TANK = {top: 19, bottom: 66, left: 31, right: 61};

/**
 * The pack as a tank emptying (`left`, %): its level falling as the pack is used, green, then amber under 40 %
 * and red under 20 %, as the battery dial; the share left written across it, marks at empty, half and full beside it,
 * the mAh left in the window under (or "by volts" when only its voltage tells).
 */
export function TankGauge({left, mahLeft}: {left: number; mahLeft?: number}) {
  const clip = useId();
  const share = Math.max(0, Math.min(1, left / 100));
  const height = TANK.bottom - TANK.top;
  const level = TANK.bottom - share * height;
  const tone = share < 0.2 ? 'warning' : share < 0.4 ? 'caution' : 'good';
  const marks = [
    {at: 0, text: 'E'},
    {at: 0.25, text: null},
    {at: 0.5, text: '½'},
    {at: 0.75, text: null},
    {at: 1, text: 'F'},
  ];
  return (
    <svg
      viewBox="0 0 100 100"
      className="dial-face"
      role="img"
      aria-label={`Pack: ${Math.round(left)} % left${mahLeft !== undefined ? `, ${formatNumber(mahLeft)} mAh` : ''}`}
    >
      <circle cx={50} cy={50} r={48} className="stick-gate" />
      <circle cx={50} cy={50} r={45.5} className="dial-lip" />
      {/* The fuel, cut to the shell's rounded inside. */}
      <clipPath id={clip}>
        <rect x={TANK.left} y={TANK.top} width={TANK.right - TANK.left} height={height} rx={3} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect
          x={TANK.left}
          y={level}
          width={TANK.right - TANK.left}
          height={TANK.bottom - level}
          className={`tank-fuel ${tone}`}
        />
        {share > 0 && share < 1 && (
          <line x1={TANK.left} y1={level} x2={TANK.right} y2={level} className={`tank-surface ${tone}`} />
        )}
      </g>
      <rect x={TANK.left} y={TANK.top} width={TANK.right - TANK.left} height={height} rx={3} className="tank-shell" />
      {marks.map(({at, text}) => {
        const y = TANK.bottom - at * height;
        return (
          <g key={at}>
            <line
              x1={TANK.right + 2}
              y1={y}
              x2={TANK.right + (text ? 6 : 4.5)}
              y2={y}
              className={text ? 'dial-tick major' : 'dial-tick'}
            />
            {text && (
              <text x={TANK.right + 10} y={y} className="dial-number key">
                {text}
              </text>
            )}
          </g>
        );
      })}
      <text x={(TANK.left + TANK.right) / 2} y={(TANK.top + TANK.bottom) / 2} className="tank-share">
        {Math.round(share * 100)} %
      </text>
      <rect x={32} y={75.5} width={36} height={13} rx={2.5} className="dial-window" />
      <text x={50} y={82.3} className="dial-readout">
        {mahLeft !== undefined ? `${formatNumber(mahLeft)} mAh` : 'by volts'}
      </text>
    </svg>
  );
}

/** The blade dial's scale, degrees of pitch either side of flat. */
const BLADE_TICKS = [-15, -10, -5, 0, 5, 10, 15];
/** The blade dial turns this many times the real pitch, its scale spread to match: a few degrees show. */
const BLADE_GAIN = 3;

/**
 * The main blade seen from its tip: its profile, leading edge to the left, turned to its actual pitch against the rotor
 * plane (the dashed line), drawn BLADE_GAIN times larger on a scale spread to match and read at the leading edge, as a
 * dial beside the replay's. Positive pitch lifts the
 * leading edge; negative pitch (inverted flight) dips it, drawn in `invertedColor`.
 */
export function BladeDial({degrees, color, invertedColor}: {degrees: number; color: string; invertedColor: string}) {
  const shown = Math.max(-20, Math.min(20, degrees));
  const readout = `${degrees > 0 ? '+' : ''}${formatNumber(degrees, 1)}°`;
  return (
    <svg viewBox="0 0 100 100" className="dial-face" role="img" aria-label={`Blade pitch: ${readout}`}>
      <circle cx={50} cy={50} r={48} className="stick-gate" />
      <circle cx={50} cy={50} r={45.5} className="dial-lip" />
      <line x1={24} y1={50} x2={90} y2={50} className="blade-plane" />
      {BLADE_TICKS.map(tick => {
        // The leading edge's side: nine o'clock, up the dial as the pitch rises; the trailing edge's mirrors it.
        const lead = -90 + tick * BLADE_GAIN;
        const trail = 90 + tick * BLADE_GAIN;
        const major = tick % 10 === 0;
        const spot = around(50, 33, lead);
        return (
          <g key={tick}>
            {[lead, trail].map(angle => {
              const outer = around(50, 41, angle);
              const inner = around(50, major ? 35.5 : 38, angle);
              return (
                <line
                  key={angle}
                  x1={outer.x}
                  y1={outer.y}
                  x2={inner.x}
                  y2={inner.y}
                  className={major ? 'dial-tick major' : 'dial-tick'}
                />
              );
            })}
            {major && (
              <text x={spot.x + 1} y={spot.y} className={tick === 0 ? 'dial-number key' : 'dial-number'}>
                {tick > 0 ? `+${tick}` : tick}
              </text>
            )}
          </g>
        );
      })}
      <path
        d="M28 50 C28 47.2 33 45.6 41 45.6 L72 49.4 L72 50.6 L41 54.4 C33 54.4 28 52.8 28 50 Z"
        fill={degrees < 0 ? invertedColor : color}
        transform={`rotate(${shown * BLADE_GAIN} 50 50)`}
        className="blade-profile"
      />
      <circle cx={50} cy={50} r={1.5} className="dial-pin" />
      <rect x={32} y={75.5} width={36} height={13} rx={2.5} className="dial-window" />
      <text x={50} y={82.3} className="dial-readout">
        {readout}
      </text>
    </svg>
  );
}

/**
 * A heli on its back, from the side: skids up, rotor below, nose to the left, in the colour charts give inverted
 * flight. Beside a time upside down.
 */
export function InvertedMark({size = 22, className}: {size?: number; className?: string}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <g
        transform="matrix(1 0 0 -1 0 24)"
        fill="none"
        stroke={INVERTED}
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* The rotor and its mast, the canopy, the boom, the tail rotor, the skids. */}
        <path d="M2.5 6.5 H21.5 M12 6.5 V8.6" />
        <path d="M4.2 12.6 C4.2 10 7.2 8.6 11 8.6 H13.6 V14.2 H6.4 C5 14.2 4.2 13.6 4.2 12.6 Z" />
        <path d="M13.6 10.4 H21 M21 8.6 V12.2" />
        <path d="M8 14.2 L7.2 16.6 M12.4 14.2 L13.2 16.6 M5.2 16.6 H15.4" />
      </g>
    </svg>
  );
}

/** The app's mark: the rotor's dish from above, with one orange blade across it. */
export function RotorMark({size = 22, className}: {size?: number; className?: string}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <g fill="none" stroke="var(--bezel-strong)" strokeWidth={0.8}>
        <circle cx={12} cy={12} r={9.6} />
        <circle cx={12} cy={12} r={6.8} />
        <circle cx={12} cy={12} r={4} />
      </g>
      <path d="M0.4 12.9 L0.4 11.4 L23.6 11.1 L23.6 12.6 Z" fill="var(--accent)" transform="rotate(-25 12 12)" />
      <circle cx={12} cy={12} r={1.6} fill="var(--page)" />
    </svg>
  );
}

/**
 * The Cockpit's rotor, seen from above on its disc: two dark blades with orange tips on a plain hub. It spools up and
 * comes to rest when the page opens, and again on a click.
 */
export function Rotor() {
  const [spins, setSpins] = useState(0);
  return (
    <button type="button" className="rotor" aria-label="Spin the rotor" onClick={() => setSpins(count => count + 1)}>
      <span className="rotor-disc" />
      <svg key={spins} viewBox="-100 -100 200 200" aria-hidden>
        <path d="M-92 -5L-14 -7V7L-92 4Z" className="rotor-blade" />
        <path d="M92 5L14 7V-7L92 -4Z" className="rotor-blade" />
        <path d="M-92 -5L-76 -5.4V4.6L-92 4Z" className="rotor-tip" />
        <path d="M92 5L76 5.4V-4.6L92 -4Z" className="rotor-tip" />
        <rect x={-22} y={-8} width={44} height={16} rx={3} className="rotor-grip" />
        <circle r={15} className="rotor-hub" />
        <circle r={8} className="rotor-blade" />
        <circle r={3.6} className="rotor-pin" />
      </svg>
    </button>
  );
}
