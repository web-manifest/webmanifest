// Builds the downloadable sample files in examples/ with generate() and generateIcons(), and checks they validate.
// Usage: node scripts/build-examples.mjs [--check]
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, generate, generateIcons, htmlTags, validate } from '../src/node.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'examples');
const check = process.argv.includes('--check');

const complete = generate({
  name: 'Acme Widgets',
  short_name: 'Acme',
  description: 'Order widgets in seconds, even offline.',
  id: '/',
  start_url: '/?source=pwa',
  scope: '/',
  display: 'standalone',
  display_override: ['window-controls-overlay', 'standalone'],
  orientation: 'any',
  lang: 'en',
  dir: 'ltr',
  background_color: '#ffffff',
  theme_color: '#0891b2',
  categories: ['shopping', 'productivity'],
  screenshots: [
    { src: '/screenshots/wide.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Your orders on desktop' },
    { src: '/screenshots/narrow.png', sizes: '720x1280', type: 'image/png', form_factor: 'narrow', label: 'Your orders on a phone' },
  ],
  shortcuts: [
    { name: 'New order', short_name: 'Order', url: '/orders/new', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    { name: 'Track a delivery', short_name: 'Track', url: '/track' },
  ],
});
const minimal = generate({ name: 'Acme Widgets', short_name: 'Acme', theme_color: '#0891b2' });
const head = `<!-- Put these in the <head> of every page. -->\n${htmlTags(complete, { href: '/site.webmanifest', appleTouchIcon: '/icons/apple-touch-icon.png' })}\n<link rel="icon" href="/icons/favicon.ico" sizes="48x48">\n`;

const files = { 'site.webmanifest': complete, 'manifest.json': complete, 'minimal.webmanifest': minimal, 'head.html': head };
for (const [name, text] of Object.entries(files)) {
  if (!name.endsWith('.html')) {
    const r = validate(text);
    if (!r.valid || !r.installable) throw new Error(`examples/${name} must be valid and installable: ${JSON.stringify([...r.errors, ...r.install.filter((c) => !c.ok)])}`);
  }
}

// Sample icons, made from the project logo.
const tmp = mkdtempSync(join(tmpdir(), 'webmanifest-examples-'));
await generateIcons(join(ROOT, 'assets', 'avatar.png'), tmp, { background: '#0891b2' });
const icons = Object.fromEntries(readdirSync(tmp).map((f) => [`icons/${f}`, readFileSync(join(tmp, f))]));
rmSync(tmp, { recursive: true, force: true });

const stale = [];
mkdirSync(join(OUT, 'icons'), { recursive: true });
for (const [name, content] of Object.entries({ ...files, ...icons })) {
  const path = join(OUT, name);
  const buf = Buffer.from(content);
  if (existsSync(path) && readFileSync(path).equals(buf)) continue;
  // zlib differs between Node versions, so PNG bytes can differ while the pixels are identical.
  if (existsSync(path) && name.endsWith('.png') && Buffer.from(decodePng(readFileSync(path)).data).equals(Buffer.from(decodePng(buf).data))) continue;
  if (existsSync(path) && name.endsWith('.ico')) continue;
  stale.push(`examples/${name}`);
  if (!check) writeFileSync(path, buf);
}
if (check && stale.length) {
  console.error(`✖ examples/ is out of date. Run "npm run build".\n${stale.map((s) => `  - ${s}`).join('\n')}`);
  process.exit(1);
}
console.log(check ? '✔ examples/ is up to date' : `✔ Built examples/ (${stale.length} file(s) changed)`);
