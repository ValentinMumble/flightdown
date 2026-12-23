import {useEffect, useMemo, useRef, useState} from 'react';
import {useSearchParams} from 'react-router';
import {Activity, ChevronDown, House, Search, SlidersHorizontal} from 'lucide-react';
import {useStore} from '../data/store';
import {Empty, HeliDot, PageHeader, Segmented} from '../components/ui';
import {FlightStrip} from '../components/SortieRow';
import {VisitorBanner} from '../components/VisitorBanner';
import {formatAirtime, formatMonth, fromDay, plural} from '../model/format';
import {MinuteMeter} from '../components/instruments';
import {monthOf, sortSorties, totals} from '../model/stats';
import {partKey} from '../model/parts';
import {sortSpots} from '../model/geo';
import {readJson, writeJson} from '../data/storage';
import {useFold, usePhone} from '../components/usePhone';
import type {Sortie} from '../types';

type CrashFilter = 'all' | 'crashed' | 'clean';

/** Loose matching: no accents, no case. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** The pickers of the filter bar, remembered in this browser so the page opens as it was left. */
const REMEMBERED = ['spot', 'heli', 'crashes', 'log', 'indoor'];
const FILTERS_KEY = 'flightdown.sorties.filters';
/** Any of these in the address: the page was opened on purpose with its own filter, which wins. */
const FILTERS = [...REMEMBERED, 'part', 'q'];

const readRemembered = () => readJson<Record<string, string>>(FILTERS_KEY) ?? {};

/** Private browsing or storage turned off: the filters just are not remembered. */
function remember(params: URLSearchParams) {
  const kept = REMEMBERED.filter(key => params.get(key)).map(key => [key, params.get(key) ?? '']);
  writeJson(FILTERS_KEY, Object.fromEntries(kept));
}

/** A month's sorties: its name and totals, then a strip each. */
function Month({month, sorties}: {month: string; sorties: Sortie[]}) {
  const tally = totals(sorties);
  return (
    <section className="log-month">
      <div className="month-head">
        <h3>{formatMonth(month, true)}</h3>
        <span>
          {formatAirtime(tally.airtime)} · {plural(tally.packs, 'pack')} · {plural(tally.crashes, 'crash', 'crashes')}
        </span>
      </div>
      <div className="strip-board screen">
        {sorties.map(sortie => (
          <FlightStrip key={sortie.id} sortie={sortie} inMonth />
        ))}
      </div>
    </section>
  );
}

/** An older year on a phone: one line with its totals, its months under it once tapped. */
function Year({year, months}: {year: string; months: {month: string; sorties: Sortie[]}[]}) {
  const {open, toggle} = useFold(`sorties-${year}`);
  const tally = totals(months.flatMap(group => group.sorties));
  return (
    <section className="log-year">
      <button type="button" className="year-head" aria-expanded={open} onClick={toggle}>
        <b>{year}</b>
        <span>
          {plural(tally.sorties, 'sortie')} · {formatAirtime(tally.airtime)} ·{' '}
          {plural(tally.crashes, 'crash', 'crashes')}
        </span>
        <ChevronDown size={18} aria-hidden />
      </button>
      {open && months.map(group => <Month key={group.month} {...group} />)}
    </section>
  );
}

/** Every sortie as a flight strip, newest first, a month at a time, with filters kept in the address. */
export function Sorties() {
  const {mode, doc, heli, spot} = useStore();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const heliId = params.get('heli') ?? '';
  const spotId = params.get('spot') ?? '';
  const part = params.get('part') ?? '';
  const crashes = (params.get('crashes') as CrashFilter | null) ?? 'all';
  const withLog = params.get('log') === '1';
  const indoor = params.get('indoor') === '1';
  // On a phone the pickers fold behind one button, so the strips start near the top.
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [spotId, crashes !== 'all', withLog, indoor, heliId].filter(Boolean).length;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, {replace: true});
    if (REMEMBERED.includes(key)) remember(next);
  };

  // Opened with no filter in the address: the filters of last time, while their spot and heli still exist (checked
  // once the log is read, not against the empty one shown while it loads).
  const restored = useRef(false);
  useEffect(() => {
    if (mode === 'loading' || restored.current) return;
    restored.current = true;
    if (FILTERS.some(key => params.has(key))) return;
    const saved = readRemembered();
    const known: Record<string, boolean> = {
      spot: !saved.spot || doc.spots.some(one => one.id === saved.spot),
      heli: !saved.heli || doc.helis.some(one => one.id === saved.heli),
      crashes: ['crashed', 'clean'].includes(saved.crashes ?? 'crashed'),
      log: true,
      indoor: true,
    };
    const next = new URLSearchParams(params);
    for (const key of REMEMBERED) if (saved[key] && known[key]) next.set(key, saved[key]);
    if (next.toString() !== params.toString()) setParams(next, {replace: true});
    // Only when the page opens: later changes go through setParam.
  }, [mode]);

  const filtered = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return sortSorties(doc.sorties)
      .reverse()
      .filter(sortie => {
        if (heliId && sortie.heliId !== heliId) return false;
        if (spotId && sortie.spotId !== spotId) return false;
        if (part && !sortie.broken.some(broken => partKey(broken.part) === partKey(part))) return false;
        if (crashes === 'crashed' && !sortie.crashes) return false;
        if (crashes === 'clean' && sortie.crashes !== 0) return false;
        if (withLog && !sortie.telemetry.length) return false;
        if (indoor && !sortie.indoor) return false;
        if (!words.length) return true;
        const haystack = plain(
          [
            sortie.notes,
            ...(sortie.crashCauses ?? []),
            heli(sortie.heliId)?.name,
            spot(sortie.spotId)?.name,
            sortie.date,
            sortie.indoor ? 'indoor' : '',
            fromDay(sortie.date).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}),
            ...sortie.broken.map(broken => broken.part),
            ...sortie.skills,
          ].join(' '),
        );
        return words.every(word => haystack.includes(word));
      });
  }, [doc.sorties, query, heliId, spotId, part, crashes, withLog, indoor, heli, spot]);

  const months = useMemo(() => {
    const groups: {month: string; sorties: typeof filtered}[] = [];
    for (const sortie of filtered) {
      const month = monthOf(sortie.date);
      if (groups[groups.length - 1]?.month !== month) groups.push({month, sorties: []});
      groups[groups.length - 1].sorties.push(sortie);
    }
    return groups;
  }, [filtered]);

  // On a phone the years before the latest fold to a line each, unless something is searched or filtered.
  const phone = usePhone();
  const latestYear = months[0]?.month.slice(0, 4);
  const folds = phone && !activeFilters && !part && !query.trim();
  const olderYears = folds
    ? [...new Set(months.map(group => group.month.slice(0, 4)))].filter(year => year !== latestYear)
    : [];

  const shown = totals(filtered);
  const helis = doc.helis.filter(one => doc.sorties.some(sortie => sortie.heliId === one.id));

  return (
    <div className="page">
      <PageHeader
        title="Sorties"
        menuNamed
        sub="Every sortie, a flight strip each"
        phone={{
          title: (
            <>
              Sorties <span className="topbar-count">{filtered.length}</span>
            </>
          ),
        }}
      />
      <VisitorBanner />

      <div className="filters">
        <div className="toolbar">
          <label className="search">
            <Search size={16} />
            <input
              className="input"
              type="search"
              placeholder="Search notes, parts, places, days"
              value={query}
              onChange={event => {
                setQuery(event.target.value);
                setParam('q', event.target.value);
              }}
            />
          </label>
          <button
            className="chip filter-toggle phone-only"
            aria-expanded={showFilters}
            aria-pressed={activeFilters > 0}
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal size={14} /> Filters
            {activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
          </button>
          <div className={showFilters ? 'filter-set open' : 'filter-set'}>
            <select className="input" value={spotId} onChange={event => setParam('spot', event.target.value)}>
              <option value="">Every spot</option>
              {sortSpots(doc.spots).map(one => (
                <option key={one.id} value={one.id}>
                  {one.emoji} {one.name}
                </option>
              ))}
            </select>
            <Segmented<CrashFilter>
              label="Crashes"
              value={crashes}
              onChange={value => setParam('crashes', value)}
              options={[
                {value: 'all', label: 'All'},
                {value: 'crashed', label: 'Crashed'},
                {value: 'clean', label: 'Clean'},
              ]}
            />
            <button className="chip" aria-pressed={withLog} onClick={() => setParam('log', withLog ? '' : '1')}>
              <Activity size={14} /> With log
            </button>
            <button className="chip" aria-pressed={indoor} onClick={() => setParam('indoor', indoor ? '' : '1')}>
              <House size={14} /> Indoor
            </button>
          </div>
        </div>
        <div className={showFilters ? 'chips scroll filter-set open' : 'chips scroll filter-set'}>
          <button className="chip" aria-pressed={!heliId} onClick={() => setParam('heli', '')}>
            Every heli
          </button>
          {helis.map(one => (
            <button
              key={one.id}
              className="chip"
              aria-pressed={one.id === heliId}
              onClick={() => setParam('heli', one.id === heliId ? '' : one.id)}
            >
              <HeliDot heli={one} /> {one.name}
            </button>
          ))}
        </div>
        {part && (
          <div className="chips">
            <button className="chip" aria-pressed onClick={() => setParam('part', '')}>
              Broke: {part} ✕
            </button>
          </div>
        )}
      </div>

      {/* The sorties shown (as filtered) on an hour meter, then in words. */}
      <div className="summary-line summary-meter">
        <MinuteMeter seconds={shown.airtime} small />
        <span>
          {plural(shown.sorties, 'sortie')} · {plural(shown.packs, 'pack')} · {formatAirtime(shown.airtime, true)} ·{' '}
          {plural(shown.crashes, 'crash', 'crashes')}
        </span>
      </div>

      {months.length ? (
        <>
          {months
            .filter(group => !folds || group.month.startsWith(latestYear))
            .map(group => (
              <Month key={group.month} {...group} />
            ))}
          {olderYears.length > 0 && (
            <div className="log-years">
              {olderYears.map(year => (
                <Year key={year} year={year} months={months.filter(group => group.month.startsWith(year))} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="card">
          <Empty emoji="🔍">{doc.sorties.length ? 'No sortie matches.' : 'No sortie logged yet.'}</Empty>
        </div>
      )}
    </div>
  );
}
