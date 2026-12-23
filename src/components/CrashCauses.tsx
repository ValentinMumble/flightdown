import {useEffect, useState} from 'react';
import type {Sortie} from '../types';
import {useStore} from '../data/store';
import {formatTimer} from '../model/format';
import {crashList, withCause} from '../model/crashes';
import {crashesIn, sortiePacks} from '../model/packs';
import {packTimes} from './PackTimes';

/** One crash's cause: saved when the field is left or Enter is pressed. */
function CauseInput({label, cause, onSave}: {label: string; cause: string; onSave: (cause: string) => void}) {
  const [text, setText] = useState(cause);
  useEffect(() => setText(cause), [cause]);
  const save = () => {
    const typed = text.replace(/\s+/g, ' ').trim();
    setText(typed);
    if (typed !== cause) onSave(typed);
  };
  return (
    <label className="crash-cause">
      <span className="crash-cause-label">💥 {label}</span>
      <textarea
        className="input"
        rows={1}
        enterKeyHint="done"
        placeholder="What caused it?"
        value={text}
        onChange={event => setText(event.target.value)}
        onBlur={save}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
      />
    </label>
  );
}

/** What caused each of a sortie's crashes, a field a crash, named by its pack and moment when marked on its timeline. */
export function CrashCauses({sortie}: {sortie: Sortie}) {
  const {doc, patch} = useStore();
  const crashes = crashList(sortie);
  if (!crashes.length) return null;
  const packs = sortiePacks(sortie);
  const names = packTimes(sortie, doc.batteries).map(pack => pack.name);
  const label = (at: string | undefined, index: number) => {
    const pack = at ? packs.findIndex(one => crashesIn(one, [at]).length) : -1;
    if (at && pack >= 0) return `${names[pack]} at ${formatTimer(crashesIn(packs[pack], [at])[0])}`;
    return crashes.length > 1 ? `Crash ${index + 1}` : 'Crash';
  };
  return (
    <div className="crash-causes">
      {crashes.map((crash, index) => (
        <CauseInput
          key={`${sortie.id}-${crash.at ?? index}`}
          label={label(crash.at, index)}
          cause={crash.cause}
          onSave={cause => patch('sorties', sortie.id, {crashCauses: withCause(sortie, index, cause)})}
        />
      ))}
    </div>
  );
}
