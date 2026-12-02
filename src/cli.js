#!/usr/bin/env node
import { readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { check, generate, generateIcons, htmlTags, parse, validate } from './node.js';

const HELP = `webmanifest: check, validate and generate web app manifests (manifest.json and site.webmanifest)

Usage:
  webmanifest check <site>                 Is the site installable? Finds the manifest and loads every icon
  webmanifest validate <file | URL>        Find mistakes in a manifest
  webmanifest icons <logo.png> [options]   Make every icon size, plus favicon.ico, from one PNG
  webmanifest generate --name <name> [options]   Write a manifest
  webmanifest parse <file | URL>           Print the manifest the way browsers read it (JSON)
  webmanifest tags [file]                  Print the HTML tags for <head>

Icons options:
  -o, --out <dir>          Folder for the icons (default: icons)
  --background <#hex>      Color behind the maskable and Apple icons (default #ffffff)
  --manifest <file>        Also write a manifest that uses the icons (or update it)

Generate options:
  --name <text>  --short-name <text>  --description <text>
  --theme-color <#hex>  --background-color <#hex>  --display <standalone|fullscreen|minimal-ui|browser>
  --start-url <url>  --lang <en>  --icons-dir <url path, default /icons>
  -o, --out <file>         Write to a file instead of the terminal

Examples:
  npx webmanifest check example.com
  npx webmanifest icons logo.png -o public/icons --manifest public/site.webmanifest --name "Acme"
  npx webmanifest validate public/site.webmanifest
`;

const FLAGS = {
  '--name': 'name', '--short-name': 'short_name', '--description': 'description', '--theme-color': 'theme_color',
  '--background-color': 'background_color', '--display': 'display', '--start-url': 'start_url', '--lang': 'lang',
  '--icons-dir': 'iconsDir', '--background': 'background', '--manifest': 'manifest', '-o': 'out', '--out': 'out', '--href': 'href',
};

function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (FLAGS[a]) opts[FLAGS[a]] = argv[++i];
    else if (a === '--no-icons') opts.noIcons = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else opts._.push(a);
  }
  return opts;
}

/** The URL path a file will have on the site: public/icons -> /icons, ./site.webmanifest -> /site.webmanifest */
function urlPathFor(path) {
  const p = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const m = /(?:^|\/)(?:public|static|dist|www|out|build)\/(.+)$/.exec(p);
  if (m) return `/${m[1]}`;
  if (!/^([a-z]:)?\//i.test(p)) return `/${p.replace(/^\.\//, '')}`;
  return `/${p.split('/').pop()}`;
}

const isUrl = (s) => /^https?:\/\//i.test(s);
const exists = async (p) => stat(p).then((s) => s.isFile(), () => false);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function readSource(input) {
  if (await exists(input)) return { text: await readFile(input, 'utf8') };
  if (isUrl(input)) {
    const res = await fetch(input, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Could not fetch ${input} (HTTP ${res.status})`);
    return { text: await res.text(), manifestUrl: res.url || input };
  }
  throw new Error(`File not found: ${input}${/^[\w.-]+\.[a-z]{2,}$/i.test(input) ? `. To check a website, run "webmanifest check ${input}".` : ''}`);
}

function printIssues({ errors, warnings }) {
  for (const e of errors) console.log(`  ✖ ${e.path ?? (e.line ? `line ${e.line}` : 'manifest')}: ${e.message}`);
  for (const w of warnings) console.log(`  ⚠ ${w.path ?? 'manifest'}: ${w.message}`);
}

function printInstall(install, { all = false } = {}) {
  if (!install.length) return;
  const failed = install.filter((c) => !c.ok);
  if (!failed.length) console.log(`  ✔ Installable: passes all ${install.length} of Chrome's install checks`);
  else console.log(`  ✖ Not installable: fails ${failed.length} of Chrome's ${install.length} install checks`);
  for (const c of all ? install : failed) console.log(`    ${c.ok ? '✔' : '✖'} ${c.message}`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = parseArgs(rest);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || opts.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const target = opts._[0];

  if (cmd === 'generate') {
    const { _, out, json, help, noIcons, background, manifest, href, ...fields } = opts;
    const text = generate(fields);
    if (out) {
      await writeFile(out, text);
      console.error(`✔ Wrote ${out}`);
    } else process.stdout.write(text);
    return 0;
  }

  if (cmd === 'tags') {
    const m = target ? JSON.parse((await readSource(target)).text) : {};
    console.log(htmlTags(m, { href: opts.href ?? (target && !isUrl(target) ? urlPathFor(target) : '/site.webmanifest') }));
    return 0;
  }

  if (!target) throw new Error(`"${cmd}" needs a ${cmd === 'icons' ? 'PNG file' : cmd === 'check' ? 'site' : 'file or URL'}. Run "webmanifest --help".`);

  if (cmd === 'icons') {
    const dir = opts.out ?? 'icons';
    const urlPrefix = opts.iconsDir ?? urlPathFor(dir);
    const r = await generateIcons(target, dir, { background: opts.background ?? '#ffffff', urlPrefix });
    console.error(`✔ Wrote ${r.files.length} icons to ${dir}: ${r.files.map((f) => f.replace(/\\/g, '/').split('/').pop()).join(', ')}`);
    for (const w of r.warnings) console.error(`⚠ ${w}`);
    if (opts.manifest) {
      let current = {};
      if (await exists(opts.manifest)) current = JSON.parse(await readFile(opts.manifest, 'utf8'));
      const name = opts.name ?? current.name;
      if (!name) throw new Error(`Add --name "My App" so the manifest has a name.`);
      const fields = Object.fromEntries(Object.entries({ short_name: opts.short_name, description: opts.description, theme_color: opts.theme_color, background_color: opts.background_color ?? opts.background, display: opts.display, start_url: opts.start_url, lang: opts.lang }).filter(([, v]) => v !== undefined));
      await writeFile(opts.manifest, generate({ ...current, ...fields, name, icons: r.icons }));
      console.error(`✔ Wrote ${opts.manifest}`);
    }
    console.log(`\nAdd to <head>:\n${htmlTags(opts.manifest ? JSON.parse(await readFile(opts.manifest, 'utf8')) : {}, { href: opts.manifest ? urlPathFor(opts.manifest) : '/site.webmanifest', appleTouchIcon: `${urlPrefix.replace(/\/+$/, '')}/apple-touch-icon.png` })}\n<link rel="icon" href="${urlPrefix.replace(/\/+$/, '')}/favicon.ico" sizes="48x48">`);
    return 0;
  }

  if (cmd === 'check') {
    const r = await check(target, { icons: !opts.noIcons });
    if (opts.json) {
      process.stdout.write(JSON.stringify(r, null, 2) + '\n');
      return r.valid ? 0 : 1;
    }
    console.log(r.page ?? r.site);
    if (r.manifestUrl) console.log(`  Manifest: ${r.manifestUrl}${r.status ? `  (HTTP ${r.status}${r.contentType ? `, ${r.contentType.split(';')[0]}` : ''})` : ''}`);
    if (r.data) {
      const ok = r.icons.filter((i) => i.ok).length;
      console.log(`  ${r.valid ? '✔ Valid manifest' : `✖ ${count(r.errors.length, 'error')}`}: ${r.data.name ?? r.data.short_name ?? '(no name)'}, ${count(r.data.icons.length, 'icon')}${r.icons.length ? ` (${ok} loaded)` : ''}`);
    }
    printIssues({ errors: r.errors, warnings: [] });
    if (r.warnings.length) {
      const paths = [...new Set(r.warnings.map((w) => w.path ?? 'manifest'))];
      console.log(`  ⚠ ${count(r.warnings.length, 'warning')}: ${paths.join(', ')}`);
    }
    printInstall(r.install);
    return r.valid && r.installable ? 0 : 1;
  }

  const src = await readSource(target);

  if (cmd === 'validate') {
    const r = validate(src.text, { manifestUrl: src.manifestUrl });
    if (r.valid) console.log(`✔ Valid manifest${r.warnings.length ? ` (${count(r.warnings.length, 'warning')})` : ''}`);
    else console.log(`✖ Invalid manifest: ${count(r.errors.length, 'error')}`);
    printIssues(r);
    printInstall(r.install, { all: true });
    return r.valid ? 0 : 1;
  }

  if (cmd === 'parse') {
    process.stdout.write(JSON.stringify(parse(src.text, { manifestUrl: src.manifestUrl }), null, 2) + '\n');
    return 0;
  }

  throw new Error(`Unknown command "${cmd}". Run "webmanifest --help".`);
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`✖ ${e.message}`);
    process.exit(2);
  },
);
