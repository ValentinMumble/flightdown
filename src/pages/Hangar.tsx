import {lazy, Suspense, useEffect, useMemo} from 'react';
import {Link, useParams, useSearchParams} from 'react-router';
import {
  BatteryCharging,
  Cable,
  ExternalLink,
  Gamepad2,
  Minus,
  Monitor,
  Pencil,
  Plug,
  Plus,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import type {Battery, Heli} from '../types';
import {useStore} from '../data/store';
import {Card, Empty, Figure, HeliDot, HeliName, PageHeader, useOverlay} from '../components/ui';
import {BatteryForm} from '../components/forms/BatteryForm';
import {GearForm} from '../components/forms/GearForm';
import {HeliForm} from '../components/forms/HeliForm';
import {SpareForm} from '../components/forms/SpareForm';
import {TipForm} from '../components/forms/TipForm';
import {MinuteMeter, Stamp} from '../components/instruments';
import {useSeriesColor} from '../components/colors';
import {VisitorBanner} from '../components/VisitorBanner';
import {
  ago,
  formatAirtime,
  formatDay,
  formatNumber,
  formatPrice,
  formatRate,
  heliSpecs,
  plural,
  today,
} from '../model/format';
import {groupBy, packsSinceCrash, type GroupTally} from '../model/stats';
import {brokenRanking, partKey, runwayText, RUNWAY_WEEKS, SHOW_SPARES, spareRunway, spareStock} from '../model/parts';
import {now} from '../model/ids';
import {kindFlights, livePacks} from '../model/packs';
import {HeliPhoto} from '../components/HeliPhoto';

// The charts load only when the view opens.
const PackHealthView = lazy(() => import('../components/PackHealthView'));

const VIEWS = [
  {to: '/hangar', label: 'Fleet', view: undefined},
  ...(SHOW_SPARES ? [{to: '/hangar/spares', label: 'Spares', view: 'spares'}] : []),
  {to: '/hangar/batteries', label: 'Batteries', view: 'batteries'},
  {to: '/hangar/gear', label: 'Radio', view: 'gear'},
  {to: '/hangar/notes', label: 'Notes', view: 'notes'},
];

/** A heli on the flight line: its picture lit in its colour, its stamp, its numbers. */
export function HeliCard({heli, tally, wide = false}: {heli: Heli; tally?: GroupTally; wide?: boolean}) {
  const {doc} = useStore();
  const color = useSeriesColor();
  const since = useMemo(
    () => packsSinceCrash(doc.sorties.filter(sortie => sortie.heliId === heli.id)),
    [doc.sorties, heli.id],
  );
  return (
    <Link
      to={`/helis/${heli.id}`}
      className={wide ? 'panel heli-card wide' : 'panel heli-card'}
      style={{['--hue' as string]: color(heli.color)}}
    >
      <div className="heli-band">
        {heli.photo ? <HeliPhoto url={heli.photo} /> : <span className="heli-glyph">🚁</span>}
        <Stamp status={heli.status} />
      </div>
      <div className="heli-body">
        <div>
          <div className="heli-name">{heli.name}</div>
          <div className="heli-model">
            {[heli.maker, heli.model].filter(Boolean).join(' ') || 'Maker and model not set'}
          </div>
          {heliSpecs(heli) && <div className="heli-specs">{heliSpecs(heli)}</div>}
        </div>
        <div className="figures">
          <div>
            <div className="figure-label">Hours</div>
            <div className="figure-meter">
              <MinuteMeter seconds={tally?.airtime ?? 0} small />
              <span className="figure-value">{formatAirtime(tally?.airtime ?? 0)}</span>
            </div>
          </div>
          <Figure label="Packs">{tally?.packs ?? 0}</Figure>
          <Figure label="Clean packs">{since}</Figure>
        </div>
        <div className="muted" style={{fontSize: '0.8125rem'}}>
          {tally ? `Last flown ${ago(tally.last)}` : 'Not flown yet'}
        </div>
      </div>
    </Link>
  );
}

const GEAR_ICONS = {radio: Gamepad2, charger: Plug, simulator: Monitor, other: Cable};

/** Model codes in a name ("TX16S", "AG01"): notes that mention one belong with the gear. */
const codes = (text: string) =>
  text.match(/\b[A-Z]*\d+[A-Z\d]*\b|\b[A-Z]{2,}\d*\b/g)?.filter(code => /\d/.test(code)) ?? [];

function Gear() {
  const {doc} = useStore();
  const {open} = useOverlay();
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Radio and gear · {doc.gear.length}</h2>
        <button className="button small" onClick={() => open(<GearForm />)}>
          <Plus size={14} /> Add gear
        </button>
      </div>
      {doc.gear.length ? (
        <div className="grid grid-auto">
          {[...doc.gear]
            // The latest bought first; gear with no date last, by name.
            .sort(
              (left, right) =>
                (right.since ?? '').localeCompare(left.since ?? '') || left.name.localeCompare(right.name),
            )
            .map(item => {
              const Icon = GEAR_ICONS[item.category] ?? Cable;
              const keys = codes(`${item.name} ${item.details ?? ''}`);
              const related = doc.tips.filter(tip => keys.some(key => `${tip.title}\n${tip.body}`.includes(key)));
              return (
                <button
                  key={item.id}
                  className={`panel gear-card ${item.gone ? 'gone' : ''}`}
                  onClick={() => open(<GearForm gear={item} />)}
                >
                  {item.photo ? (
                    <span className="gear-photo">
                      <HeliPhoto url={item.photo} alt={item.name} />
                    </span>
                  ) : (
                    <span className="gear-icon">
                      <Icon size={22} />
                    </span>
                  )}
                  <span className="stack" style={{gap: 6}}>
                    <span className="heli-name" style={{fontSize: '1.0625rem'}}>
                      {item.name}
                    </span>
                    {item.gone && <Stamp status={item.gone} />}
                    {item.details && <span className="muted">{item.details}</span>}
                    {(item.since || item.price !== undefined) && (
                      <span className="chips">
                        {item.since && (
                          <span className="pill label">
                            Since {formatDay(item.since, {weekday: false, year: true})}
                          </span>
                        )}
                        {item.price !== undefined && <span className="pill label">{formatPrice(item.price)}</span>}
                      </span>
                    )}
                    {item.notes && <span className="caption">{item.notes}</span>}
                    {related.length > 0 && (
                      <span className="chips">
                        {related.map(tip => (
                          <Link
                            key={tip.id}
                            to="/hangar/notes"
                            className="chip"
                            onClick={event => event.stopPropagation()}
                          >
                            📒 {tip.title}
                          </Link>
                        ))}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
        </div>
      ) : (
        <div className="panel">
          <Empty emoji="🎮">Your radio, charger or simulator.</Empty>
        </div>
      )}
    </>
  );
}

function Fleet() {
  const {doc} = useStore();
  const {open} = useOverlay();
  const color = useSeriesColor();
  const tallies = useMemo(
    () => new Map(groupBy(doc.sorties, sortie => sortie.heliId).map(group => [group.key, group])),
    [doc.sorties],
  );
  const byLast = (left: Heli, right: Heli) =>
    (tallies.get(right.id)?.last ?? right.createdAt).localeCompare(tallies.get(left.id)?.last ?? left.createdAt);
  const flying = doc.helis.filter(heli => heli.status === 'active' || heli.status === 'grounded').sort(byLast);
  const gone = doc.helis.filter(heli => heli.status !== 'active' && heli.status !== 'grounded').sort(byLast);
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Flight line · {flying.length}</h2>
        <button className="button small solid" onClick={() => open(<HeliForm />)}>
          <Plus size={14} /> Add a heli
        </button>
      </div>
      {flying.length ? (
        <div className="grid grid-auto">
          {flying.map(heli => (
            <HeliCard key={heli.id} heli={heli} tally={tallies.get(heli.id)} wide={flying.length === 1} />
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty>No heli flying. Add one, or set one back to flying.</Empty>
        </div>
      )}

      {gone.length > 0 && (
        <>
          <h2 className="section-title section-head">Left the hangar · {gone.length}</h2>
          <div className="list">
            {gone.map(heli => {
              const tally = tallies.get(heli.id);
              return (
                <Link
                  key={heli.id}
                  to={`/helis/${heli.id}`}
                  className="gone-row"
                  style={{['--hue' as string]: color(heli.color)}}
                >
                  <span className="gone-thumb">{heli.photo ? <HeliPhoto url={heli.photo} /> : '🚁'}</span>
                  <span className="row-main">
                    <span className="row-title">
                      <span className="name">{heli.name}</span>
                    </span>
                    <span className="row-sub" style={{display: 'block'}}>
                      {[heli.maker, heli.model].filter(Boolean).join(' ')}
                      {tally &&
                        ` · ${formatDay(tally.first, {weekday: false, year: true})} to ${formatDay(tally.last, {weekday: false, year: true})}`}
                    </span>
                  </span>
                  <span className="figure-value" style={{fontSize: '0.9375rem'}}>
                    {formatAirtime(tally?.airtime ?? 0)}
                  </span>
                  <Stamp status={heli.status} />
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Spares() {
  const {doc, heli, put} = useStore();
  const {open} = useOverlay();
  const rows = useMemo(
    () =>
      doc.spares
        .map(spare => {
          const stock = spareStock(spare, doc.sorties);
          return {spare, stock, runway: spareRunway(spare, doc.sorties, stock, today())};
        })
        .sort(
          (left, right) =>
            (heli(left.spare.heliId)?.name ?? '').localeCompare(heli(right.spare.heliId)?.name ?? '') ||
            left.spare.name.localeCompare(right.spare.name),
        ),
    [doc.spares, doc.sorties, heli],
  );
  // A group a heli, in the order the rows have them, the parts that fit any heli last.
  const groups = useMemo(() => {
    const byHeli = new Map<string, typeof rows>();
    for (const row of rows) byHeli.set(row.spare.heliId ?? '', [...(byHeli.get(row.spare.heliId ?? '') ?? []), row]);
    return [...byHeli.entries()]
      .sort(([left], [right]) => Number(!left) - Number(!right))
      .map(([heliId, parts]) => ({heliId, parts}));
  }, [rows]);
  // Below its minimum, or not enough for the next weeks at the rate it breaks and you fly.
  const toBuy = rows.filter(({runway}) => runway.buy > 0);
  const cost = toBuy.reduce((sum, {spare, runway}) => sum + (spare.price ?? 0) * runway.buy, 0);
  // Parts that broke more than once and are not stocked: worth keeping a few.
  const stocked = new Set(doc.spares.map(spare => partKey(spare.name)));
  const ideas = brokenRanking(doc.sorties.filter(sortie => heli(sortie.heliId)?.status === 'active'))
    .filter(part => part.qty > 1 && !stocked.has(part.key))
    .slice(0, 6);
  const adjust = (spareId: string, stock: number, change: number) => {
    const spare = doc.spares.find(one => one.id === spareId);
    if (spare) put('spares', {...spare, count: Math.max(0, stock + change), countedAt: now()});
  };

  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Spare parts · {rows.length}</h2>
        <button className="button small solid" onClick={() => open(<SpareForm />)}>
          <Plus size={14} /> Add a part
        </button>
      </div>
      {toBuy.length > 0 && (
        <div className="banner shopping">
          <span>
            <ShoppingCart size={15} /> <b>{plural(toBuy.length, 'part')} to buy</b>
            {cost > 0 && <span className="muted"> · about {formatPrice(cost)}</span>}
          </span>
          <ul className="shopping-list">
            {toBuy.map(({spare, runway}) => (
              <li key={spare.id}>
                {runway.buy} × {spare.name}
                {spare.heliId && <span className="muted"> · {heli(spare.heliId)?.name}</span>}
                {spare.price ? <span className="muted"> · {formatPrice(spare.price * runway.buy)}</span> : null}
              </li>
            ))}
          </ul>
          <small className="muted">
            Enough for its minimum and {RUNWAY_WEEKS} weeks at the rate it breaks, flying as much as the last 8 weeks.
          </small>
        </div>
      )}
      {rows.length ? (
        groups.map(group => (
          <section key={group.heliId || 'any'} className="spare-group">
            <h3 className="spare-group-title">
              {group.heliId ? (
                <Link to={`/helis/${group.heliId}`} className="spare-group-heli">
                  <HeliName heli={heli(group.heliId)} />
                </Link>
              ) : (
                'Any heli'
              )}
              <span className="muted">· {group.parts.length}</span>
            </h3>
            <div className="list">
              {group.parts.map(({spare, stock, runway}) => (
                <div key={spare.id} className="list-row">
                  <span className="spare-photo">
                    {spare.photo ? <HeliPhoto url={spare.photo} alt={spare.name} /> : <Wrench size={18} />}
                  </span>
                  <div className="row-main">
                    <div className="row-title">
                      <span className="name">{spare.name}</span>
                      {spare.url && (
                        <a href={spare.url} target="_blank" rel="noreferrer" className="muted" aria-label="Shop">
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                    <div className="row-sub">
                      keep {spare.min}
                      {spare.price ? ` · ${formatPrice(spare.price)} each` : ''}
                      {runway.weeks !== null && (
                        <span
                          className={runway.weeks < RUNWAY_WEEKS ? 'runway short' : 'runway'}
                          title={`Broken ${Math.round(runway.perPack * 100) / 100} a pack, ${Math.round(runway.packsPerWeek * 10) / 10} packs a week`}
                        >
                          {' '}
                          · {runwayText(runway.weeks)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`pill ${stock <= 0 ? 'critical' : stock < spare.min ? 'caution' : 'good'}`}>
                    {Math.max(0, stock)} in stock
                  </span>
                  <div className="toolbar" style={{flexWrap: 'nowrap'}}>
                    <button
                      className="icon-button"
                      aria-label={`One less ${spare.name}`}
                      onClick={() => adjust(spare.id, stock, -1)}
                    >
                      <Minus size={15} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`One more ${spare.name}`}
                      onClick={() => adjust(spare.id, stock, 1)}
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Edit ${spare.name}`}
                      onClick={() => open(<SpareForm spare={spare} />)}
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      ) : (
        <div className="panel">
          <Empty emoji="🧰">
            No spares yet. Add the parts you keep: each broken part you log comes off their stock.
          </Empty>
        </div>
      )}
      {ideas.length > 0 && (
        <Card title="Worth keeping in stock" sub="Parts that broke more than once on helis still flying">
          <div className="chips">
            {ideas.map(part => (
              <button
                key={part.key}
                className="chip"
                onClick={() =>
                  open(<SpareForm name={part.name} heliId={part.heliIds.length === 1 ? part.heliIds[0] : undefined} />)
                }
              >
                <Plus size={13} /> {part.name} <span className="muted">× {part.qty}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

/**
 * Packs in a fixed order (the store hands them back in any order): those of the helis still flying first, then the
 * others, the ones with no pack left holding a charge last; bigger packs first, then by name.
 */
function packOrder(helis: Heli[]) {
  const flying = new Set(helis.filter(one => one.status === 'active' || one.status === 'grounded').map(one => one.id));
  const rank = (battery: Battery) =>
    battery.packs.length > 0 && !livePacks(battery).length ? 2 : battery.heliIds.some(id => flying.has(id)) ? 0 : 1;
  return (left: Battery, right: Battery) =>
    rank(left) - rank(right) ||
    right.capacity - left.capacity ||
    left.name.localeCompare(right.name) ||
    left.id.localeCompare(right.id);
}

function Batteries() {
  const {doc, heli} = useStore();
  const {open} = useOverlay();
  const batteries = useMemo(() => [...doc.batteries].sort(packOrder(doc.helis)), [doc.batteries, doc.helis]);
  // Packs flown of each kind: by their buttons in the logs, else shared out (kindFlights).
  const flights = useMemo(() => kindFlights(doc.sorties, doc.batteries), [doc.sorties, doc.batteries]);
  // The kinds with a pack still holding a charge (or none counted yet); those whose every pack died, apart.
  const live = batteries.filter(battery => !battery.packs.length || livePacks(battery).length > 0);
  const dead = batteries.filter(battery => battery.packs.length > 0 && !livePacks(battery).length);
  const card = (battery: (typeof batteries)[number]) => {
    const cycles = battery.packs.length ? (flights.get(battery.id) ?? 0) / battery.packs.length : 0;
    const deadCount = battery.packs.length - livePacks(battery).length;
    const onButtons = livePacks(battery).filter(pack => pack.button);
    return (
      <button
        key={battery.id}
        className={`card battery-card ${livePacks(battery).length || !battery.packs.length ? '' : 'dead'}`}
        onClick={() => open(<BatteryForm battery={battery} />)}
      >
        {battery.photo ? (
          <div className="battery-photo">
            <HeliPhoto url={battery.photo} alt={battery.name} />
          </div>
        ) : (
          <div className="battery-icon">
            <BatteryCharging size={22} />
          </div>
        )}
        <div className="heli-name">{battery.name}</div>
        <div className="muted" style={{fontSize: '0.8125rem'}}>
          {battery.packs.length} × {battery.cells}S {formatNumber(battery.capacity)} mAh
          {deadCount ? <span className="battery-dead"> · {deadCount} dead</span> : null}
          {battery.bought && ` · bought ${formatDay(battery.bought, {weekday: false, year: true})}`}
        </div>
        <div className="figures" style={{marginTop: 10}}>
          <Figure label="Cycles each">≈ {formatRate(cycles)}</Figure>
          <Figure label="Charge at 1C">{formatNumber(battery.capacity / 1000, 1)} A</Figure>
          <Figure label="Pack">{formatNumber(battery.cells * 3.7, 1)} V</Figure>
        </div>
        <div className="chips" style={{marginTop: 10}}>
          {onButtons.length ? (
            <span className="pill label">{onButtons.map(pack => `#${pack.number} on ${pack.button}`).join(' · ')}</span>
          ) : null}
          {battery.heliIds.map(id => (
            <span key={id} className="pill">
              <HeliDot heli={heli(id)} /> {heli(id)?.name}
            </span>
          ))}
        </div>
      </button>
    );
  };
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Packs · {live.length}</h2>
        <button className="button small solid" onClick={() => open(<BatteryForm />)}>
          <Plus size={14} /> Add packs
        </button>
      </div>
      {live.length ? (
        <div className="grid grid-auto">{live.map(card)}</div>
      ) : (
        <div className="panel">
          <Empty emoji="🔋">No packs yet. Add them to count their cycles from the packs you log.</Empty>
        </div>
      )}
      {dead.length > 0 && (
        <>
          <h2 className="section-title section-head">Dead · {dead.length}</h2>
          <div className="grid grid-auto">{dead.map(card)}</div>
        </>
      )}
      <Suspense fallback={<div className="muted">Reading the packs…</div>}>
        <PackHealthView />
      </Suspense>
    </>
  );
}

function Notes() {
  const {doc, heli} = useStore();
  const {open} = useOverlay();
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Notes · {doc.tips.length}</h2>
        <button className="button small solid" onClick={() => open(<TipForm />)}>
          <Plus size={14} /> Add a note
        </button>
      </div>
      {doc.tips.length ? (
        <div className="notes">
          {[...doc.tips]
            .sort((left, right) => left.title.localeCompare(right.title))
            .map(tip => (
              <button key={tip.id} className="card note-card" onClick={() => open(<TipForm tip={tip} />)}>
                <div className="card-title">{tip.title}</div>
                {tip.heliId && (
                  <span className="pill" style={{alignSelf: 'flex-start'}}>
                    <HeliDot heli={heli(tip.heliId)} /> {heli(tip.heliId)?.name}
                  </span>
                )}
                <p className="prose note-body">{tip.body}</p>
              </button>
            ))}
        </div>
      ) : (
        <div className="panel">
          <Empty emoji="📒">Setups, checks, tricks: keep them here.</Empty>
        </div>
      )}
    </>
  );
}

/** The hangar: the fleet, and what keeps it flying. */
export function Hangar() {
  const {view} = useParams();
  const [params, setParams] = useSearchParams();
  const {open} = useOverlay();

  useEffect(() => {
    if (params.get('add') !== '1') return;
    setParams({}, {replace: true});
    open(<HeliForm />);
  }, [params, setParams, open]);

  // A pack's details asked for from elsewhere (a sortie's pack): its battery's sheet open over the batteries.
  const {doc} = useStore();
  const asked = params.get('battery');
  const battery = asked ? doc.batteries.find(one => one.id === asked) : undefined;
  useEffect(() => {
    if (!asked || !battery) return;
    setParams({}, {replace: true});
    open(<BatteryForm battery={battery} />);
  }, [asked, battery, setParams, open]);

  return (
    <div className="page">
      <PageHeader title="Hangar" menuNamed sub="The helis, their gear, and what keeps them flying" />
      <VisitorBanner />
      <nav className="segmented" aria-label="Hangar">
        {VIEWS.map(item => (
          <Link key={item.to} to={item.to} aria-current={item.view === view ? 'page' : undefined} replace>
            {item.label}
          </Link>
        ))}
      </nav>
      {view === 'spares' && SHOW_SPARES ? (
        <Spares />
      ) : view === 'batteries' || view === 'health' ? (
        <Batteries />
      ) : view === 'gear' ? (
        <Gear />
      ) : view === 'notes' ? (
        <Notes />
      ) : (
        <Fleet />
      )}
    </div>
  );
}
