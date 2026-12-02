// Generated from src/core.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Parse, validate and generate web app manifests (manifest.json and site.webmanifest),
// following the W3C Web App Manifest spec and Chrome's install rules. No I/O, so it runs everywhere.

const DISPLAY = ['fullscreen', 'standalone', 'minimal-ui', 'browser'];
const DISPLAY_OVERRIDE = [...DISPLAY, 'window-controls-overlay', 'tabbed', 'borderless'];
const ORIENTATION = ['any', 'natural', 'landscape', 'portrait', 'portrait-primary', 'portrait-secondary', 'landscape-primary', 'landscape-secondary'];
const PURPOSES = ['any', 'monochrome', 'maskable'];
const INSTALLABLE_DISPLAY = ['fullscreen', 'standalone', 'minimal-ui', 'window-controls-overlay'];

const MEMBERS = new Set([
  'name', 'short_name', 'description', 'start_url', 'scope', 'id', 'display', 'display_override', 'orientation',
  'icons', 'screenshots', 'shortcuts', 'categories', 'theme_color', 'background_color', 'lang', 'dir',
  'related_applications', 'prefer_related_applications', 'iarc_rating_id', 'protocol_handlers', 'file_handlers',
  'share_target', 'launch_handler', 'handle_links', 'note_taking', 'scope_extensions', 'edge_side_panel',
  'tab_strip', 'widgets', 'permissions_policy', 'serviceworker', 'gcm_sender_id', '$schema',
]);
const SPELLING = { theme_colour: 'theme_color', background_colour: 'background_color', startup_url: 'start_url', shortname: 'short_name', icon: 'icons', screenshot: 'screenshots', shortcut: 'shortcuts', category: 'categories' };

const NAMED_COLORS = new Set(
  ('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse ' +
    'chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta ' +
    'darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet ' +
    'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green ' +
    'greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
    'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey ' +
    'lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
    'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive ' +
    'olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple ' +
    'rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow ' +
    'springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent').split(' '),
);

/** Is this a CSS color that browsers accept for theme_color and background_color? */
function isColor(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim().toLowerCase();
  return (
    /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(v) ||
    NAMED_COLORS.has(v) ||
    /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]+\)$/.test(v)
  );
}

/** "192x192 512x512" -> [{ width: 192, height: 192 }, ...]; "any" -> ['any']. Returns null if malformed. */
function parseSizes(sizes) {
  if (typeof sizes !== 'string' || !sizes.trim()) return null;
  const out = [];
  for (const token of sizes.trim().split(/\s+/)) {
    if (token.toLowerCase() === 'any') out.push('any');
    else {
      const m = /^([1-9]\d*)[xX]([1-9]\d*)$/.exec(token);
      if (!m) return null;
      out.push({ width: Number(m[1]), height: Number(m[2]) });
    }
  }
  return out;
}

function readJSON(input) {
  if (input && typeof input === 'object') return { data: input };
  const text = String(input ?? '').replace(/^﻿/, '');
  if (!text.trim()) return { error: { path: null, line: 1, message: 'The manifest is empty. It must be a JSON object, like {"name": "My App"}.' } };
  if (/^\s*</.test(text)) return { error: { path: null, line: 1, message: 'This is an HTML page, not a manifest. The server probably sends its home page for this URL; check the <link rel="manifest"> href.' } };
  try {
    return { data: JSON.parse(text) };
  } catch (e) {
    let line = null;
    const pos = /position (\d+)/.exec(e.message)?.[1];
    const lc = /line (\d+) column (\d+)/.exec(e.message);
    if (lc) line = Number(lc[1]);
    else if (pos) line = text.slice(0, Number(pos)).split('\n').length;
    const hint = /,\s*[}\]]/.test(text) ? ' Look for a trailing comma before } or ].' : /\/\/|\/\*/.test(text) ? ' JSON does not allow comments.' : '';
    return { error: { path: null, line, message: `Not valid JSON: ${e.message.replace(/^JSON\.parse: /, '')}.${hint}` } };
  }
}

function makeResolver(manifestUrl) {
  return (url) => {
    if (!manifestUrl) return url;
    try {
      return new URL(url, manifestUrl).href;
    } catch {
      return null;
    }
  };
}

const sameOrigin = (a, b) => {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
};

/**
 * Process a manifest the way browsers do: resolve URLs, apply defaults, drop invalid values.
 * @param input JSON text or an object
 * @param {{ manifestUrl?: string, documentUrl?: string }} [options] pass manifestUrl to resolve relative URLs
 */
function parse(input, { manifestUrl, documentUrl } = {}) {
  const { data, error } = readJSON(input);
  if (error) throw new Error(error.message);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A manifest must be a JSON object.');
  const resolve = makeResolver(manifestUrl);
  const str = (v) => (typeof v === 'string' ? v.trim() : undefined);
  const out = {};

  for (const k of ['name', 'short_name', 'description', 'lang', 'iarc_rating_id']) if (str(data[k]) !== undefined) out[k] = str(data[k]);
  const docOrigin = documentUrl ?? manifestUrl;
  let start = typeof data.start_url === 'string' ? resolve(data.start_url) : null;
  if (start && manifestUrl && docOrigin && !sameOrigin(start, docOrigin)) start = null;
  out.start_url = start ?? documentUrl ?? (manifestUrl ? new URL('/', manifestUrl).href : '/');

  const defaultScope = out.start_url.replace(/[?#].*$/, '').replace(/[^/]*$/, '') || '/';
  let scope = typeof data.scope === 'string' ? resolve(data.scope) : null;
  if (scope && manifestUrl && (!sameOrigin(scope, out.start_url) || !out.start_url.startsWith(scope.replace(/[?#].*$/, '')))) scope = null;
  out.scope = scope ?? defaultScope;

  let id = typeof data.id === 'string' && manifestUrl ? (() => { try { return new URL(data.id, new URL(out.start_url).origin).href; } catch { return null; } })() : str(data.id);
  if (id && manifestUrl && !sameOrigin(id, out.start_url)) id = null;
  out.id = (id ?? out.start_url).replace(/#.*$/, '');

  out.display = DISPLAY.includes(str(data.display)) ? str(data.display) : 'browser';
  if (Array.isArray(data.display_override)) out.display_override = data.display_override.filter((d) => DISPLAY_OVERRIDE.includes(d));
  if (ORIENTATION.includes(str(data.orientation))) out.orientation = str(data.orientation);
  if (['ltr', 'rtl', 'auto'].includes(str(data.dir))) out.dir = str(data.dir);
  for (const k of ['theme_color', 'background_color']) if (isColor(data[k])) out[k] = data[k].trim();

  const images = (list) =>
    (Array.isArray(list) ? list : [])
      .filter((i) => i && typeof i.src === 'string' && i.src.trim())
      .map((i) => {
        const purpose = typeof i.purpose === 'string' ? i.purpose.toLowerCase().split(/\s+/).filter((p) => PURPOSES.includes(p)) : ['any'];
        const img = { ...i, src: resolve(i.src.trim()), purpose: purpose.length ? purpose : ['any'] };
        if (i.sizes !== undefined) img.sizes = parseSizes(i.sizes) ?? [];
        return img;
      })
      .filter((i) => i.src);
  out.icons = images(data.icons);
  if (data.screenshots !== undefined) out.screenshots = images(data.screenshots);
  if (Array.isArray(data.shortcuts)) {
    out.shortcuts = data.shortcuts
      .filter((s) => s && typeof s.name === 'string' && typeof s.url === 'string')
      .map((s) => ({ ...s, url: resolve(s.url), ...(s.icons ? { icons: images(s.icons) } : {}) }));
  }
  if (Array.isArray(data.categories)) out.categories = data.categories.filter((c) => typeof c === 'string').map((c) => c.toLowerCase());
  if (Array.isArray(data.related_applications)) out.related_applications = data.related_applications;
  out.prefer_related_applications = data.prefer_related_applications === true;
  for (const [k, v] of Object.entries(data)) if (!(k in out) && MEMBERS.has(k)) out[k] = v;
  return out;
}

const largest = (icon) => {
  if (!icon.sizes) return 0;
  return Math.max(0, ...icon.sizes.map((s) => (s === 'any' ? Infinity : Math.min(s.width, s.height))));
};

/**
 * Check a manifest against the W3C spec and Chrome's install rules.
 * Errors: values browsers reject or ignore. Warnings: values that work but are risky or incomplete.
 * install: Chrome's installability checklist.
 * @param input JSON text or an object
 * @param {{ manifestUrl?: string, documentUrl?: string }} [options]
 */
function validate(input, options = {}) {
  const errors = [];
  const warnings = [];
  const err = (path, message, line = null) => errors.push({ path, line, message });
  const warn = (path, message) => warnings.push({ path, line: null, message });
  const { data, error } = readJSON(input);
  if (error) return { valid: false, installable: false, errors: [error], warnings, install: [], data: null };
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    err(null, 'A manifest must be a JSON object, like {"name": "My App"}.');
    return { valid: false, installable: false, errors, warnings, install: [], data: null };
  }
  const { manifestUrl } = options;
  const resolve = makeResolver(manifestUrl);

  // Unknown or misspelled members
  for (const key of Object.keys(data)) {
    if (MEMBERS.has(key)) continue;
    const snake = key.replace(/([a-z])([A-Z])/g, '$1_$2').replace(/-/g, '_').toLowerCase();
    const fixed = MEMBERS.has(snake) ? snake : SPELLING[snake];
    if (fixed) err(key, `"${key}" is not a manifest member, so browsers ignore it. Write "${fixed}".`);
    else warn(key, `Unknown member "${key}"; browsers ignore it.`);
  }

  // Text members
  for (const k of ['name', 'short_name', 'description', 'lang', 'id', 'start_url', 'scope', 'display', 'orientation', 'dir', 'theme_color', 'background_color']) {
    if (data[k] !== undefined && typeof data[k] !== 'string') err(k, `"${k}" must be a string; browsers ignore ${JSON.stringify(data[k])}.`);
  }
  const s = (k) => (typeof data[k] === 'string' ? data[k].trim() : '');
  if (typeof data.name === 'string' && !s('name')) err('name', '"name" is empty.');
  if (s('short_name').length > 12) warn('short_name', `"short_name" is ${s('short_name').length} characters. Home screens cut it off after about 12.`);
  if (!data.short_name && s('name').length > 12) warn('short_name', `Add a "short_name" of 12 characters or less. "${s('name')}" is too long for a home screen label.`);
  if (s('name').length > 45) warn('name', `"name" is ${s('name').length} characters. Install dialogs show about 45.`);
  if (!data.description) warn('description', 'Add a "description". Install dialogs and app stores show it.');
  if (s('display') && !DISPLAY.includes(s('display'))) err('display', `"display" must be one of: ${DISPLAY.join(', ')}. Got "${s('display')}".`);
  if (data.display_override !== undefined) {
    if (!Array.isArray(data.display_override)) err('display_override', '"display_override" must be an array, like ["window-controls-overlay", "standalone"].');
    else data.display_override.forEach((d, i) => { if (!DISPLAY_OVERRIDE.includes(d)) err(`display_override[${i}]`, `Unknown display mode "${d}". Use: ${DISPLAY_OVERRIDE.join(', ')}.`); });
  }
  if (s('orientation') && !ORIENTATION.includes(s('orientation'))) err('orientation', `"orientation" must be one of: ${ORIENTATION.join(', ')}. Got "${s('orientation')}".`);
  if (s('dir') && !['ltr', 'rtl', 'auto'].includes(s('dir'))) err('dir', `"dir" must be "ltr", "rtl" or "auto". Got "${s('dir')}".`);
  if (s('lang') && !/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(s('lang'))) err('lang', `"lang" must be a language tag like "en" or "en-US". Got "${s('lang')}".`);
  for (const k of ['theme_color', 'background_color']) {
    if (typeof data[k] === 'string' && !isColor(data[k])) err(k, `"${k}" is not a CSS color: "${data[k]}". Use a value like "#0f172a".`);
  }
  if (!data.theme_color) warn('theme_color', 'Add a "theme_color". Browsers use it for the title bar and task switcher.');
  if (!data.background_color) warn('background_color', 'Add a "background_color". It fills the splash screen while the app loads.');

  // URLs
  for (const k of ['start_url', 'scope', 'id']) {
    if (typeof data[k] === 'string' && manifestUrl && resolve(data[k]) === null) err(k, `"${k}" is not a valid URL: "${data[k]}".`);
  }
  if (manifestUrl && typeof data.start_url === 'string' && resolve(data.start_url) && !sameOrigin(resolve(data.start_url), options.documentUrl ?? manifestUrl)) {
    err('start_url', `"start_url" must be on the same site as the page. Browsers ignore "${data.start_url}".`);
  }
  if (manifestUrl && typeof data.scope === 'string' && typeof data.start_url === 'string') {
    const scope = resolve(data.scope);
    const start = resolve(data.start_url);
    if (scope && start && (!sameOrigin(scope, start) || !start.startsWith(scope.replace(/[?#].*$/, '')))) err('scope', `"start_url" (${data.start_url}) must be inside "scope" (${data.scope}); browsers ignore this scope.`);
  } else if (!manifestUrl && typeof data.scope === 'string' && typeof data.start_url === 'string' && data.start_url.startsWith('/') && data.scope.startsWith('/') && !data.start_url.startsWith(data.scope)) {
    err('scope', `"start_url" (${data.start_url}) must be inside "scope" (${data.scope}); browsers ignore this scope.`);
  }
  if (data.id === undefined) warn('id', 'Add an "id" (for example "/"). Without it, changing start_url later makes browsers treat it as a different app.');
  if (data.prefer_related_applications === true) warn('prefer_related_applications', '"prefer_related_applications": true tells browsers to suggest your native app instead of installing this one.');

  // Images
  const checkImages = (list, key) => {
    if (list === undefined) return;
    if (!Array.isArray(list)) {
      err(key, `"${key}" must be an array.`);
      return;
    }
    list.forEach((img, i) => {
      const p = `${key}[${i}]`;
      if (!img || typeof img !== 'object') return err(p, 'Each image must be an object with "src", "sizes" and "type".');
      if (typeof img.src !== 'string' || !img.src.trim()) err(`${p}.src`, 'Missing "src"; browsers skip this image.');
      else if (img.src.startsWith('data:') && img.src.length > 2000) warn(`${p}.src`, 'A large data: URL makes the manifest slow to download. Link to an image file instead.');
      if (img.sizes === undefined) warn(`${p}.sizes`, `Add "sizes" (like "192x192") so browsers can pick the right image without downloading it.`);
      else if (!parseSizes(img.sizes)) err(`${p}.sizes`, `"sizes" must look like "192x192" or "any". Got ${JSON.stringify(img.sizes)}.`);
      if (img.type !== undefined && !/^image\/[\w.+-]+$/.test(img.type)) err(`${p}.type`, `"type" must be an image MIME type like "image/png". Got ${JSON.stringify(img.type)}.`);
      if (typeof img.src === 'string' && img.type) {
        const ext = /\.(png|jpe?g|webp|svg|gif|ico|avif)(?:[?#]|$)/i.exec(img.src)?.[1]?.toLowerCase();
        const expected = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif', ico: 'image/x-icon', avif: 'image/avif' }[ext];
        if (expected && expected !== img.type && !(ext === 'ico' && img.type === 'image/vnd.microsoft.icon')) warn(`${p}.type`, `"type" is "${img.type}" but the file looks like ${expected}.`);
      }
      if (key === 'icons' && img.purpose !== undefined) {
        const words = typeof img.purpose === 'string' ? img.purpose.toLowerCase().split(/\s+/) : [];
        const bad = words.filter((w) => !PURPOSES.includes(w));
        if (typeof img.purpose !== 'string' || bad.length) err(`${p}.purpose`, `"purpose" must be "any", "maskable" or "monochrome" (space-separated). Got ${JSON.stringify(img.purpose)}.`);
        else if (words.includes('any') && words.includes('maskable')) warn(`${p}.purpose`, '"any maskable" on one image makes it look too small or badly cropped somewhere. Use separate "any" and "maskable" icons.');
      }
      if (key === 'screenshots' && img.form_factor !== undefined && !['wide', 'narrow'].includes(img.form_factor)) err(`${p}.form_factor`, `"form_factor" must be "wide" or "narrow". Got ${JSON.stringify(img.form_factor)}.`);
    });
  };
  checkImages(data.icons, 'icons');
  checkImages(data.screenshots, 'screenshots');
  if (data.shortcuts !== undefined) {
    if (!Array.isArray(data.shortcuts)) err('shortcuts', '"shortcuts" must be an array.');
    else data.shortcuts.forEach((sc, i) => {
      if (!sc || typeof sc.name !== 'string' || !sc.name.trim()) err(`shortcuts[${i}].name`, 'Each shortcut needs a "name".');
      if (!sc || typeof sc.url !== 'string' || !sc.url.trim()) err(`shortcuts[${i}].url`, 'Each shortcut needs a "url".');
      if (sc?.icons) checkImages(sc.icons, `shortcuts[${i}].icons`);
    });
  }
  if (data.categories !== undefined && (!Array.isArray(data.categories) || data.categories.some((c) => typeof c !== 'string'))) err('categories', '"categories" must be an array of strings, like ["productivity"].');

  // Install checklist and nice-to-haves
  const icons = Array.isArray(data.icons) ? data.icons.filter((i) => i && typeof i.src === 'string' && parseSizes(i.sizes ?? '')) : [];
  const anyIcons = icons.filter((i) => typeof i.purpose !== 'string' || i.purpose.toLowerCase().split(/\s+/).includes('any'));
  const sized = anyIcons.map((i) => largest({ sizes: parseSizes(i.sizes) }));
  const display = Array.isArray(data.display_override) ? [...data.display_override, s('display')] : [s('display')];
  const install = [
    { id: 'name', ok: Boolean(s('name') || s('short_name')), message: 'Has a "name" or "short_name"' },
    { id: 'icon-192', ok: sized.some((n) => n >= 192), message: 'Has an icon of at least 192x192 (purpose "any")' },
    { id: 'icon-512', ok: sized.some((n) => n >= 512), message: 'Has an icon of at least 512x512 (purpose "any")' },
    { id: 'start_url', ok: Boolean(s('start_url')), message: 'Has a "start_url"' },
    { id: 'display', ok: display.some((d) => INSTALLABLE_DISPLAY.includes(d)), message: 'Opens in its own window ("display": "standalone", "fullscreen" or "minimal-ui")' },
    { id: 'related', ok: data.prefer_related_applications !== true, message: 'Does not send users to a native app instead ("prefer_related_applications" is not true)' },
  ];
  if (icons.length && !icons.some((i) => typeof i.purpose === 'string' && i.purpose.toLowerCase().split(/\s+/).includes('maskable'))) {
    warn('icons', 'Add a "maskable" icon. Without one, Android shrinks your icon onto a white circle.');
  }
  if (!data.screenshots) warn('screenshots', 'Add "screenshots" (one "wide" and one "narrow"). Chrome then shows a richer, app-store-like install dialog.');

  return {
    valid: errors.length === 0,
    installable: install.every((c) => c.ok),
    errors,
    warnings,
    install,
    data: (() => {
      try {
        return parse(data, options);
      } catch {
        return null;
      }
    })(),
  };
}

const ICON_SET = (dir) => [
  { src: `${dir}/icon-192.png`, sizes: '192x192', type: 'image/png' },
  { src: `${dir}/icon-512.png`, sizes: '512x512', type: 'image/png' },
  { src: `${dir}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

/**
 * Write a manifest that passes validation and Chrome's install checks.
 * @param {{ name: string, short_name?: string, description?: string, start_url?: string, id?: string, scope?: string,
 *   display?: string, theme_color?: string, background_color?: string, lang?: string, icons?: object[], iconsDir?: string,
 *   [key: string]: unknown }} options
 * @returns {string} pretty-printed JSON
 */
function generate(options = {}) {
  const { name, iconsDir = '/icons', icons, ...rest } = options;
  if (!name || typeof name !== 'string') throw new Error('generate() needs a "name", for example generate({ name: "My App" }).');
  const m = {
    name,
    ...(rest.short_name ?? (name.length <= 12 ? name : undefined) ? { short_name: rest.short_name ?? name } : {}),
    ...(rest.description ? { description: rest.description } : {}),
    id: rest.id ?? '/',
    start_url: rest.start_url ?? '/',
    ...(rest.scope ? { scope: rest.scope } : {}),
    display: rest.display ?? 'standalone',
    background_color: rest.background_color ?? '#ffffff',
    theme_color: rest.theme_color ?? '#ffffff',
    ...(rest.lang ? { lang: rest.lang } : {}),
    icons: icons ?? ICON_SET(iconsDir.replace(/\/+$/, '')),
  };
  for (const [k, v] of Object.entries(rest)) if (!(k in m) && v !== undefined) m[k] = v;
  return `${JSON.stringify(m, null, 2)}\n`;
}

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * The HTML tags that go in <head> for a manifest.
 * @param manifest JSON text or an object
 * @param {{ href?: string, appleTouchIcon?: string }} [options]
 */
function htmlTags(manifest, { href = '/site.webmanifest', appleTouchIcon } = {}) {
  const m = typeof manifest === 'string' ? JSON.parse(manifest) : manifest ?? {};
  const tags = [`<link rel="manifest" href="${escapeAttr(href)}">`];
  if (isColor(m.theme_color)) tags.push(`<meta name="theme-color" content="${escapeAttr(m.theme_color)}">`);
  if (appleTouchIcon) tags.push(`<link rel="apple-touch-icon" href="${escapeAttr(appleTouchIcon)}">`);
  return tags.join('\n');
}

Object.assign(module.exports, { DISPLAY, DISPLAY_OVERRIDE, ORIENTATION, isColor, parseSizes, parse, validate, generate, htmlTags });
