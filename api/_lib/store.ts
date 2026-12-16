import {gunzipSync, gzipSync} from 'node:zlib';
import {Redis} from '@upstash/redis';
import {KINDS, type Doc, type Kind, type TelemetrySeries} from '../../src/types.js';
import {HttpError} from './http.js';
import {countTraffic} from './traffic.js';

/** One hash per kind of item (helis, spots, sorties, spares, batteries, tips, gear), by id. */
export const kindKey = (kind: Kind) => `flightdown:${kind}`;
/** Telemetry samples, by log id, gzipped (see packSeries): read one at a time, when a sortie opens. */
export const TELEMETRY = 'flightdown:telemetry';
/** Heli photos lifted out of their background on the Mac (`npm run cutouts`): base64 WebPs, by photo URL. */
export const CUTOUTS = 'flightdown:cutouts';
/** The link of the iCloud shared album that holds the sorties' photos. */
export const ALBUM = 'flightdown:album';
/** The album as last read from Apple, kept a while: Apple can take most of a minute to answer. */
export const ALBUM_COPY = 'flightdown:album-copy';

let client: Redis | null = null;

/** The Upstash Redis client, from the variables Vercel adds when the store is connected. */
export function redis() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new HttpError(503, 'The data store is not connected yet');
  countTraffic('flightdown', url, token);
  // Plain answers: base64, this client's default, is up to a third bigger, and the month's bandwidth is capped.
  client ??= new Redis({url, token, responseEncoding: false});
  return client;
}

export function isKind(value: unknown): value is Kind {
  return typeof value === 'string' && (KINDS as string[]).includes(value);
}

/** Items in a fixed order, a hash keeping none: by the day each came (none last), then by name. */
const byDay =
  <Item extends {name: string}>(day: (item: Item) => string | undefined) =>
  (left: Item, right: Item) =>
    (day(left) ?? '9999').localeCompare(day(right) ?? '9999') || left.name.localeCompare(right.name);

export async function readDoc(): Promise<Doc> {
  const store = redis();
  const hashes = await Promise.all(KINDS.map(kind => store.hgetall<Record<string, unknown>>(kindKey(kind))));
  const doc = Object.fromEntries(
    KINDS.map((kind, index) => [kind, Object.values(hashes[index] ?? {})]),
  ) as unknown as Doc;
  doc.helis.sort(byDay(heli => heli.acquired));
  doc.batteries.sort(byDay(battery => battery.bought));
  return doc;
}

/** Writes items by id, in chunks: Upstash caps the size of one request. */
async function writeItems(kind: Kind, items: {id: string}[]) {
  const store = redis();
  for (let start = 0; start < items.length; start += 200) {
    const chunk = items.slice(start, start + 200);
    await store.hset(kindKey(kind), Object.fromEntries(chunk.map(item => [item.id, item])));
  }
}

export async function putItem(kind: Kind, item: {id: string}) {
  await redis().hset(kindKey(kind), {[item.id]: item});
}

export async function readItem(kind: Kind, id: string) {
  return redis().hget<{id: string}>(kindKey(kind), id);
}

export async function deleteItem(kind: Kind, id: string) {
  await redis().hdel(kindKey(kind), id);
}

/** Replaces the whole log, telemetry included: `npm run seed` only. */
export async function replaceDoc(doc: Doc, series: TelemetrySeries[]) {
  const store = redis();
  await store.del(...KINDS.map(kindKey), TELEMETRY);
  for (const kind of KINDS) if (doc[kind].length) await writeItems(kind, doc[kind]);
  for (const one of series) await putSeries(one);
}

/** The mark before a zipped log; logs kept before zipping are plain JSON. */
const ZIPPED = 'gz:';

/** A log as kept in Redis: its JSON gzipped, in base64. Samples repeat a lot, so it is about 7 times smaller. */
export const packSeries = (series: TelemetrySeries) => ZIPPED + gzipSync(JSON.stringify(series)).toString('base64');

/** A log as read from Redis: zipped, or a plain one from before zipping (which Upstash hands back already parsed). */
export function unpackSeries(kept: unknown): TelemetrySeries | null {
  if (typeof kept === 'string' && kept.startsWith(ZIPPED)) {
    return JSON.parse(gunzipSync(Buffer.from(kept.slice(ZIPPED.length), 'base64')).toString('utf8'));
  }
  return (kept as TelemetrySeries | null) ?? null;
}

export async function putSeries(series: TelemetrySeries) {
  await redis().hset(TELEMETRY, {[series.id]: packSeries(series)});
}

export async function readSeries(id: string) {
  return unpackSeries(await redis().hget<unknown>(TELEMETRY, id));
}

export async function readCutout(photo: string) {
  return redis().hget<string>(CUTOUTS, photo);
}

export async function readAlbumLink() {
  return redis().get<string>(ALBUM);
}

export async function putAlbumLink(link: string | null) {
  if (link) await redis().set(ALBUM, link);
  else await redis().del(ALBUM);
  await redis().del(ALBUM_COPY);
}

export async function readAlbumCopy<Album>() {
  return redis().get<{at: number; album: Album}>(ALBUM_COPY);
}

export async function putAlbumCopy(album: unknown) {
  await redis().set(ALBUM_COPY, {at: Date.now(), album});
}
