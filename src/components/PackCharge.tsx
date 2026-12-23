import {useEffect, useMemo, useRef, useState} from 'react';
import {Minus, Plus} from 'lucide-react';
import type {Sortie} from '../types';
import {useStore} from '../data/store';
import {buttonBattery, groupPacks, packName} from '../model/packs';
import {chargeFromCell} from '../model/battery';

/** Volts typed in as 3.91 or 3,91; null when empty, undefined when not a voltage. */
const readVolts = (text: string) => {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  const volts = Number(trimmed);
  return Number.isFinite(volts) && volts > 0 && volts < 60 ? Math.round(volts * 100) / 100 : undefined;
};

/** mAh typed in as 455; null when empty, undefined when not a count. */
const readMah = (text: string) => {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const mah = Number(trimmed.replace(',', '.'));
  return Number.isFinite(mah) && mah > 0 && mah < 20000 ? Math.round(mah) : undefined;
};

/** A tap on the minus or plus: a hundredth of a volt. */
const VOLT_STEP = 0.01;
/** Taps on the minus or plus are saved once they stop for this long (ms), not one write a tap. */
const STEP_SAVE = 500;

/**
 * A pack's landed volts, typed in or stepped a hundredth at a time: saved when the field is left or Enter is pressed
 * (Enter moves to the next one), or once the taps stop. An empty field steps from its usual 3.85 V a cell.
 */
function LandedInput({
  label,
  volts,
  cells,
  onSave,
}: {
  label: string;
  volts?: number;
  cells?: number;
  onSave: (volts: number | undefined) => void;
}) {
  const [text, setText] = useState(volts?.toFixed(2) ?? '');
  useEffect(() => setText(volts?.toFixed(2) ?? ''), [volts]);
  const pending = useRef(0);
  useEffect(() => () => window.clearTimeout(pending.current), []);
  const usual = 3.85 * (cells ?? 1);
  const save = (typed = text) => {
    window.clearTimeout(pending.current);
    const read = readVolts(typed);
    if (read === undefined) return setText(volts?.toFixed(2) ?? '');
    if ((read ?? undefined) !== volts) onSave(read ?? undefined);
  };
  const step = (way: 1 | -1) => {
    const from = readVolts(text);
    const next = (from ? from + way * VOLT_STEP : usual).toFixed(2);
    setText(next);
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => save(next), STEP_SAVE);
  };
  const charge = volts !== undefined && cells ? Math.round(chargeFromCell(volts / cells)) : undefined;
  return (
    <label className="landed-pack">
      <span className="landed-label">{label}</span>
      <span className="stepper landed-stepper">
        <button type="button" aria-label={`${label}: a hundredth of a volt less`} onClick={() => step(-1)}>
          <Minus size={14} />
        </button>
        <input
          className="stepper-input landed-input"
          inputMode="decimal"
          enterKeyHint="next"
          placeholder={usual.toFixed(2)}
          value={text}
          onChange={event => setText(event.target.value)}
          onBlur={() => save()}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            const inputs = [...document.querySelectorAll<HTMLInputElement>('.landed-input')];
            const next = inputs[inputs.indexOf(event.currentTarget) + 1];
            if (next) next.focus();
            else event.currentTarget.blur();
          }}
        />
        <button type="button" aria-label={`${label}: a hundredth of a volt more`} onClick={() => step(1)}>
          <Plus size={14} />
        </button>
      </span>
      <span className="landed-unit">V</span>
      {charge !== undefined && <span className="landed-charge">{charge}%</span>}
    </label>
  );
}

/**
 * The mAh the charger put back into a pack, typed in after the flight: saved when the field is left or Enter is pressed
 * (Enter moves to the next one). Beside it, how far the log's own count was off, to correct an estimated current.
 */
function ChargedInput({
  label,
  mah,
  logged,
  onSave,
}: {
  label: string;
  mah?: number;
  logged?: number;
  onSave: (mah: number | undefined) => void;
}) {
  const [text, setText] = useState(mah?.toString() ?? '');
  useEffect(() => setText(mah?.toString() ?? ''), [mah]);
  const save = () => {
    const read = readMah(text);
    if (read === undefined) return setText(mah?.toString() ?? '');
    if ((read ?? undefined) !== mah) onSave(read ?? undefined);
  };
  const off = mah !== undefined && logged ? Math.round((logged / mah - 1) * 100) : undefined;
  return (
    <label className="landed-pack">
      <span className="landed-label">{label}</span>
      <span className="stepper landed-stepper">
        <input
          className="stepper-input landed-input charged-input"
          inputMode="numeric"
          enterKeyHint="next"
          placeholder={logged ? String(Math.round(logged)) : 'mAh'}
          value={text}
          onChange={event => setText(event.target.value)}
          onBlur={save}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            const inputs = [...document.querySelectorAll<HTMLInputElement>('.landed-input')];
            const next = inputs[inputs.indexOf(event.currentTarget) + 1];
            if (next) next.focus();
            else event.currentTarget.blur();
          }}
        />
      </span>
      <span className="landed-unit">mAh</span>
      {off !== undefined && (
        <span className="landed-charge" title="How far the log's own count was from the charger's">
          log {off > 0 ? '+' : ''}
          {off}%
        </span>
      )}
    </label>
  );
}

/**
 * What is typed in once a sortie's packs are down and charged: each one's volts at rest, and the mAh the charger put
 * back. Two rows of fields on a wide screen; on a phone a line a pack, both fields on it.
 */
export function PackCharge({sortie, usualCells}: {sortie: Sortie; usualCells?: number}) {
  const {doc, patch} = useStore();
  const flights = useMemo(() => groupPacks(sortie.telemetry, sortie.packs), [sortie.telemetry, sortie.packs]);
  /** Saves a reading on a pack's last file, or takes it off. */
  const save = (key: 'landedVoltage' | 'chargedMah') => (logId: string, value: number | undefined) =>
    patch('sorties', sortie.id, {
      telemetry: sortie.telemetry.map(log => {
        if (log.id !== logId) return log;
        const {[key]: _old, ...rest} = log;
        return value === undefined ? rest : {...rest, [key]: value};
      }),
    });
  const packs = flights.map((flight, index) => {
    const counted = flight.files.filter(file => file.mAh !== undefined);
    return {
      id: flight.files[flight.files.length - 1].id,
      label: packName(flight, doc.batteries, sortie.heliId) ?? `Pack ${index + 1}`,
      cells:
        buttonBattery(flight.packButton ?? 0, doc.batteries, flight.start?.slice(0, 10), sortie.heliId)?.battery
          .cells ?? usualCells,
      volts: flight.files.find(file => file.landedVoltage !== undefined)?.landedVoltage,
      mah: flight.files.find(file => file.chargedMah !== undefined)?.chargedMah,
      logged: counted.length
        ? counted.reduce((sum, file) => sum + (file.mAh ?? 0) - (file.mAhFrom ?? 0), 0)
        : undefined,
    };
  });
  if (!packs.length) return null;
  return (
    <div className="pack-charge">
      <div className="landed" role="group" aria-label="Volts at rest once landed">
        <span className="landed-title">Landed at, resting</span>
        {packs.map(pack => (
          <LandedInput
            key={pack.id}
            label={pack.label}
            volts={pack.volts}
            cells={pack.cells}
            onSave={volts => save('landedVoltage')(pack.id, volts)}
          />
        ))}
      </div>
      <div className="landed" role="group" aria-label="mAh the charger put back">
        <span className="landed-title">Charger put back</span>
        {packs.map(pack => (
          <ChargedInput
            key={pack.id}
            label={pack.label}
            mah={pack.mah}
            logged={pack.logged}
            onSave={mah => save('chargedMah')(pack.id, mah)}
          />
        ))}
      </div>
    </div>
  );
}
