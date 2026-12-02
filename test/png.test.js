import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodePng, encodeIco, encodePng, imageSize, placeOnSquare, resize, parseHexColor } from '../src/node.js';

// Build a PNG by hand from unfiltered scanlines, to test color types the encoder never writes.
function makePng({ width, height, depth, color, rows, plte, trns }) {
  const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    Buffer.from(data).copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = depth;
  ihdr[9] = color;
  const raw = Buffer.concat(rows.map((r) => Buffer.from([0, ...r])));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    ...(plte ? [chunk('PLTE', Buffer.from(plte))] : []),
    ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const px = (img, x, y) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

test('encode -> decode round trip keeps every pixel', () => {
  const data = new Uint8Array(7 * 5 * 4).map((_, i) => (i * 37) % 256);
  const img = decodePng(encodePng({ width: 7, height: 5, data }));
  assert.equal(img.width, 7);
  assert.deepEqual([...img.data], [...data]);
});

test('decodes grayscale, gray+alpha, RGB with tRNS, 16-bit and 2-bit palette PNGs', () => {
  const gray = decodePng(makePng({ width: 2, height: 1, depth: 8, color: 0, rows: [[0, 200]] }));
  assert.deepEqual(px(gray, 1, 0), [200, 200, 200, 255]);
  const ga = decodePng(makePng({ width: 1, height: 1, depth: 8, color: 4, rows: [[50, 128]] }));
  assert.deepEqual(px(ga, 0, 0), [50, 50, 50, 128]);
  const rgb = decodePng(makePng({ width: 2, height: 1, depth: 8, color: 2, rows: [[1, 2, 3, 9, 9, 9]], trns: [0, 9, 0, 9, 0, 9] }));
  assert.deepEqual(px(rgb, 0, 0), [1, 2, 3, 255]);
  assert.deepEqual(px(rgb, 1, 0), [9, 9, 9, 0]);
  const deep = decodePng(makePng({ width: 1, height: 1, depth: 16, color: 6, rows: [[0xff, 0, 0x80, 0, 0x10, 0, 0xff, 0xff]] }));
  assert.deepEqual(px(deep, 0, 0), [255, 128, 16, 255]);
  // 2-bit palette: pixels 0,1,2,3 packed into one byte (0b00011011).
  const pal = decodePng(makePng({ width: 4, height: 1, depth: 2, color: 3, rows: [[0b00011011]], plte: [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9], trns: [255, 0] }));
  assert.deepEqual([px(pal, 0, 0), px(pal, 1, 0), px(pal, 2, 0), px(pal, 3, 0)], [[255, 0, 0, 255], [0, 255, 0, 0], [0, 0, 255, 255], [9, 9, 9, 255]]);
  const g1 = decodePng(makePng({ width: 8, height: 1, depth: 1, color: 0, rows: [[0b10100000]] }));
  assert.deepEqual([px(g1, 0, 0)[0], px(g1, 1, 0)[0], px(g1, 2, 0)[0]], [255, 0, 255]);
});

test('rejects files that are not PNG', () => {
  assert.throws(() => decodePng(Buffer.from('GIF89a')), /Not a PNG/);
});

test('resize: solid colors stay solid, transparent edges get no dark fringe', () => {
  const solid = { width: 10, height: 10, data: new Uint8Array(400).map((_, i) => [20, 40, 60, 255][i % 4]) };
  const small = resize(solid, 3, 3);
  for (let i = 0; i < 9; i++) assert.deepEqual(px(small, i % 3, Math.floor(i / 3)), [20, 40, 60, 255]);
  const big = resize(solid, 25, 17);
  assert.deepEqual(px(big, 24, 16), [20, 40, 60, 255]);
  // Left half opaque red, right half fully transparent black.
  const half = { width: 8, height: 2, data: new Uint8Array(64).map((_, i) => ((i >> 2) % 8 < 4 ? [255, 0, 0, 255] : [0, 0, 0, 0])[i % 4]) };
  const r = resize(half, 3, 1);
  const mid = px(r, 1, 0);
  assert.ok(mid[3] > 0 && mid[3] < 255);
  assert.equal(mid[0], 255);
});

test('placeOnSquare: centers, pads and fills the background', () => {
  const wide = { width: 4, height: 2, data: new Uint8Array(32).fill(255) };
  const sq = placeOnSquare(wide, 8, { padding: 0.25, background: '#000000' });
  assert.equal(sq.width, 8);
  assert.deepEqual(px(sq, 0, 0), [0, 0, 0, 255]);
  assert.deepEqual(px(sq, 4, 4), [255, 255, 255, 255]);
  assert.deepEqual(parseHexColor('#abc'), [170, 187, 204, 255]);
  assert.throws(() => parseHexColor('red'), /hex color/);
});

test('encodeIco and imageSize', () => {
  const png = encodePng({ width: 16, height: 16, data: new Uint8Array(1024).fill(200) });
  const ico = encodeIco([{ size: 16, png }, { size: 32, png }]);
  assert.deepEqual(imageSize(ico), { type: 'image/x-icon', width: 32, height: 32 });
  assert.deepEqual(imageSize(png), { type: 'image/png', width: 16, height: 16 });
  const gif = Buffer.from([...Buffer.from('GIF89a'), 40, 0, 30, 0]);
  assert.deepEqual(imageSize(gif), { type: 'image/gif', width: 40, height: 30 });
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0);
  webp.write('WEBP', 8);
  webp.write('VP8X', 12);
  webp.writeUIntLE(511, 24, 3);
  webp.writeUIntLE(255, 27, 3);
  assert.deepEqual(imageSize(webp), { type: 'image/webp', width: 512, height: 256 });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 100, 0, 200, 3, 0, 0, 0]);
  assert.deepEqual(imageSize(jpeg), { type: 'image/jpeg', width: 200, height: 100 });
  assert.equal(imageSize(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>')).width, 'any');
  assert.equal(imageSize(Buffer.from('hello')), null);
});
