import type {ReactNode} from 'react';

/** The seven bars of a digit, drawn in a box of 12 by 20; the next digit starts 15 further. */
const across = (middle: number) => `M2.1 ${middle}L3.3 ${middle - 1.15}H8.7L9.9 ${middle}L8.7 ${middle + 1.15}H3.3Z`;
const down = (middle: number, from: number) => `M${middle} ${from}l1.15 1.2v5l-1.15 1.2l-1.15 -1.2v-5Z`;
const BARS: Record<string, string> = {
  a: across(1.6),
  b: down(10.4, 2.1),
  c: down(10.4, 10.5),
  d: across(18.4),
  e: down(1.6, 10.5),
  f: down(1.6, 2.1),
  g: across(10),
};
const LIT: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};
const STEP: Record<string, number> = {':': 5, '.': 3.6};
const stepOf = (character: string) => STEP[character] ?? 15;

/** What seven bars can show: a count, a time, a figure with its decimals. */
export const isDigits = (text: string) => /^\d[\d:.]*$/.test(text);

/** Red seven-bar digits, the bars that are off showing faintly. For counts, days and times, on black only. */
export function Digits({text, height = 20}: {text: string; height?: number}) {
  const characters = [...text];
  const width = characters.reduce((total, character) => total + stepOf(character), 3);
  let left = 3;
  return (
    <svg
      className="digits"
      viewBox={`0 -1 ${width} 22`}
      width={(width * height) / 22}
      height={height}
      role="img"
      aria-label={text}
    >
      {characters.map((character, index) => {
        const offset = left;
        left += stepOf(character);
        if (character === ':') {
          return (
            <g key={index} transform={`translate(${offset - 1} 0)`}>
              <circle cx={1} cy={6.5} r={1.4} />
              <circle cx={0} cy={13.5} r={1.4} />
            </g>
          );
        }
        if (character === '.') return <circle key={index} cx={offset + 0.4} cy={18.6} r={1.4} />;
        return (
          <g key={index} transform={`translate(${offset} 0) skewX(-7)`}>
            {Object.entries(BARS).map(([bar, path]) => (
              <path key={bar} d={path} className={LIT[character]?.includes(bar) ? undefined : 'unlit'} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** Digits in their small black window. A lone figure gets a zero before it, as a counter has. */
export function DigitWindow({text, height}: {text: string; height?: number}) {
  return (
    <span className="window">
      <Digits text={text.length === 1 ? `0${text}` : text} height={height} />
    </span>
  );
}

/**
 * A figure in a row of them: its name printed over it on a thin line. A count or a time shows in red digits in a black
 * window; anything else (hours in words, a unit) as plain text.
 */
export function Figure({label, children, title}: {label: ReactNode; children: ReactNode; title?: string}) {
  const text = typeof children === 'number' || typeof children === 'string' ? String(children) : null;
  return (
    <div className="figure" title={title}>
      <div className="figure-label">{label}</div>
      {text !== null && isDigits(text) ? (
        <DigitWindow text={text} height={18} />
      ) : (
        <div className="figure-value">{children}</div>
      )}
    </div>
  );
}

/** A dial's scale runs clockwise from half past seven to half past four. */
const turnTo = (value: number, max: number) => -135 + 270 * Math.min(1, Math.max(0, value / max));

/**
 * A light knob in a round dish, pointing at a value on a scale from 0 to `max`: the marks are lit up to it, a number
 * every five, and an orange mark stands at a second value (the recent one, against all time). Read, not turned.
 */
export function Knob({
  value,
  recent,
  max,
  label,
}: {
  value: number | null;
  recent?: number | null;
  max: number;
  label: string;
}) {
  return (
    <div className="knob" role="img" aria-label={label}>
      <svg viewBox="-66 -66 132 132" aria-hidden>
        {Array.from({length: max + 1}, (_, mark) => {
          const radians = (turnTo(mark, max) * Math.PI) / 180;
          return (
            <g key={mark}>
              <path
                d="M0 -45V-50"
                className={value !== null && mark <= value ? 'knob-mark lit' : 'knob-mark'}
                transform={`rotate(${turnTo(mark, max)})`}
              />
              {mark % 5 === 0 && (
                <text x={60 * Math.sin(radians)} y={-60 * Math.cos(radians)}>
                  {mark}
                </text>
              )}
            </g>
          );
        })}
        {recent !== undefined && recent !== null && (
          <path d="M0 -43V-52" className="knob-recent" transform={`rotate(${turnTo(recent, max)})`} />
        )}
      </svg>
      <span className="knob-dish" />
      <span className="knob-cap" />
      <span className="knob-pointer" style={{transform: `rotate(${turnTo(value ?? 0, max)}deg)`}} />
    </div>
  );
}

const LEVELS = 20;

/** Level meters side by side, as an amplifier's: red bars lit up to each value, the tallest one full. */
export function LevelMeter({levels, label}: {levels: {label: string; value: number}[]; label: string}) {
  const top = Math.max(1, ...levels.map(level => level.value));
  return (
    <div className="meter" role="img" aria-label={label}>
      {levels.map(level => {
        // Anything above zero lights a bar at least.
        const lit = level.value > 0 ? Math.max(1, Math.round((level.value / top) * LEVELS)) : 0;
        return (
          <div key={level.label} aria-hidden>
            <span className="figure-label">{level.label}</span>
            <span className="meter-bars">
              {Array.from({length: LEVELS}, (_, bar) => (
                <i key={bar} className={bar < lit ? 'lit' : undefined} />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}
