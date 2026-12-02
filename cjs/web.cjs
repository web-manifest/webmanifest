// Generated from src/web.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Find, fetch and check a website's manifest and icons. Uses the global fetch(), so it works in Node.js 18+, Deno, Bun and edge runtimes.
const { validate } = require('./core.cjs');

const UA = 'webmanifest (+https://github.com/web-manifest/webmanifest)';
const COMMON_PATHS = ['/manifest.json', '/site.webmanifest', '/manifest.webmanifest'];

/** Normalize "example.com" to "https://example.com/". Keeps the path of full URLs. */
function pageUrl(input) {
  const s = String(input).trim();
  return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).href;
}

/** Find the <link rel="manifest"> in an HTML page and resolve its URL. */
function findManifestLink(html, baseUrl) {
  const base = /<base\s[^>]*href=(["'])(.*?)\1/i.exec(html)?.[2];
  for (const m of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const relValue = (rel?.[1] ?? rel?.[2] ?? rel?.[3] ?? '').toLowerCase().split(/\s+/);
    if (!relValue.includes('manifest')) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const value = (href?.[1] ?? href?.[2] ?? href?.[3] ?? '').replace(/&amp;/g, '&').trim();
    if (!value) continue;
    try {
      return new URL(value, base ? new URL(base, baseUrl) : baseUrl).href;
    } catch {
      return null;
    }
  }
  return null;
}

/** Read the pixel size of a PNG, GIF, WebP, JPEG or ICO image from its bytes. SVG returns "any". */
function imageSize(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (o, n) => String.fromCharCode(...b.subarray(o, o + n));
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return { type: 'image/png', width: dv.getUint32(16), height: dv.getUint32(20) };
  if (b.length >= 10 && ascii(0, 3) === 'GIF') return { type: 'image/gif', width: dv.getUint16(6, true), height: dv.getUint16(8, true) };
  if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const kind = ascii(12, 4);
    if (kind === 'VP8 ') return { type: 'image/webp', width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
    if (kind === 'VP8L') {
      const bits = dv.getUint32(21, true);
      return { type: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { type: 'image/webp', width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) return null;
      const marker = b[o + 1];
      const len = dv.getUint16(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: 'image/jpeg', width: dv.getUint16(o + 7), height: dv.getUint16(o + 5) };
      o += 2 + len;
    }
    return null;
  }
  if (b.length >= 22 && dv.getUint16(0, true) === 0 && dv.getUint16(2, true) === 1) {
    const n = dv.getUint16(4, true);
    let best = 0;
    for (let i = 0; i < n && 6 + i * 16 + 2 <= b.length; i++) best = Math.max(best, b[6 + i * 16] || 256);
    return { type: 'image/x-icon', width: best, height: best };
  }
  const head = new TextDecoder().decode(b.subarray(0, 512)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return { type: 'image/svg+xml', width: 'any', height: 'any' };
  return null;
}

async function get(url, { timeout, fetchImpl, accept }) {
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': UA, accept }, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
    return { ok: res.ok, status: res.status, url: res.url || url, type: res.headers.get('content-type') ?? '', res };
  } catch (e) {
    return { ok: false, status: null, url, type: '', error: e.cause?.code ?? e.name ?? 'network error' };
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/**
 * Check a website's manifest: find it, validate it, load every icon and compare its real size, and run Chrome's install checklist.
 * @param {string} site a site ("example.com"), a page URL, or a manifest URL
 * @param {{ timeout?: number, fetch?: typeof fetch, icons?: boolean }} [options] icons: false skips loading the icons
 */
async function check(site, { timeout = 15000, fetch: fetchImpl = globalThis.fetch, icons: loadIcons = true } = {}) {
  const ctx = { timeout, fetchImpl };
  const url = pageUrl(site);
  const report = { site: url, page: null, manifestUrl: null, linked: false, status: null, contentType: null, found: false, valid: false, installable: false, errors: [], warnings: [], install: [], icons: [], data: null };

  let manifestUrl = null;
  let documentUrl = url;
  if (/\.(webmanifest|json)(\?|$)/i.test(new URL(url).pathname)) manifestUrl = url;
  else {
    const page = await get(url, { ...ctx, accept: 'text/html,*/*;q=0.8' });
    report.page = page.url;
    documentUrl = page.url;
    if (page.ok) {
      manifestUrl = findManifestLink(await page.res.text(), page.url);
      report.linked = Boolean(manifestUrl);
    } else report.errors.push({ path: null, line: null, message: `Could not load ${url} (${page.status ? `HTTP ${page.status}` : page.error}).` });
    if (!manifestUrl) {
      for (const p of COMMON_PATHS) {
        const probe = await get(new URL(p, documentUrl).href, { ...ctx, accept: 'application/manifest+json,application/json;q=0.9' });
        if (probe.ok && !/html/i.test(probe.type)) {
          manifestUrl = probe.url;
          break;
        }
      }
      if (manifestUrl && page.ok) report.errors.push({ path: null, line: null, message: `Found ${new URL(manifestUrl).pathname}, but the page has no <link rel="manifest" href="${new URL(manifestUrl).pathname}">, so browsers never see it.` });
    }
  }
  if (!manifestUrl) {
    report.errors.push({ path: null, line: null, message: 'No manifest found. Add <link rel="manifest" href="/site.webmanifest"> to the page.' });
    return report;
  }

  const m = await get(manifestUrl, { ...ctx, accept: 'application/manifest+json,application/json;q=0.9,*/*;q=0.5' });
  report.manifestUrl = m.url;
  report.status = m.status;
  report.contentType = m.type || null;
  if (!m.ok) {
    report.errors.push({ path: null, line: null, message: `The manifest could not be loaded (${m.status ? `HTTP ${m.status}` : m.error}): ${manifestUrl}` });
    return report;
  }
  report.found = true;
  const text = await m.res.text();
  const result = validate(text, { manifestUrl: m.url, documentUrl });
  Object.assign(report, { valid: result.valid, installable: result.installable, errors: [...report.errors, ...result.errors], warnings: result.warnings, install: result.install, data: result.data });
  if (m.type && !/json/i.test(m.type) && !/html/i.test(m.type)) report.warnings.push({ path: null, line: null, message: `The manifest is served as "${m.type.split(';')[0]}". Use "application/manifest+json".` });
  report.install.push({ id: 'https', ok: /^https:/.test(m.url) || /^http:\/\/(localhost|127\.0\.0\.1)/.test(m.url), message: 'Served over HTTPS' });

  if (loadIcons && result.data) {
    const list = result.data.icons.map((icon, index) => ({ icon, index }));
    report.icons = await mapLimit(list, 6, async ({ icon, index }) => {
      const r = await get(icon.src, { ...ctx, accept: 'image/*' });
      const entry = { index, src: icon.src, status: r.status, ok: r.ok, purpose: icon.purpose, declared: icon.sizes ?? null, actual: null };
      if (!r.ok) {
        report.errors.push({ path: `icons[${index}]`, line: null, message: `Icon could not be loaded (${r.status ? `HTTP ${r.status}` : r.error}): ${icon.src}` });
        return entry;
      }
      const size = imageSize(new Uint8Array(await r.res.arrayBuffer()));
      entry.actual = size;
      if (!size) report.warnings.push({ path: `icons[${index}]`, line: null, message: `Icon is not a PNG, WebP, JPEG, GIF, ICO or SVG image: ${icon.src}` });
      else if (size.width !== 'any' && icon.sizes?.length && !icon.sizes.some((s) => s === 'any' || (s.width === size.width && s.height === size.height))) {
        const said = icon.sizes.map((s) => (s === 'any' ? 'any' : `${s.width}x${s.height}`)).join(' ');
        report.warnings.push({ path: `icons[${index}].sizes`, line: null, message: `Icon says "${said}" but the image is ${size.width}x${size.height}: ${icon.src}` });
      }
      return entry;
    });
    // Recheck the icon rules using only icons that actually loaded.
    const loaded = report.icons.filter((i) => i.ok && i.purpose.includes('any'));
    const px = (i) => {
      if (i.actual) return i.actual.width === 'any' ? Infinity : Math.min(i.actual.width, i.actual.height);
      return Math.max(0, ...(i.declared ?? []).map((s) => (s === 'any' ? Infinity : Math.min(s.width, s.height))));
    };
    for (const c of report.install) {
      if (c.id === 'icon-192') c.ok = c.ok && loaded.some((i) => px(i) >= 192);
      if (c.id === 'icon-512') c.ok = c.ok && loaded.some((i) => px(i) >= 512);
    }
  }
  report.valid = report.errors.length === 0;
  report.installable = report.install.every((c) => c.ok);
  return report;
}


Object.assign(module.exports, { pageUrl, findManifestLink, imageSize, check });
