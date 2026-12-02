import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng } from '../src/node.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const run = (cwd, ...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], { cwd }, (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });

let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'webmanifest-cli-'));
  // A 600x600 logo: a blue square on transparent.
  const size = 600;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    if (x > 100 && x < 500 && y > 100 && y < 500) data.set([37, 99, 235, 255], i * 4);
  }
  await writeFile(join(dir, 'logo.png'), encodePng({ width: size, height: size, data }));
  await writeFile(join(dir, 'bad.json'), '{"name": 1, "display": "app",}');
});
after(() => rm(dir, { recursive: true, force: true }));

test('--help prints usage', async () => {
  const r = await run(dir, '--help');
  assert.equal(r.code, 0);
  assert.match(r.stdout, /webmanifest check <site>/);
});

test('icons: every size, a manifest and the HTML tags', async () => {
  await mkdir(join(dir, 'public'));
  const r = await run(dir, 'icons', 'logo.png', '-o', 'public/icons', '--manifest', 'public/site.webmanifest', '--name', 'Acme', '--theme-color', '#2563eb', '--background', '#0f172a');
  assert.equal(r.code, 0, r.stderr);
  for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180]]) {
    const img = decodePng(await readFile(join(dir, 'public', 'icons', file)));
    assert.equal(img.width, size, file);
  }
  const maskable = decodePng(await readFile(join(dir, 'public', 'icons', 'icon-maskable-512.png')));
  assert.deepEqual([...maskable.data.subarray(0, 4)], [15, 23, 42, 255]); // corner = background color
  const m = JSON.parse(await readFile(join(dir, 'public', 'site.webmanifest'), 'utf8'));
  assert.equal(m.name, 'Acme');
  assert.equal(m.theme_color, '#2563eb');
  assert.equal(m.background_color, '#0f172a');
  assert.equal(m.icons[0].src, '/icons/icon-192.png');
  assert.match(r.stdout, /<link rel="manifest" href="\/site.webmanifest">/);
  assert.match(r.stdout, /<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon.png">/);

  const v = await run(dir, 'validate', 'public/site.webmanifest');
  assert.equal(v.code, 0);
  assert.match(v.stdout, /✔ Valid manifest/);
  assert.match(v.stdout, /✔ Installable/);
});

test('validate: errors exit 1', async () => {
  const r = await run(dir, 'validate', 'bad.json');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /✖ Invalid manifest: 1 error/);
  assert.match(r.stdout, /trailing comma/);
});

test('generate and parse', async () => {
  const g = await run(dir, 'generate', '--name', 'Widget Factory', '--short-name', 'Widgets', '--display', 'minimal-ui', '-o', 'm.json');
  assert.equal(g.code, 0);
  const m = JSON.parse(await readFile(join(dir, 'm.json'), 'utf8'));
  assert.equal(m.short_name, 'Widgets');
  assert.equal(m.display, 'minimal-ui');
  const p = await run(dir, 'parse', 'm.json');
  assert.deepEqual(JSON.parse(p.stdout).icons[0].sizes, [{ width: 192, height: 192 }]);
  const t = await run(dir, 'tags', 'm.json');
  assert.match(t.stdout, /href="\/m.json"/);
});

test('missing files and unknown commands exit 2', async () => {
  const r = await run(dir, 'validate', 'nope.json');
  assert.equal(r.code, 2);
  assert.match(r.stderr, /File not found/);
  assert.match((await run(dir, 'validate', 'example.com')).stderr, /webmanifest check example.com/);
  assert.equal((await run(dir, 'nope', 'x')).code, 2);
  assert.match((await run(dir, 'icons', 'bad.json')).stderr, /Not a PNG/);
});
