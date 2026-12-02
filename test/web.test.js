import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { check, encodePng, findManifestLink, pageUrl } from '../src/node.js';

const icon = (size) => encodePng({ width: size, height: size, data: new Uint8Array(size * size * 4).fill(180) });
const MANIFEST = {
  name: 'Acme',
  short_name: 'Acme',
  description: 'Widgets',
  id: '/',
  start_url: '/',
  display: 'standalone',
  theme_color: '#000000',
  background_color: '#ffffff',
  icons: [
    { src: '/icons/192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/m.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  screenshots: [{ src: '/s.png', sizes: '10x10', form_factor: 'wide' }],
};

let server;
let base;
const routes = new Map();
before(async () => {
  server = createServer((req, res) => {
    const r = routes.get(req.url);
    if (!r) return res.writeHead(404, { 'content-type': 'text/html' }).end('<html>not found</html>');
    res.writeHead(200, { 'content-type': r[0] }).end(r[1]);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  routes.set('/', ['text/html', `<html><head><link href="/app.webmanifest" rel="manifest"></head></html>`]);
  routes.set('/app.webmanifest', ['application/manifest+json', JSON.stringify(MANIFEST)]);
  routes.set('/icons/192.png', ['image/png', icon(192)]);
  routes.set('/icons/512.png', ['image/png', icon(512)]);
  routes.set('/icons/m.png', ['image/png', icon(512)]);
  // A second site whose 512 icon is really 256x256 and whose maskable icon is missing.
  routes.set('/bad/', ['text/html', `<html><head><link rel='manifest' href='m.json'></head></html>`]);
  routes.set('/bad/m.json', ['text/plain', JSON.stringify({ ...MANIFEST, start_url: '/bad/', icons: [MANIFEST.icons[0], { ...MANIFEST.icons[1], src: '/bad/small.png' }, { ...MANIFEST.icons[2], src: '/bad/gone.png' }] })]);
  routes.set('/bad/small.png', ['image/png', icon(256)]);
  // A page with no link, but a manifest at a common path.
  routes.set('/nolink/', ['text/html', '<html><head></head></html>']);
});
after(() => server.close());

test('pageUrl and findManifestLink', () => {
  assert.equal(pageUrl('example.com'), 'https://example.com/');
  assert.equal(findManifestLink('<link rel="icon" href="/x"><LINK REL="Manifest" HREF="/a.json?x=1&amp;y=2">', 'https://a.com/p/'), 'https://a.com/a.json?x=1&y=2');
  assert.equal(findManifestLink('<base href="/sub/"><link rel=manifest href=m.json>', 'https://a.com/'), 'https://a.com/sub/m.json');
  assert.equal(findManifestLink('<link rel="stylesheet" href="/a.css">', 'https://a.com/'), null);
});

test('check: a good site is valid and installable, every icon loads', async () => {
  const r = await check(base);
  assert.equal(r.manifestUrl, `${base}/app.webmanifest`);
  assert.equal(r.linked, true);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.equal(r.installable, true);
  assert.equal(r.icons.length, 3);
  assert.ok(r.icons.every((i) => i.ok));
  assert.deepEqual(r.icons[1].actual, { type: 'image/png', width: 512, height: 512 });
  assert.deepEqual(r.warnings, []);
  assert.equal(r.install.find((c) => c.id === 'https').ok, true); // localhost counts as secure
});

test('check: wrong icon sizes, missing icons and wrong content type', async () => {
  const r = await check(`${base}/bad/`);
  assert.equal(r.valid, false);
  assert.equal(r.installable, false);
  assert.equal(r.install.find((c) => c.id === 'icon-512').ok, false);
  assert.ok(r.errors.some((e) => e.path === 'icons[2]' && /HTTP 404/.test(e.message)));
  assert.ok(r.warnings.some((w) => w.path === 'icons[1].sizes' && /256x256/.test(w.message)));
  assert.ok(r.warnings.some((w) => /text\/plain/.test(w.message)));
});

test('check: manifest URL directly, and a page without a link', async () => {
  const direct = await check(`${base}/app.webmanifest`);
  assert.equal(direct.valid, true);
  assert.equal(direct.page, null);
  routes.set('/manifest.json', ['application/json', JSON.stringify(MANIFEST)]);
  const nolink = await check(`${base}/nolink/`);
  assert.equal(nolink.found, true);
  assert.equal(nolink.linked, false);
  assert.ok(nolink.errors.some((e) => /no <link rel="manifest"/.test(e.message)));
  routes.delete('/manifest.json');
  const none = await check(`${base}/nolink/`, { icons: false });
  assert.equal(none.found, false);
  assert.match(none.errors.at(-1).message, /No manifest found/);
});
