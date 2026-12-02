// Generated from src/png.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// A small PNG decoder, encoder and high-quality resizer, so icon generation needs no native dependencies.
// Node.js only (uses node:zlib).
const { deflateSync, inflateSync } = require('node:zlib');

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Decode a PNG into 8-bit RGBA pixels. Supports every color type and bit depth, except interlaced images. */
function decodePng(input) {
  const buf = Buffer.from(input);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('Not a PNG file. Use a PNG image (ideally 512x512 or larger).');
  let pos = 8;
  let ihdr;
  let palette;
  let trns;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!ihdr) throw new Error('Broken PNG: no IHDR chunk.');
  const { width, height, depth, color, interlace } = ihdr;
  if (interlace) throw new Error('Interlaced PNGs are not supported. Re-save the image without interlacing.');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  if (!channels) throw new Error(`Unsupported PNG color type ${color}.`);
  const bitsPerPixel = channels * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      const v = line[x];
      out[x] = (filter === 0 ? v : filter === 1 ? v + a : filter === 2 ? v + b : filter === 3 ? v + ((a + b) >> 1) : v + paeth(a, b, c)) & 0xff;
    }
    prev = out;
  }

  const rgba = new Uint8Array(width * height * 4);
  const max = (1 << depth) - 1;
  const sample = (row, index) => {
    if (depth === 8) return row[index];
    if (depth === 16) return row[index * 2];
    const bit = index * depth;
    return (row[bit >> 3] >> (8 - depth - (bit & 7))) & max;
  };
  const raw16 = (row, index) => (depth === 16 ? row.readUInt16BE(index * 2) : sample(row, index));
  const scale = (v) => (depth === 16 || depth === 8 ? v : Math.round((v * 255) / max));
  for (let y = 0; y < height; y++) {
    const row = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (color === 3) {
        const i = sample(row, x);
        rgba[o] = palette[i * 3];
        rgba[o + 1] = palette[i * 3 + 1];
        rgba[o + 2] = palette[i * 3 + 2];
        rgba[o + 3] = trns && i < trns.length ? trns[i] : 255;
      } else if (color === 0 || color === 4) {
        const g = scale(sample(row, x * channels));
        rgba[o] = rgba[o + 1] = rgba[o + 2] = g;
        if (color === 4) rgba[o + 3] = scale(sample(row, x * channels + 1));
        else rgba[o + 3] = trns && raw16(row, x) === trns.readUInt16BE(0) ? 0 : 255;
      } else {
        for (let k = 0; k < 3; k++) rgba[o + k] = scale(sample(row, x * channels + k));
        if (color === 6) rgba[o + 3] = scale(sample(row, x * channels + 3));
        else rgba[o + 3] = trns && [0, 1, 2].every((k) => raw16(row, x * 3 + k) === trns.readUInt16BE(k * 2)) ? 0 : 255;
      }
    }
  }
  return { width, height, data: rgba };
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Encode 8-bit RGBA pixels as a PNG, picking the best filter for each row. */
function encodePng({ width, height, data }) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  const candidate = Buffer.alloc(stride);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const line = data.subarray(y * stride, (y + 1) * stride);
    let bestFilter = 0;
    let bestScore = Infinity;
    let best = Buffer.from(line);
    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? line[x - 4] : 0;
        const b = prev[x];
        const c = x >= 4 ? prev[x - 4] : 0;
        const v = (line[x] - (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c))) & 0xff;
        candidate[x] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
        best = Buffer.from(candidate);
      }
    }
    raw[y * (stride + 1)] = bestFilter;
    best.copy(raw, y * (stride + 1) + 1);
    prev = line;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Resample one axis with a tent filter that widens when shrinking, so downscaled icons stay smooth.
function resampleAxis(src, srcW, srcH, dstW, horizontal) {
  const srcLen = horizontal ? srcW : srcH;
  const other = horizontal ? srcH : srcW;
  const ratio = srcLen / dstW;
  const support = Math.max(1, ratio);
  const out = new Float64Array((horizontal ? dstW * srcH : srcW * dstW) * 4);
  for (let i = 0; i < dstW; i++) {
    const center = (i + 0.5) * ratio - 0.5;
    const lo = Math.max(0, Math.floor(center - support));
    const hi = Math.min(srcLen - 1, Math.ceil(center + support));
    const weights = [];
    let total = 0;
    for (let j = lo; j <= hi; j++) {
      const w = Math.max(0, 1 - Math.abs(j - center) / support);
      weights.push(w);
      total += w;
    }
    for (let o = 0; o < other; o++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = lo; j <= hi; j++) {
        const w = weights[j - lo] / total;
        if (!w) continue;
        const p = (horizontal ? o * srcW + j : j * srcW + o) * 4;
        r += src[p] * w;
        g += src[p + 1] * w;
        b += src[p + 2] * w;
        a += src[p + 3] * w;
      }
      const q = (horizontal ? o * dstW + i : i * srcW + o) * 4;
      out[q] = r;
      out[q + 1] = g;
      out[q + 2] = b;
      out[q + 3] = a;
    }
  }
  return out;
}

/** Resize RGBA pixels (alpha-correct, so transparent edges don't get dark fringes). */
function resize({ width, height, data }, newWidth, newHeight) {
  const pre = new Float64Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    pre[i] = data[i] * a;
    pre[i + 1] = data[i + 1] * a;
    pre[i + 2] = data[i + 2] * a;
    pre[i + 3] = data[i + 3];
  }
  const h = resampleAxis(pre, width, height, newWidth, true);
  const v = resampleAxis(h, newWidth, height, newHeight, false);
  const out = new Uint8Array(newWidth * newHeight * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = v[i + 3];
    const k = a > 0 ? 255 / a : 0;
    out[i] = Math.round(Math.min(255, v[i] * k));
    out[i + 1] = Math.round(Math.min(255, v[i + 1] * k));
    out[i + 2] = Math.round(Math.min(255, v[i + 2] * k));
    out[i + 3] = Math.round(Math.min(255, a));
  }
  return { width: newWidth, height: newHeight, data: out };
}

/** "#0f172a", "#fff", "#rrggbbaa" or "transparent" -> [r, g, b, a] */
function parseHexColor(value) {
  if (!value || value === 'transparent') return [0, 0, 0, 0];
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(String(value).trim());
  if (!m) throw new Error(`Use a hex color like "#ffffff" (or "transparent"). Got "${value}".`);
  let h = m[1];
  if (h.length <= 4) h = [...h].map((c) => c + c).join('');
  const n = [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255));
  return n;
}

/**
 * Fit an image inside a square canvas, centered, with optional padding (0 to 0.5 of the side) and background.
 */
function placeOnSquare(image, size, { padding = 0, background = 'transparent' } = {}) {
  const inner = Math.max(1, Math.round(size * (1 - 2 * padding)));
  const scale = inner / Math.max(image.width, image.height);
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const fitted = resize(image, w, h);
  const [br, bg, bb, ba] = parseHexColor(background);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = br;
    out[i + 1] = bg;
    out[i + 2] = bb;
    out[i + 3] = ba;
  }
  const ox = Math.floor((size - w) / 2);
  const oy = Math.floor((size - h) / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = ((y + oy) * size + (x + ox)) * 4;
      const sa = fitted.data[s + 3] / 255;
      const da = out[d + 3] / 255;
      const a = sa + da * (1 - sa);
      for (let k = 0; k < 3; k++) out[d + k] = a ? Math.round((fitted.data[s + k] * sa + out[d + k] * da * (1 - sa)) / a) : 0;
      out[d + 3] = Math.round(a * 255);
    }
  }
  return { width: size, height: size, data: out };
}

/** Build a favicon.ico that holds PNG images (supported by every current browser). */
function encodeIco(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.png)]);
}

Object.assign(module.exports, { decodePng, encodePng, resize, parseHexColor, placeOnSquare, encodeIco });
