import type {ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';
import {useFold, usePhone} from './usePhone';

/**
 * A part of a section a phone folds behind one line saying what is in it: shown as it is on a wide screen. `name` keeps
 * it open or folded for next time.
 */
export function PhoneFold({name, summary, children}: {name: string; summary: ReactNode; children: ReactNode}) {
  const phone = usePhone();
  const {open, toggle} = useFold(name);
  if (!phone) return children;
  return (
    <div className="phone-fold">
      <button type="button" className="phone-fold-head" aria-expanded={open} onClick={toggle}>
        {summary} <ChevronDown size={16} aria-hidden />
      </button>
      {open && children}
    </div>
  );
}
