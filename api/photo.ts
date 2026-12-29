import type {Battery, Gear, Heli, Spare} from '../src/types.js';
import {handle, HttpError} from './_lib/http.js';
import {kindKey, readCutout, redis} from './_lib/store.js';

const MAX_BYTES = 8_000_000;
/** Plain pictures only: an SVG can hold a script, which would run here as this site's own, with your sign-in. */
const PICTURES = /^image\/(jpeg|png|webp|gif|avif)\b/i;

/** The photos set on something of the log, as last read: anyone may ask for one, and each reading is four lists. */
const FRESH = 5_000;
let photos: {at: number; known: Set<string>} | null = null;

async function isInLog(source: string) {
  if (photos?.known.has(source)) return true;
  if (photos && Date.now() - photos.at < FRESH) return false;
  const store = redis();
  const kinds = await Promise.all([
    store.hvals(kindKey('helis')) as Promise<Heli[]>,
    store.hvals(kindKey('gear')) as Promise<Gear[]>,
    store.hvals(kindKey('batteries')) as Promise<Battery[]>,
    store.hvals(kindKey('spares')) as Promise<Spare[]>,
  ]);
  photos = {at: Date.now(), known: new Set(kinds.flat().flatMap(item => (item.photo ? [item.photo] : [])))};
  return photos.known.has(source);
}

/**
 * GET /api/photo?url=...: the photo of a heli, a radio, a pack or a spare, served from this site so the page may read its pixels
 * and cut out the white background (most image hosts do not allow that across sites). Only photos set on something of
 * the log are fetched, and the CDN keeps them for a year. With &cut=1: the photo lifted out of its background on the
 * Mac, if it was.
 */
export function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const source = params.get('url') ?? '';
    if (!/^https?:\/\//.test(source)) throw new HttpError(400, 'Expected a photo URL');
    if (params.get('cut')) {
      const lifted = await readCutout(source);
      if (!lifted) throw new HttpError(404, 'This photo was not lifted yet: run npm run cutouts');
      // WebP since Dec 2026; a cutout lifted before (a PNG) until `npm run cutouts` turns it into one.
      const type = lifted.startsWith('UklGR') ? 'image/webp' : 'image/png';
      return new Response(Buffer.from(lifted, 'base64'), {
        headers: {'Content-Type': type, 'Cache-Control': 'public, max-age=86400, s-maxage=604800'},
      });
    }
    if (!(await isInLog(source))) throw new HttpError(404, 'Nothing in the log has this photo');
    const upstream = await fetch(source, {headers: {'User-Agent': 'Mozilla/5.0 (Flightdown)'}});
    const type = upstream.headers.get('content-type') ?? '';
    if (!upstream.ok || !PICTURES.test(type)) throw new HttpError(502, 'The photo could not be fetched');
    const bytes = await upstream.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES) throw new HttpError(413, 'This photo is too big');
    return new Response(bytes, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
      },
    });
  });
}
