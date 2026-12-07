import {useMemo} from 'react';
import type {Heli} from '../types';
import {useStore} from '../data/store';
import {HeliName} from './ui';
import {Panel} from './instruments';
import {PackCards} from './charts/PackCards';

/** A heli's packs: a card each, from its sorties only. */
function HeliPacks({heli}: {heli: Heli}) {
  const {doc} = useStore();
  const sorties = useMemo(() => doc.sorties.filter(sortie => sortie.heliId === heli.id), [doc.sorties, heli.id]);
  return (
    <>
      <h3 className="section-title section-head">
        <HeliName heli={heli} />
      </h3>
      <div className="bento">
        <Panel
          className="span-12"
          label="Each pack"
          note="Its resistance a cell, flight by flight, every pack on one scale: it climbs as a pack ages. 1.5× its first or the freshest pack's is tiring (amber), 2× worn (red)"
        >
          <PackCards sorties={sorties} />
        </Panel>
      </div>
    </>
  );
}

/** A heli no longer flying: sold, lost or retired. */
const gone = (heli: Heli) => heli.status !== 'active' && heli.status !== 'grounded';

/** Every pack's health over time, heli by heli: those with logged sorties, the ones flying first. */
export default function PackHealthView() {
  const {doc} = useStore();
  const helis = useMemo(
    () =>
      doc.helis
        .filter(heli => doc.sorties.some(sortie => sortie.heliId === heli.id && sortie.telemetry.length))
        .sort((left, right) => Number(gone(left)) - Number(gone(right))),
    [doc.helis, doc.sorties],
  );
  if (!helis.length) return null;
  return (
    <>
      <h2 className="section-title section-head">Pack health</h2>
      {helis.map(heli => (
        <HeliPacks key={heli.id} heli={heli} />
      ))}
    </>
  );
}
