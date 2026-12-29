import {beforeEach, expect, it, vi} from 'vitest';

const IN_LOG = 'https://shop.example/heli';
let type = 'image/jpeg';
let reads = 0;

vi.mock('../_lib/store.js', () => ({
  kindKey: (kind: string) => kind,
  readCutout: async () => null,
  redis: () => ({
    hvals: async (kind: string) => {
      reads += 1;
      return kind === 'helis' ? [{photo: IN_LOG}] : [];
    },
  }),
}));

beforeEach(() => {
  vi.resetModules();
  reads = 0;
  vi.stubGlobal('fetch', async () => new Response('picture', {headers: {'content-type': type}}));
});

const ask = async (source: string) => {
  const {GET} = await import('../photo.js');
  return GET(new Request(`https://flightdown.test/api/photo?url=${encodeURIComponent(source)}`));
};

it('serves plain pictures of the log, never one that can hold a script', async () => {
  for (const [given, status] of [
    ['image/jpeg', 200],
    ['image/webp', 200],
    ['image/svg+xml', 502],
    ['text/html', 502],
  ] as const) {
    type = given;
    expect((await ask(IN_LOG)).status, given).toBe(status);
  }
});

it('does not read the log again for every photo that is not in it', async () => {
  for (const name of ['a', 'b', 'c']) expect((await ask(`https://evil.example/${name}`)).status).toBe(404);
  expect(reads).toBe(4);
});
