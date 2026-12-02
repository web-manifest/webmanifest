// Generated from src/node.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Node.js helpers: generate every icon a web app needs from one PNG, with no native dependencies.
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { decodePng, encodeIco, encodePng, placeOnSquare } = require('./png.cjs');

// re-exports ./index
// re-exports ./png

/**
 * Create icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png and favicon.ico from one PNG.
 * @param {string | Uint8Array} input path to a PNG (square, 512x512 or larger is best), or its bytes
 * @param {string} outDir folder to write the icons to
 * @param {{ background?: string, maskablePadding?: number, urlPrefix?: string }} [options]
 *   background: hex color behind the maskable and Apple icons (default #ffffff).
 *   maskablePadding: space around the logo in the maskable icon (default 0.1, which keeps it in Android's safe zone).
 *   urlPrefix: where the icons are served from, used in the returned manifest entries (default "/icons").
 * @returns {Promise<{ files: string[], icons: object[], warnings: string[] }>}
 */
async function generateIcons(input, outDir, { background = '#ffffff', maskablePadding = 0.1, urlPrefix = '/icons' } = {}) {
  const bytes = typeof input === 'string' ? await readFile(input) : input;
  const image = decodePng(bytes);
  const warnings = [];
  if (image.width !== image.height) warnings.push(`The image is ${image.width}x${image.height}, not square; icons are centered with empty space around them.`);
  if (Math.min(image.width, image.height) < 512) warnings.push(`The image is only ${image.width}x${image.height}; the 512x512 icons will look blurry. Use 512x512 or larger.`);

  await mkdir(outDir, { recursive: true });
  const outputs = [
    ['icon-192.png', placeOnSquare(image, 192)],
    ['icon-512.png', placeOnSquare(image, 512)],
    ['icon-maskable-512.png', placeOnSquare(image, 512, { padding: maskablePadding, background })],
    ['apple-touch-icon.png', placeOnSquare(image, 180, { padding: 0.06, background })],
  ];
  const files = [];
  for (const [name, img] of outputs) {
    await writeFile(join(outDir, name), encodePng(img));
    files.push(join(outDir, name));
  }
  const ico = encodeIco([16, 32, 48].map((size) => ({ size, png: encodePng(placeOnSquare(image, size)) })));
  await writeFile(join(outDir, 'favicon.ico'), ico);
  files.push(join(outDir, 'favicon.ico'));

  const prefix = urlPrefix.replace(/\/+$/, '');
  const icons = [
    { src: `${prefix}/icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${prefix}/icon-512.png`, sizes: '512x512', type: 'image/png' },
    { src: `${prefix}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];
  return { files, icons, warnings };
}

Object.assign(module.exports, require('./index.cjs'));
Object.assign(module.exports, require('./png.cjs'));
Object.assign(module.exports, { generateIcons });
