import {useState, useSyncExternalStore} from 'react';
import {readJson, writeJson} from '../data/storage';

/** The width the styles call a phone. */
const query = window.matchMedia('(max-width: 860px)');

const subscribe = (changed: () => void) => {
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** Whether the page is laid out for a phone: for what a phone folds or leaves out, not only moves (phone.css). */
export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches);

/** What a phone has open or folded, each by its name, kept in this browser. */
const KEPT = 'flightdown.phone.open';

/** A fold's state, open or not, kept for next time once changed. */
export function useFold(name: string | undefined, openAtFirst = false) {
  const [open, setOpen] = useState(() =>
    name ? (readJson<Record<string, boolean>>(KEPT)?.[name] ?? openAtFirst) : true,
  );
  const toggle = () => {
    setOpen(!open);
    if (name) writeJson(KEPT, {...readJson<Record<string, boolean>>(KEPT), [name]: !open});
  };
  return {open, toggle};
}
