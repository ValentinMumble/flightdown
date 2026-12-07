import {lazy, Suspense, useState} from 'react';
import {PageHeader} from '../components/ui';
import {VisitorBanner} from '../components/VisitorBanner';
import {readJson, writeJson} from '../data/storage';
import {radioOf, type RadioKind} from '../radio/radios';

const RadioView = lazy(() => import('./RadioView'));

/** The Radio tab's choices, kept in this browser: the radio drawn among them. */
const PREFERENCES = 'flightdown.radio';

/**
 * The radio, a tab of its own: the TX16S or the GX10, its screens as the radio draws them, its switches and logic, set
 * by hand or replayed. Changing radio starts its screen again, at its size.
 */
export function Radio() {
  const [kind, setKind] = useState<RadioKind>(() => radioOf(readJson<Record<string, string>>(PREFERENCES)?.radio).kind);
  const choose = (next: RadioKind) => {
    setKind(next);
    writeJson(PREFERENCES, {...(readJson<Record<string, string>>(PREFERENCES) ?? {}), radio: next});
  };
  const radio = radioOf(kind);
  return (
    <div className="page">
      <PageHeader
        title="Radio"
        menuNamed
        sub={`The ${radio.name}: its screens, switches and logic, by hand or replayed`}
      />
      <VisitorBanner />
      <Suspense fallback={<div className="panel radio-loading">Starting the radio…</div>}>
        <RadioView key={kind} radio={radio} onRadio={choose} />
      </Suspense>
    </div>
  );
}
