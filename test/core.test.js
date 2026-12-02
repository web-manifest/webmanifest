import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, htmlTags, isColor, parse, parseSizes, validate } from '../src/index.js';

const GOOD = {
  name: 'Acme Widgets',
  short_name: 'Acme',
  description: 'Widgets, fast.',
  id: '/',
  start_url: '/?source=pwa',
  scope: '/',
  display: 'standalone',
  theme_color: '#0f172a',
  background_color: '#ffffff',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  screenshots: [
    { src: '/s/wide.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide' },
    { src: '/s/narrow.png', sizes: '720x1280', type: 'image/png', form_factor: 'narrow' },
  ],
};

test('isColor and parseSizes', () => {
  for (const c of ['#fff', '#0f172aff', 'rebeccapurple', 'rgb(1 2 3)', 'hsl(10, 20%, 30%)', 'oklch(70% 0.1 200)']) assert.ok(isColor(c), c);
  for (const c of ['#ggg', 'blu', '', 'rgb(1,2', 12]) assert.ok(!isColor(c), String(c));
  assert.deepEqual(parseSizes('192x192 512X512'), [{ width: 192, height: 192 }, { width: 512, height: 512 }]);
  assert.deepEqual(parseSizes('any'), ['any']);
  assert.equal(parseSizes('192'), null);
  assert.equal(parseSizes('0x0'), null);
});

test('validate: a complete manifest is valid, installable and has no warnings', () => {
  const r = validate(JSON.stringify(GOOD));
  assert.equal(r.valid, true);
  assert.equal(r.installable, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('validate: broken JSON reports the line and a hint', () => {
  const r = validate('{\n  "name": "A",\n  "icons": [],\n}');
  assert.equal(r.valid, false);
  assert.equal(r.errors[0].line, 4);
  assert.match(r.errors[0].message, /trailing comma/);
  assert.match(validate('<!doctype html><html>').errors[0].message, /HTML page/);
  assert.match(validate('').errors[0].message, /empty/);
  assert.match(validate('[]').errors[0].message, /JSON object/);
});

test('validate: errors for values browsers reject', () => {
  const r = validate({
    name: 'A',
    shortName: 'A',
    display: 'app',
    orientation: 'sideways',
    theme_color: 'blu',
    lang: 'english please',
    icons: [{ sizes: '192' }, { src: '/a.png', sizes: '512x512', type: 'png', purpose: 'round' }],
    screenshots: [{ src: '/s.png', sizes: '1x1', form_factor: 'tall' }],
    shortcuts: [{ name: 'Go' }],
  });
  const paths = r.errors.map((e) => e.path);
  for (const p of ['shortName', 'display', 'orientation', 'theme_color', 'lang', 'icons[0].src', 'icons[0].sizes', 'icons[1].type', 'icons[1].purpose', 'screenshots[0].form_factor', 'shortcuts[0].url']) {
    assert.ok(paths.includes(p), `missing error for ${p}: ${paths.join(', ')}`);
  }
  assert.match(r.errors.find((e) => e.path === 'shortName').message, /Write "short_name"/);
});

test('validate: start_url must be inside scope and on the same site', () => {
  assert.ok(validate({ ...GOOD, start_url: '/app/', scope: '/docs/' }).errors.some((e) => e.path === 'scope'));
  const cross = validate({ ...GOOD, start_url: 'https://other.com/' }, { manifestUrl: 'https://acme.dev/site.webmanifest' });
  assert.ok(cross.errors.some((e) => e.path === 'start_url'));
});

test('validate: warnings for incomplete manifests', () => {
  const r = validate({ name: 'A very long application name', icons: [{ src: '/i.png', sizes: '512x512', purpose: 'any maskable' }] });
  const text = r.warnings.map((w) => `${w.path}: ${w.message}`).join('\n');
  for (const re of [/short_name: Add a "short_name"/, /description/, /theme_color/, /background_color/, /^id:/m, /any maskable/, /maskable/, /screenshots/]) assert.match(text, re);
  assert.match(validate({ ...GOOD, short_name: 'Thirteen chars' }).warnings[0].message, /cut it off/);
  assert.match(validate({ ...GOOD, unknown_thing: 1 }).warnings[0].message, /Unknown member/);
});

test('validate: install checklist', () => {
  const r = validate({ name: 'A', display: 'browser', icons: [{ src: '/i.png', sizes: '192x192' }], prefer_related_applications: true });
  const failed = r.install.filter((c) => !c.ok).map((c) => c.id);
  assert.deepEqual(failed, ['icon-512', 'start_url', 'display', 'related']);
  assert.equal(r.installable, false);
  // A maskable-only 512 icon doesn't count, an SVG with sizes "any" does.
  assert.equal(validate({ ...GOOD, icons: [{ src: '/i.png', sizes: '512x512', purpose: 'maskable' }] }).installable, false);
  assert.equal(validate({ ...GOOD, icons: [{ src: '/i.svg', sizes: 'any', type: 'image/svg+xml' }] }).installable, true);
  // display_override counts too.
  assert.equal(validate({ ...GOOD, display: 'browser', display_override: ['window-controls-overlay'] }).install.find((c) => c.id === 'display').ok, true);
});

test('parse: resolves URLs and applies defaults like a browser', () => {
  const m = parse({ name: 'A', start_url: 'app/?a=1', icons: [{ src: 'i.png', sizes: '192x192', purpose: 'MASKABLE bogus' }], display: 'nope' }, { manifestUrl: 'https://acme.dev/static/site.webmanifest' });
  assert.equal(m.start_url, 'https://acme.dev/static/app/?a=1');
  assert.equal(m.scope, 'https://acme.dev/static/app/');
  assert.equal(m.id, 'https://acme.dev/static/app/?a=1');
  assert.equal(m.display, 'browser');
  assert.equal(m.icons[0].src, 'https://acme.dev/static/i.png');
  assert.deepEqual(m.icons[0].purpose, ['maskable']);
  assert.deepEqual(m.icons[0].sizes, [{ width: 192, height: 192 }]);
  // Cross-origin start_url is ignored, so it falls back to the document.
  assert.equal(parse({ start_url: 'https://evil.com/' }, { manifestUrl: 'https://acme.dev/m.json', documentUrl: 'https://acme.dev/page' }).start_url, 'https://acme.dev/page');
  assert.equal(parse({ id: '/app', start_url: '/' }, { manifestUrl: 'https://acme.dev/m.json' }).id, 'https://acme.dev/app');
  assert.throws(() => parse('{bad'), /Not valid JSON/);
});

test('generate: valid, installable output with sensible defaults', () => {
  const text = generate({ name: 'Acme', description: 'Widgets', theme_color: '#0f172a' });
  const m = JSON.parse(text);
  assert.equal(m.short_name, 'Acme');
  assert.equal(m.display, 'standalone');
  assert.equal(m.icons.length, 3);
  const r = validate(text);
  assert.equal(r.valid, true);
  assert.equal(r.installable, true);
  assert.deepEqual(r.warnings.map((w) => w.path), ['screenshots']);
  assert.equal(JSON.parse(generate({ name: 'A name longer than twelve' })).short_name, undefined);
  assert.equal(JSON.parse(generate({ name: 'A', iconsDir: '/img/' })).icons[0].src, '/img/icon-192.png');
  assert.equal(JSON.parse(generate({ name: 'A', categories: ['tools'] })).categories[0], 'tools');
  assert.throws(() => generate({}), /needs a "name"/);
});

test('htmlTags', () => {
  assert.equal(htmlTags({ theme_color: '#000' }), '<link rel="manifest" href="/site.webmanifest">\n<meta name="theme-color" content="#000">');
  assert.equal(htmlTags('{}', { href: '/m.json?v="1"', appleTouchIcon: '/a.png' }), '<link rel="manifest" href="/m.json?v=&quot;1&quot;">\n<link rel="apple-touch-icon" href="/a.png">');
});
