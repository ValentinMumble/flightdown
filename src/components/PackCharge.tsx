import {useEffect, useMemo, useRef, useState} from 'react';
import {Minus, Plus} from 'lucide-react';
import type {Sortie, TelemetryLog} from '../types';
import {useStore} from '../data/store';
import {buttonBattery, groupPacks, landedReading, packName, withLanded} from '../model/packs';
import {chargeFromCell} from '../model/battery';
import {Segmented} from './ui';

/** Above this, volts are not one cell's: the whole pack's typed in a cell's field. */
const CELL_MOST = 5;

/** Volts typed in as 3.91 or 3,91; null when empty, undefined when not a voltage, or more than `most`. */
const readVolts = (text: string, most: number) => {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  const volts = Number(trimmed);
  return Number.isFinite(volts) && volts > 0 && volts < most ? Math.round(volts * 100) / 100 : undefined;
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

/** The volts an empty field steps from: a cell's usual, landed. */
const USUAL_CELL = 3.85;

/**
 * A cell's landed volts, typed in or stepped a hundredth at a time: saved when the field is left or Enter is pressed
 * (Enter moves to the next one), once the taps stop, or when another pack is picked before that.
 */
function LandedInput({
  label,
  volts,
  ofCell,
  onSave,
}: {
  label: string;
  volts?: number;
  /** One cell's volts; else a whole pack's, of an unknown number of cells. */
  ofCell: boolean;
  onSave: (volts: number | undefined) => void;
}) {
  const [text, setText] = useState(volts?.toFixed(2) ?? '');
  useEffect(() => setText(volts?.toFixed(2) ?? ''), [volts]);
  const pending = useRef(0);
  const most = ofCell ? CELL_MOST : 60;
  const save = (typed = text) => {
    window.clearTimeout(pending.current);
    pending.current = 0;
    const read = readVolts(typed, most);
    if (read === undefined) return setText(volts?.toFixed(2) ?? '');
    if ((read ?? undefined) !== volts) onSave(read ?? undefined);
  };
  // A save that waits for the taps to stop is made with the cells as they are then: another may have changed meanwhile.
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(
    () => () => {
      if (pending.current) latest.current();
    },
    [],
  );
  const step = (way: 1 | -1) => {
    const from = readVolts(text, most);
    const next = (from ? from + way * VOLT_STEP : USUAL_CELL).toFixed(2);
    setText(next);
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => latest.current(next), STEP_SAVE);
  };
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
          placeholder={USUAL_CELL.toFixed(2)}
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
    </label>
  );
}

/**
 * The mAh the charger put back into a pack, typed in after the flight: saved when the field is left or Enter is pressed
 * (Enter moves to the next one). Beside it, how far the log's own count was off, to correct an estimated current.
 */
function ChargedInput({
  mah,
  logged,
  onSave,
}: {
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
      <span className="stepper landed-stepper">
        <input
          aria-label="mAh the charger put back"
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
 * What is typed in once the chosen pack is down and charged: each of its cells' volts at rest, what they add up to with
 * the charge they mean, and the mAh the charger put back. One row on a wide screen, with the pack picked on the cards
 * above it; on a phone, a line a cell, under keys to pick the pack (`onChoose`).
 */
export function PackCharge({
  sortie,
  usualCells,
  chosen,
  onChoose,
}: {
  sortie: Sortie;
  usualCells?: number;
  /** The pack chosen, by its place in the sortie. */
  chosen: number;
  onChoose?: (index: number) => void;
}) {
  const {doc, patch} = useStore();
  const flights = useMemo(() => groupPacks(sortie.telemetry, sortie.packs), [sortie.telemetry, sortie.packs]);
  if (!flights.length) return null;
  const selected = Math.min(chosen, flights.length - 1);
  const names = flights.map((flight, index) => packName(flight, doc.batteries, sortie.heliId) ?? `Pack ${index + 1}`);
  const {files, packButton, start} = flights[selected];
  const id = files[files.length - 1].id;
  const name = names[selected];
  const cells =
    buttonBattery(packButton ?? 0, doc.batteries, start?.slice(0, 10), sortie.heliId)?.battery.cells ?? usualCells;
  const landed = landedReading(files, cells ?? 1);
  const counted = files.filter(file => file.mAh !== undefined);
  const logged = counted.length
    ? counted.reduce((sum, file) => sum + (file.mAh ?? 0) - (file.mAhFrom ?? 0), 0)
    : undefined;

  /** Saves a reading on the pack's last file, and takes it off its others. */
  const save = (change: (log: TelemetryLog, last: boolean) => TelemetryLog) =>
    patch('sorties', sortie.id, {
      telemetry: sortie.telemetry.map(log =>
        files.some(file => file.id === log.id) ? change(log, log.id === id) : log,
      ),
    });
  const saveCell = (index: number, volts: number | undefined) => {
    const next = landed.cells.map((kept, place) => (place === index ? volts : kept));
    save((log, last) => withLanded(log, last ? next : []));
  };
  const saveCharged = (mah: number | undefined) =>
    save((log, last) => {
      const {chargedMah: _old, ...rest} = log;
      return last && mah !== undefined ? {...rest, chargedMah: mah} : rest;
    });

  return (
    <>
      {onChoose && flights.length > 1 && (
        <Segmented
          label="Pack"
          keepCase
          value={String(selected)}
          onChange={value => onChoose(Number(value))}
          options={names.map((label, index) => ({value: String(index), label}))}
        />
      )}
      <div className="pack-charge">
        <div className="landed" role="group" aria-label={`${name}: volts at rest once landed`}>
          <span className="landed-title">Landed at, resting</span>
          {landed.cells.map((volts, index) => (
            <LandedInput
              key={`${id}-${index}`}
              label={landed.cells.length > 1 ? `Cell ${index + 1}` : name}
              volts={volts}
              ofCell={cells !== undefined}
              onSave={next => saveCell(index, next)}
            />
          ))}
          {landed.total !== undefined && (
            <span className="landed-total">
              {landed.cells.length > 1 && <b>{landed.total.toFixed(2)} V</b>}
              {cells && <span className="landed-charge">{Math.round(chargeFromCell(landed.total / cells))}% left</span>}
            </span>
          )}
        </div>
        <div className="landed" role="group" aria-label={`${name}: mAh the charger put back`}>
          <span className="landed-title">Charger put back</span>
          <ChargedInput
            key={id}
            mah={files.find(file => file.chargedMah !== undefined)?.chargedMah}
            logged={logged}
            onSave={saveCharged}
          />
        </div>
      </div>
    </>
  );
}
