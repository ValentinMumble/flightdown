import {useMemo, useRef, useState} from 'react';
import {Link, useParams} from 'react-router';
import {ChevronRight, ExternalLink, FileUp, MapPin, Pencil, Wrench} from 'lucide-react';
import type {TurnWay} from '../types';
import {useStore} from '../data/store';
import {Card, Empty, PageHeader, spotLabel, useOverlay} from '../components/ui';
import {SortieQuickFacts} from '../components/SortieQuickFacts';
import {InvertedMark, Panel} from '../components/instruments';
import {Figure} from '../components/readings';
import {SortieForm} from '../components/forms/SortieForm';
import {SpotForm} from '../components/forms/SpotForm';
import {MiniMap} from '../components/MiniMap';
import {SortiePhotos} from '../components/SortiePhotos';
import {HeliPhoto} from '../components/HeliPhoto';
import {PackCharge} from '../components/PackCharge';
import {CrashCauses} from '../components/CrashCauses';
import {usePhone} from '../components/usePhone';
import {TelemetryPacks} from '../components/TelemetryPacks';
import {InvertedRing, PackRows, packTimes} from '../components/PackTimes';
import {daysBetween, formatDay, formatTimer, plural, today} from '../model/format';
import {airtime, loggedTimes, sessionLength, sortSorties} from '../model/stats';
import {readTelemetry} from '../model/telemetry';
import {addFlips, describeFlips, packOf} from '../model/insights';
import {packDebrief} from '../model/cockpit';
import {packRecords} from '../model/packs';
import {withCrashTimes} from '../model/crashes';
import {parseCsv} from '../model/csv';
import {hasLocation} from '../model/geo';
import {weatherEmoji, weatherNote} from '../model/pastWeather';

/** "Photo", "Video", "Map" or the site's name, for a link. */
function linkLabel(url: string) {
  if (/youtu\.?be|vimeo/.test(url)) return 'Video';
  if (/photos\.google|photos\.app\.goo|icloud\.com\/photos|flickr/.test(url)) return 'Photo';
  if (/maps|goo\.gl\/maps/.test(url)) return 'Map';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Link';
  }
}

/** A sortie's notes: a paragraph a line, the lines starting "- " a list. */
function SortieNotes({text}: {text: string}) {
  const blocks: {list: boolean; lines: string[]}[] = [];
  for (const line of text.split('\n').map(one => one.trim())) {
    if (!line) continue;
    const item = line.startsWith('- ');
    const last = blocks[blocks.length - 1];
    if (item && last?.list) last.lines.push(line.slice(2));
    else blocks.push({list: item, lines: [item ? line.slice(2) : line]});
  }
  return (
    <div className="prose sortie-notes">
      {blocks.map((block, index) =>
        block.list ? (
          <ul key={index}>
            {block.lines.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>{block.lines[0]}</p>
        ),
      )}
    </div>
  );
}

export function SortiePage() {
  const {id} = useParams();
  // The pack chosen in the telemetry, whose volts and charge are typed in: another sortie starts at its first.
  const [picked, setPicked] = useState<{sortie?: string; pack: number}>({pack: 0});
  const chosen = picked.sortie === id ? picked.pack : 0;
  const choose = (pack: number) => setPicked({sortie: id, pack});
  const {doc, heli, spot, patch, saveSeries} = useStore();
  const {open, toast} = useOverlay();
  const phone = usePhone();
  const fileInput = useRef<HTMLInputElement>(null);
  const sortie = doc.sorties.find(one => one.id === id);
  const neighbours = useMemo(() => {
    const sorted = sortSorties(doc.sorties);
    const index = sorted.findIndex(one => one.id === id);
    const sameHeli = sorted.filter(one => one.heliId === sortie?.heliId);
    return {
      previous: index > 0 ? sorted[index - 1] : undefined,
      next: index >= 0 && index < sorted.length - 1 ? sorted[index + 1] : undefined,
      number: sameHeli.findIndex(one => one.id === id) + 1,
      ofHeli: sameHeli.length,
    };
  }, [doc.sorties, id, sortie?.heliId]);

  if (!sortie) {
    return (
      <div className="page">
        <PageHeader title="Sortie" back="/sorties" />
        <div className="panel">
          <Empty emoji="🤷">This sortie is not in the log.</Empty>
        </div>
      </div>
    );
  }

  const one = heli(sortie.heliId);
  // Today's and yesterday's sorties say so, as their strip does, the date under it.
  const days = daysBetween(sortie.date, today());
  const near = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : null;
  const place = spot(sortie.spotId);
  const pack = packOf(one, doc.batteries);
  const logged = sortie ? loggedTimes(sortie) !== null : false;
  // Its whole flips and rolls, every log's added up, how often they came, and each pack's.
  const flipCounts = sortie.telemetry.reduce<Partial<Record<TurnWay, number>>>(
    (sum, log) => addFlips(sum, log.flips),
    {},
  );
  const flips = describeFlips(flipCounts);
  const flipTotal = Object.values(flipCounts).reduce((sum: number, count) => sum + (count ?? 0), 0);
  const flown = packTimes(sortie, doc.batteries);
  // What each pack's log says of it, by its place in the sortie (a pack with nothing measured has none).
  const debrief = packDebrief(sortie, doc.batteries, packRecords(doc.sorties, doc.batteries));
  const packNotes = flown.map((_, index) => debrief.find(one => one.index === index)?.notes);
  const inverted = sortie.telemetry.reduce((sum, log) => sum + (log.inverted ?? 0), 0);
  // Every size of pack this heli flies, to pick from in a replay.
  const packs = [
    ...new Set(
      doc.batteries.filter(battery => battery.heliIds.includes(sortie.heliId)).map(battery => battery.capacity),
    ),
  ];

  const addLogs = async (files: FileList | null) => {
    if (!files?.length) return;
    let added = 0;
    const logs = [...sortie.telemetry];
    for (const file of Array.from(files)) {
      const read = readTelemetry(parseCsv(await file.text()), file.name);
      if (!read) continue;
      saveSeries(read.series);
      logs.push(read.log);
      added += 1;
    }
    if (added) patch('sorties', sortie.id, {telemetry: logs});
    toast(added ? `${plural(added, 'log')} added` : 'No EdgeTX log found in that file');
  };

  const removeLog = (logId: string) => {
    if (!window.confirm('Remove this log from the sortie?')) return;
    patch('sorties', sortie.id, {telemetry: sortie.telemetry.filter(log => log.id !== logId)});
  };

  // Typed in once home: in the telemetry on a wide screen, a card before it on a phone, so it is not under the charts.
  const charge = sortie.telemetry.length > 0 && (
    <PackCharge sortie={sortie} usualCells={pack?.cells} chosen={chosen} onChoose={phone ? choose : undefined} />
  );
  // What the radio logged: first on the page when there is a log (last on a phone, the longest), else last, to add one.
  const telemetry = (
    <Card
      className="span-12 at-4"
      title="Telemetry"
      sub={sortie.telemetry.length ? undefined : 'Add the EdgeTX logs from your radio (LOGS folder on its SD card)'}
      action={
        <>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            multiple
            hidden
            onChange={event => {
              void addLogs(event.target.files);
              event.target.value = '';
            }}
          />
          <button className="button small" onClick={() => fileInput.current?.click()}>
            <FileUp size={14} /> Add a log
          </button>
        </>
      }
    >
      <TelemetryPacks
        charge={!phone && charge}
        logs={sortie.telemetry}
        packCount={sortie.packs}
        heliId={sortie.heliId}
        crashTimes={sortie.crashTimes ?? []}
        onCrashTimes={times => patch('sorties', sortie.id, withCrashTimes(sortie, times))}
        pack={pack}
        packs={packs}
        onRemove={removeLog}
        chosen={chosen}
        onChoose={choose}
      />
    </Card>
  );

  return (
    <div className="page">
      <PageHeader
        title={<span className="name">{one?.name ?? 'Sortie'}</span>}
        back="/sorties"
        actions={
          <button className="button" onClick={() => open(<SortieForm sortie={sortie} />)}>
            <Pencil size={15} /> Edit
          </button>
        }
      />

      <div className="sortie-head">
        {/* The heli flown, its photo in a well: on to its page. */}
        <Link to={`/helis/${sortie.heliId}`} className="sortie-heli" aria-label={`${one?.name ?? 'The heli'}'s page`}>
          <span className="sortie-heli-photo">{one?.photo ? <HeliPhoto url={one.photo} /> : '🚁'}</span>
        </Link>
        <div className="sortie-when">
          <b>
            {near && `${near}, `}
            {formatDay(sortie.date, {year: true})}
          </b>
          <span>
            {place ? spotLabel(place) : 'Somewhere'}
            {sortie.indoor && ', indoors'}
            {neighbours.ofHeli > 0 && `, sortie ${neighbours.number} of ${neighbours.ofHeli} on this heli`}
          </span>
          {sortie.weather && !sortie.indoor && (
            <span title={`At the spot from ${sortie.weather.from}:00 to ${sortie.weather.to + 1}:00, by Open-Meteo`}>
              <span aria-hidden>{weatherEmoji(sortie.weather)}</span> wind {Math.round(sortie.weather.wind)} km/h,{' '}
              {weatherNote(sortie.weather)}
            </span>
          )}
        </div>
        <div className="figures">
          <Figure label="Packs">{sortie.packs}</Figure>
          {/* From its logs, to the second; else its packs times its timer. */}
          <Figure label="In the air">{formatTimer(airtime(sortie))}</Figure>
          {!logged && <Figure label="Pack timer">{formatTimer(sortie.timer)}</Figure>}
          {sessionLength(sortie) !== null && (
            <Figure
              label="Session"
              title="From the first log's start to the last one's end, the time between packs included, breaks of an hour or more left out"
            >
              {formatTimer(sessionLength(sortie) ?? 0)}
            </Figure>
          )}
          {inverted > 0 && (
            <Figure
              label={
                <span className="figure-picto">
                  <InvertedMark size={13} /> Inverted
                </span>
              }
            >
              {formatTimer(inverted)}
            </Figure>
          )}
        </div>
        {/* The crashes, the spot and indoors, one tap each, saved at once. */}
        <SortieQuickFacts sortie={sortie} />
      </div>

      <div className="bento">
        {sortie.telemetry.length > 0 && telemetry}

        {phone && charge && (
          <Card title="Volts and charge" className="span-12 at-2">
            {charge}
          </Card>
        )}

        <Panel label="Debrief" className="span-7 at-1">
          <div className="stack" style={{gap: 16}}>
            {/* Its packs as their logs flew them, and the share upside down. */}
            {logged && (
              <div className="debrief-packs">
                <PackRows packs={flown} notes={packNotes} />
                {inverted > 0 && <InvertedRing inverted={inverted} air={airtime(sortie)} />}
                {flips && (
                  <div className="debrief-flips">
                    <p>
                      {flips}
                      <span className="muted">
                        {' '}
                        · {flipTotal} in {formatTimer(airtime(sortie))} of flight, one every{' '}
                        {Math.round(airtime(sortie) / flipTotal)} s
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}
            <CrashCauses sortie={sortie} />
            {sortie.skills.length > 0 && (
              <div className="chips">
                {sortie.skills.map(skill => (
                  <span key={skill} className="pill label">
                    {skill}
                  </span>
                ))}
              </div>
            )}
            {sortie.notes ? <SortieNotes text={sortie.notes} /> : <p className="muted">No notes.</p>}
          </div>
        </Panel>

        <div className="span-5 stack at-3 sortie-side">
          {place &&
            (hasLocation(place) ? (
              <MiniMap spot={place} />
            ) : (
              <Card title={<span className="name">{spotLabel(place)}</span>} sub="This spot has no location yet">
                <button className="button" onClick={() => open(<SpotForm spot={place} />)}>
                  <MapPin size={15} /> Place it on the map
                </button>
              </Card>
            ))}
          <Card title="Broken parts" sub={sortie.broken.length ? undefined : 'Nothing broke'}>
            {sortie.broken.length > 0 && (
              <div className="bar-list">
                {sortie.broken.map((part, index) => (
                  <Link
                    key={`${part.part}-${index}`}
                    to={`/sorties?part=${encodeURIComponent(part.part)}`}
                    className="bar-line"
                  >
                    <span className="name">
                      <Wrench size={14} className="muted" /> {part.part}
                      {part.note && <span className="muted">· {part.note}</span>}
                    </span>
                    <span className="value">× {part.qty}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
          {sortie.links.length > 0 && (
            <Card title="Videos and links">
              <div className="chips">
                {sortie.links.map(link => (
                  <a key={link} className="chip" href={link} target="_blank" rel="noreferrer">
                    <ExternalLink size={13} /> {linkLabel(link)}
                  </a>
                ))}
              </div>
            </Card>
          )}
        </div>

        <SortiePhotos sortie={sortie} />

        {!sortie.telemetry.length && telemetry}
      </div>

      <div className="pager">
        {neighbours.previous ? (
          <Link to={`/sorties/${neighbours.previous.id}`} className="button ghost">
            ← {formatDay(neighbours.previous.date, {weekday: false})}
          </Link>
        ) : (
          <span />
        )}
        {neighbours.next && (
          <Link to={`/sorties/${neighbours.next.id}`} className="button ghost">
            {formatDay(neighbours.next.date, {weekday: false})} <ChevronRight size={14} />
          </Link>
        )}
      </div>
    </div>
  );
}
