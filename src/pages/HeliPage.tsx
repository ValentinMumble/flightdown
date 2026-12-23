import {useMemo} from 'react';
import {Link, useParams} from 'react-router';
import {ChevronRight, Pencil, Plus} from 'lucide-react';
import {useStore} from '../data/store';
import {Empty, PageHeader, useOverlay} from '../components/ui';
import {Figure} from '../components/readings';
import {FlightStrip} from '../components/SortieRow';
import {MinuteMeter, Panel, Stamp} from '../components/instruments';
import {HeliForm} from '../components/forms/HeliForm';
import {SpareForm} from '../components/forms/SpareForm';
import {AirtimeChart} from '../components/charts/AirtimeChart';
import {DamageMap} from '../components/charts/DamageMap';
import {useSeriesColor} from '../components/colors';
import {formatAirtime, formatDay, formatPrice, formatRate, formatTimer, heliSpecs, plural} from '../model/format';
import {daysSinceCrash, monthly, packsSinceCrash, sortSorties, totals} from '../model/stats';
import {SHOW_SPARES, spareStock} from '../model/parts';
import {partTimes} from '../model/cockpit';
import {HeliPhoto} from '../components/HeliPhoto';
import {PersonalBests} from '../components/PersonalBests';
import {PhoneFold} from '../components/PhoneFold';
import {usePhone} from '../components/usePhone';

/** A part's time since it last broke, as a bar towards how long it lasts there. */
function PartTimeLine({part}: {part: ReturnType<typeof partTimes>[number]}) {
  const share = part.every ? part.since / part.every : 0;
  return (
    <div className="part-time">
      <div className="bar-line">
        <span className="name">{part.name}</span>
        <span className="value">{formatAirtime(part.since)}</span>
      </div>
      <div className="bar-track">
        <div
          className="bar-fill"
          style={{
            width: `${Math.min(100, share * 100)}%`,
            background: share >= 1 ? 'var(--caution)' : 'var(--bar)',
          }}
        />
      </div>
      <div className="muted part-time-note">
        {plural(part.packsSince, 'pack')} since {formatDay(part.last, {weekday: false, year: true})} · lasts ~
        {formatAirtime(part.every)} · broke {part.breaks}×
      </div>
    </div>
  );
}

/** One heli: its data plate, its months, where it breaks, its spares, its setup and its sorties. */
export function HeliPage() {
  const {id} = useParams();
  const {doc, heli: findHeli} = useStore();
  const {open} = useOverlay();
  const phone = usePhone();
  const color = useSeriesColor();
  const heli = findHeli(id);
  const sorties = useMemo(() => sortSorties(doc.sorties.filter(sortie => sortie.heliId === id)), [doc.sorties, id]);
  const all = useMemo(() => totals(sorties), [sorties]);
  const months = useMemo(() => monthly(sorties), [sorties]);
  const spares = doc.spares.filter(spare => spare.heliId === id || !spare.heliId);
  // Each part's time since it last broke here, the most due first.
  const parts = useMemo(() => (id ? partTimes(doc.sorties, id) : []), [doc.sorties, id]);
  const tips = doc.tips.filter(tip => tip.heliId === id);

  if (!heli) {
    return (
      <div className="page">
        <PageHeader title="Heli" back="/hangar" />
        <div className="panel">
          <Empty emoji="🤷">This heli is not in the hangar.</Empty>
        </div>
      </div>
    );
  }

  const first = sorties[0];
  const last = sorties[sorties.length - 1];

  return (
    <div className="page">
      <PageHeader
        title={<span className="name">{heli.name}</span>}
        back="/hangar"
        actions={
          <button className="button" onClick={() => open(<HeliForm heli={heli} />)}>
            <Pencil size={15} /> Edit
          </button>
        }
      />

      <section className="panel data-plate" style={{['--hue' as string]: color(heli.color)}}>
        <div className="data-plate-photo">{heli.photo ? <HeliPhoto url={heli.photo} alt={heli.name} /> : '🚁'}</div>
        <div className="data-plate-info">
          <div>
            <div className="heli-model">
              {[heli.maker, heli.model].filter(Boolean).join(' ') || 'Maker and model not set'}
            </div>
            {heliSpecs(heli) && <div className="heli-specs">{heliSpecs(heli)}</div>}
          </div>
          <Stamp status={heli.status} />
          {(heli.acquired || heli.price !== undefined) && (
            <div className="chips">
              {heli.acquired && (
                <span className="pill label">Bought {formatDay(heli.acquired, {weekday: false, year: true})}</span>
              )}
              {heli.price !== undefined && <span className="pill label">{formatPrice(heli.price)}</span>}
            </div>
          )}
          {/* The heli's counter, its time in words under it, as the Cockpit's. */}
          <div className="airtime-count">
            <div className="figure-label">Minutes in the air</div>
            <MinuteMeter seconds={all.airtime} />
            <div className="caption">{formatAirtime(all.airtime, true)}</div>
          </div>
          <div className="figures">
            <Figure label="Sorties">{all.sorties}</Figure>
            <Figure label="Packs">{all.packs}</Figure>
            <Figure label="Crashes">{all.crashes}</Figure>
            <Figure label="Packs / crash">{formatRate(all.packsPerCrash)}</Figure>
            <Figure label="Time / crash">{all.timePerCrash === null ? '–' : formatAirtime(all.timePerCrash)}</Figure>
            <Figure label="Clean packs">{packsSinceCrash(sorties)}</Figure>
            <Figure label="Days since a crash">{daysSinceCrash(sorties) ?? '–'}</Figure>
            <Figure label="Pack time">{heli.timer ? formatTimer(heli.timer) : '–'}</Figure>
          </div>
          <div className="caption">
            {first
              ? `Flown from ${formatDay(first.date, {weekday: false, year: true})} to ${formatDay(last.date, {weekday: false, year: true})}`
              : 'Not flown yet'}
            {heli.battery ? ` · ${heli.battery} packs` : ''}
          </div>
        </div>
      </section>

      <div className="bento">
        <Panel
          label="Personal bests"
          note="On this heli, from its sorties and their logs"
          className="span-12 at-6"
          fold="heli-bests"
        >
          <PersonalBests sorties={sorties} />
        </Panel>

        <Panel label="Where it breaks" note="Parts replaced on this heli" className="span-7 at-4" fold="heli-breaks">
          <DamageMap sorties={sorties} />
        </Panel>

        <Panel
          label="Part times"
          note="Since each part last broke, against how long it lasts here"
          className="span-5 at-2"
        >
          {parts.length ? (
            <div className="part-times">
              {parts.slice(0, phone ? 4 : 8).map(part => (
                <PartTimeLine key={part.key} part={part} />
              ))}
              {phone && parts.length > 4 && (
                <PhoneFold name="heli-parts" summary={`${plural(parts.slice(4, 8).length, 'part')} further off`}>
                  <div className="part-times">
                    {parts.slice(4, 8).map(part => (
                      <PartTimeLine key={part.key} part={part} />
                    ))}
                  </div>
                </PhoneFold>
              )}
            </div>
          ) : (
            <Empty emoji="🛠️">Nothing broke on it yet.</Empty>
          )}
        </Panel>

        {SHOW_SPARES && (
          <Panel
            label="Spares"
            className="span-5 at-3"
            fold="heli-spares"
            action={
              <button className="button small" onClick={() => open(<SpareForm heliId={heli.id} />)}>
                <Plus size={14} /> Add
              </button>
            }
          >
            {spares.length ? (
              <div className="bar-list">
                {spares.map(spare => {
                  const stock = spareStock(spare, doc.sorties);
                  return (
                    <button
                      key={spare.id}
                      className="bar-line plain-button"
                      onClick={() => open(<SpareForm spare={spare} />)}
                    >
                      <span className="name">
                        {spare.photo && (
                          <span className="spare-photo small">
                            <HeliPhoto url={spare.photo} alt={spare.name} />
                          </span>
                        )}
                        {spare.name}
                        {!spare.heliId && <span className="muted">· any heli</span>}
                      </span>
                      <span className={`pill ${stock <= 0 ? 'critical' : stock < spare.min ? 'caution' : 'good'}`}>
                        {Math.max(0, stock)} in stock
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <Empty emoji="🧰">No spares for it.</Empty>
            )}
          </Panel>
        )}

        {months.length > 0 && (
          <Panel label="Airtime" note="Month by month" className="span-12 at-7" fold="heli-airtime">
            <AirtimeChart months={months} short />
          </Panel>
        )}

        <Panel label="Setup" className={tips.length ? 'span-6 at-8' : 'span-12 at-8'} fold="heli-setup">
          {heli.setup ? <p className="prose">{heli.setup}</p> : <p className="muted">No setup written yet.</p>}
        </Panel>

        {tips.length > 0 && (
          <Panel
            label="Notes"
            className="span-6 at-5"
            fold="heli-notes"
            action={
              <Link to="/hangar/notes" className="button small ghost">
                All <ChevronRight size={14} />
              </Link>
            }
          >
            {tips.map(tip => (
              <div key={tip.id} style={{marginBottom: 10}}>
                <b>{tip.title}</b>
                <p className="prose muted">{tip.body}</p>
              </div>
            ))}
          </Panel>
        )}

        <Panel
          label="Sorties"
          className="span-12 at-1"
          action={
            <Link to={`/sorties?heli=${heli.id}`} className="button small ghost">
              All {sorties.length} <ChevronRight size={14} />
            </Link>
          }
        >
          {sorties.length ? (
            <div className="strip-board screen">
              {[...sorties]
                .reverse()
                .slice(0, phone ? 3 : 8)
                .map(sortie => (
                  <FlightStrip key={sortie.id} sortie={sortie} />
                ))}
            </div>
          ) : (
            <Empty>No sortie on it yet.</Empty>
          )}
        </Panel>
      </div>
      <p className="muted" style={{fontSize: '0.75rem'}}>
        {plural(all.flyingDays, 'flying day')} on {heli.name}.
      </p>
    </div>
  );
}
