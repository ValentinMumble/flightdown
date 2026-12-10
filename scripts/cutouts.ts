/**
 * Lifts every photo of a heli, a radio, a pack or a spare out of its background with Apple's Vision framework, on this Mac:
 * `npm run cutouts`.
 *
 * Product photos on white are cut out in the page too, but a white canopy that meets the white paper with no edge goes
 * with it, and a shop that does not let other sites read its pictures leaves the white on. Vision sees the thing itself.
 * For each photo not lifted yet, this downloads it, runs scripts/cutout/lift.swift and keeps the cutout as a WebP
 * (cwebp, from Homebrew's webp: about 6 times smaller than Vision's PNG, transparency kept) in the Upstash Redis store
 * of .env.local (flightdown:cutouts, by photo URL), where /api/photo serves it. Cutouts kept as PNG before are turned
 * into WebPs, and cutouts of photos nothing uses any more are removed. --force lifts them all again.
 */
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {loadEnv} from 'vite';
import type {Battery, Gear, Heli, Spare} from '../src/types';

const run = promisify(execFile);

/** A PNG as a WebP of the same size: lossy colours, nearly lossless edges. */
async function toWebp(png: string) {
  const webp = `${png}.webp`;
  await run('cwebp', ['-quiet', '-q', '85', '-alpha_q', '90', png, '-o', webp]);
  return readFile(webp);
}
const force = process.argv.includes('--force');
Object.assign(process.env, {...loadEnv('development', process.cwd(), ''), ...process.env});
const {CUTOUTS, kindKey, redis} = await import('../api/_lib/store');

const store = redis();
const items = [
  ...((await store.hvals(kindKey('helis'))) as Heli[]),
  ...((await store.hvals(kindKey('gear'))) as Gear[]),
  ...((await store.hvals(kindKey('batteries'))) as Battery[]),
  ...((await store.hvals(kindKey('spares'))) as Spare[]),
];
const photos = new Map(items.filter(item => item.photo).map(item => [item.photo!, item.name]));
const lifted = new Set(await store.hkeys(CUTOUTS));

const unused = [...lifted].filter(photo => !photos.has(photo));
if (unused.length) {
  await store.hdel(CUTOUTS, ...unused);
  console.log(`Removed ${unused.length} cutouts nothing uses any more`);
}

// Each download in a folder of its own: it is only ever read as an image.
const folder = await mkdtemp(join(tmpdir(), 'flightdown-cutouts-'));
try {
  // Cutouts kept as PNG (before Dec 2026), as WebPs.
  for (const photo of lifted) {
    if (!photos.has(photo)) continue;
    const kept = await store.hget<string>(CUTOUTS, photo);
    if (!kept?.startsWith('iVBOR')) continue;
    const png = join(folder, `kept-${Date.now()}.png`);
    await writeFile(png, Buffer.from(kept, 'base64'));
    const webp = await toWebp(png);
    await store.hset(CUTOUTS, {[photo]: webp.toString('base64')});
    console.log(
      `  ~ ${photos.get(photo)}: PNG to WebP, ${Math.round((kept.length * 3) / 4000)} to ${Math.round(webp.length / 1000)} KB`,
    );
  }
  for (const [photo, name] of photos) {
    if (lifted.has(photo) && !force) {
      console.log(`  · ${name}: already lifted`);
      continue;
    }
    const answer = await fetch(photo, {headers: {'User-Agent': 'Mozilla/5.0 (Flightdown)'}});
    if (!answer.ok || !(answer.headers.get('content-type') ?? '').startsWith('image/')) {
      console.log(`  ? ${name}: the photo could not be downloaded (${answer.status})`);
      continue;
    }
    const source = join(folder, `${lifted.size}-${Date.now()}`);
    const target = `${source}.png`;
    await writeFile(source, Buffer.from(await answer.arrayBuffer()));
    try {
      const {stdout} = await run('swift', [join(import.meta.dirname, 'cutout', 'lift.swift'), source, target]);
      const webp = await toWebp(target);
      await store.hset(CUTOUTS, {[photo]: webp.toString('base64')});
      console.log(`  + ${name}: ${stdout.trim()}, ${Math.round(webp.length / 1000)} KB`);
    } catch (failure) {
      console.log(`  ? ${name}: Vision found nothing to lift (${(failure as Error).message.split('\n')[0]})`);
    }
  }
} finally {
  await rm(folder, {recursive: true, force: true});
}
console.log('Reload Flightdown to see them.');
