<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/web-manifest/webmanifest/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/web-manifest/webmanifest/main/assets/logo.svg" alt="webmanifest logo" width="96" height="96">
</picture>

# webmanifest

### Check, validate and generate web app manifests

See if any website is installable, find mistakes in `manifest.json` and `site.webmanifest` files,<br>
and make every icon your app needs from one PNG. One tiny package, no dependencies.

[![CI](https://github.com/web-manifest/webmanifest/actions/workflows/ci.yml/badge.svg)](https://github.com/web-manifest/webmanifest/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/webmanifest.svg)](https://www.npmjs.com/package/webmanifest)
[![W3C spec](https://img.shields.io/badge/W3C-Web%20App%20Manifest-0891b2.svg)](https://www.w3.org/TR/appmanifest/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-green.svg)](LICENSE)

**check** · **validate** · **icons** · **generate** · **parse** · **installable** · **CLI** · **no dependencies**

[Download](#%EF%B8%8F-download-a-sample-manifest) · [Command line](#%EF%B8%8F-command-line) · [JavaScript](#-javascript--typescript) · [Icons](#%EF%B8%8F-icons-from-one-png) · [Install checklist](#-the-install-checklist) · [Validation rules](#-validation-rules) · [Contribute](#-contributing) · [Sponsor](#-sponsors)

⭐ **Star this repo** if it helps &nbsp;·&nbsp; 🐞 **[Found a problem?](https://github.com/web-manifest/webmanifest/issues/new?template=bug.yml)** &nbsp;·&nbsp; 💖 **[Sponsor the project](#-sponsors)**

</div>

---

## What is webmanifest?

webmanifest is a free, open toolkit for web app manifests. It **checks** any website: finds its manifest, loads every icon and compares its real size, and runs Chrome's install checklist. It **validates** manifests against the [W3C spec](https://www.w3.org/TR/appmanifest/) with clear messages, **generates** new ones, and makes **every icon** an app needs (including maskable icons and `favicon.ico`) from one PNG, without native dependencies. It runs as a command-line tool or as a library in Node.js, Deno, Bun, browsers and edge runtimes.

<p align="center">
  <img src="https://raw.githubusercontent.com/web-manifest/webmanifest/main/assets/screenshot-cli.png" alt="Terminal: checking squoosh.app (installable) and github.com (not installable), then generating icons and a manifest from logo.png" width="820">
</p>

## 💡 What is a web app manifest?

A web app manifest is a small JSON file that tells browsers how your site behaves when it's installed as an app: its name, icons, colors and start page. Pages link to it from `<head>`:

```html
<link rel="manifest" href="/site.webmanifest">
```

```json
{
  "name": "Acme Widgets",
  "short_name": "Acme",
  "id": "/",
  "start_url": "/",
  "display": "standalone",
  "theme_color": "#0f172a",
  "background_color": "#ffffff",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

**`manifest.json` or `site.webmanifest`?** Same file, two names. `.webmanifest` is the official extension; `manifest.json` is the older, common one. Browsers read both, and so does this tool.

## ⬇️ Download a sample manifest

No install needed. Download a file, change the example values (name, colors, URLs), and put it in your site's public folder. Every sample passes validation and Chrome's install checks.

| File | What it is | Download |
|---|---|---|
| **`site.webmanifest`** | A complete manifest with every recommended field: names, description, colors, icons, screenshots, shortcuts and categories | [View](examples/site.webmanifest) · [⬇ Download](https://raw.githubusercontent.com/web-manifest/webmanifest/main/examples/site.webmanifest) |
| **`manifest.json`** | The same manifest under the older, common file name | [View](examples/manifest.json) · [⬇ Download](https://raw.githubusercontent.com/web-manifest/webmanifest/main/examples/manifest.json) |
| **`minimal.webmanifest`** | Only what's needed to be installable | [View](examples/minimal.webmanifest) · [⬇ Download](https://raw.githubusercontent.com/web-manifest/webmanifest/main/examples/minimal.webmanifest) |
| **`head.html`** | The tags to add to your pages' `<head>` | [View](examples/head.html) · [⬇ Download](https://raw.githubusercontent.com/web-manifest/webmanifest/main/examples/head.html) |
| **`icons/`** | Sample icons the manifests use: 192, 512, maskable 512, Apple touch icon and `favicon.ico` | [View folder](examples/icons) |

Or from the command line:

```sh
curl -o site.webmanifest https://raw.githubusercontent.com/web-manifest/webmanifest/main/examples/site.webmanifest
```

Replace the sample icons with your own: `npx webmanifest icons your-logo.png -o public/icons`. The screenshot paths in the complete sample are placeholders; point them at real screenshots of your app, or remove them.

## ⌨️ Command line

No install needed:

```sh
# Is a website installable? Finds the manifest, loads every icon, runs Chrome's checklist.
npx webmanifest check example.com

# Find mistakes in a manifest file or URL (exit code 1 when there are errors, handy in CI)
npx webmanifest validate public/site.webmanifest

# Make every icon from one PNG, and write or update the manifest to use them
npx webmanifest icons logo.png -o public/icons --manifest public/site.webmanifest --name "Acme"

# Write a manifest
npx webmanifest generate --name "Acme Widgets" --short-name Acme --theme-color "#0f172a" -o public/site.webmanifest

# Print the manifest the way browsers read it (URLs resolved, defaults filled in)
npx webmanifest parse https://example.com/site.webmanifest

# Print the HTML tags for <head>
npx webmanifest tags public/site.webmanifest
```

| Option | Used with | Meaning |
|---|---|---|
| `-o, --out <dir>` | icons | Folder for the icons (default `icons`) |
| `--background <#hex>` | icons | Color behind the maskable and Apple icons (default `#ffffff`) |
| `--manifest <file>` | icons | Also write a manifest that uses the icons, or update an existing one |
| `--name`, `--short-name`, `--description` | generate, icons | App names and description |
| `--theme-color`, `--background-color` | generate, icons | Colors |
| `--display`, `--start-url`, `--lang` | generate, icons | Other manifest fields |
| `--icons-dir <path>` | generate, icons | Where the icons are served from (default `/icons`) |
| `-o, --out <file>` | generate | Write to a file instead of the terminal |
| `--json`, `--no-icons` | check | Print JSON; skip loading icons |

## 📦 JavaScript / TypeScript

```sh
npm install webmanifest
```

```js
import { validate, parse, generate, htmlTags, check } from 'webmanifest';

// Find mistakes, and see if it's installable
const { valid, installable, errors, warnings, install } = validate(json);
// errors: [{ path: 'icons[1].sizes', message: '"sizes" must look like "192x192" or "any". Got "512".' }]
// install: [{ id: 'icon-512', ok: false, message: 'Has an icon of at least 512x512 (purpose "any")' }, ...]

// Read it the way browsers do: URLs resolved, defaults applied, invalid values dropped
const manifest = parse(json, { manifestUrl: 'https://example.com/site.webmanifest' });

// Write one
const text = generate({ name: 'Acme Widgets', short_name: 'Acme', theme_color: '#0f172a' });
const tags = htmlTags(text);   // <link rel="manifest" …> and <meta name="theme-color" …>

// Check any website: finds the manifest, loads every icon and compares its real size
const report = await check('example.com');   // { valid, installable, errors, warnings, install, icons, data }
```

**CommonJS works too:** `const { validate } = require('webmanifest');`

### Next.js example

```js
// app/site.webmanifest/route.js
import { generate } from 'webmanifest';

export function GET() {
  const text = generate({ name: 'Acme Widgets', short_name: 'Acme', theme_color: '#0f172a' });
  return new Response(text, { headers: { 'Content-Type': 'application/manifest+json' } });
}
```

## 🖼️ Icons from one PNG

```js
import { generateIcons } from 'webmanifest/node';

const { files, icons, warnings } = await generateIcons('logo.png', 'public/icons', { background: '#0f172a' });
// icons: ready to put in your manifest's "icons"
```

| File | Size | Used by |
|---|---|---|
| `icon-192.png` | 192x192 | Android home screen, Chrome install |
| `icon-512.png` | 512x512 | Splash screen, install dialog |
| `icon-maskable-512.png` | 512x512 | Android adaptive icons: the logo sits in the safe zone on your background color |
| `apple-touch-icon.png` | 180x180 | iPhone and iPad home screen (solid background, since iOS doesn't do transparency) |
| `favicon.ico` | 16, 32, 48 | Browser tabs and bookmarks |

Start from a square PNG of 512x512 or larger. Resizing is alpha-correct, so transparent edges stay clean. It uses a built-in PNG encoder, so there's no `sharp` or other native module to install.

## ✅ The install checklist

`check()` and `validate()` report Chrome's rules for showing the "Install app" button:

| Check | Why |
|---|---|
| A `name` or `short_name` | Shown under the icon |
| An icon of at least 192x192 with purpose `any` | Home screen icon |
| An icon of at least 512x512 with purpose `any` | Splash screen and install dialog |
| A `start_url` | The page the app opens |
| `display` is `standalone`, `fullscreen` or `minimal-ui` (or `window-controls-overlay` via `display_override`) | The app opens in its own window |
| `prefer_related_applications` is not `true` | Otherwise Chrome suggests your native app instead |
| Served over HTTPS (`check` only) | Required for installing |

`check()` goes further than reading the file: it **loads every icon**, reads its real size from the image, and only counts icons that actually load.

## 🔎 Validation rules

| Errors (browsers reject or ignore the value) | Warnings (works, but incomplete or risky) |
|---|---|
| Invalid JSON, with the line number and a hint (trailing commas, comments) | No `short_name`, or one longer than 12 characters |
| An HTML page served instead of the manifest | No `description`, `theme_color`, `background_color` or `id` |
| Misspelled members (`shortName`, `theme_colour`, `start-url`) | No maskable icon |
| Unknown `display`, `orientation` or `dir` values | No `screenshots` for the richer install dialog |
| Colors that aren't valid CSS colors | `"purpose": "any maskable"` on one icon |
| Icons without `src`, or with `sizes` like `"512"` | Icon `type` that doesn't match the file, missing `sizes` |
| Bad icon `type` or `purpose`, screenshot `form_factor` | Icons whose real size differs from `sizes` (`check`) |
| `start_url` outside `scope` or on another site | Served with the wrong content type (`check`) |
| Icons that fail to load (`check`) | Unknown members |

## ⚠️ Good to know

- **`check` finds the manifest** through the page's `<link rel="manifest">`. If there's none, it tries `/manifest.json`, `/site.webmanifest` and `/manifest.webmanifest`, and tells you to add the link.
- **The checklist follows Chrome,** which decides when the "Install app" button appears. Safari and Firefox are more relaxed.
- **Requests identify themselves** with the user-agent `webmanifest (+https://github.com/web-manifest/webmanifest)`.

## 🤝 Contributing

Real manifests that get a wrong result, PNGs that don't convert well, framework integrations and docs are all very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

### Contributors

<a href="https://github.com/web-manifest/webmanifest/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=web-manifest/webmanifest" alt="Contributors" />
</a>

## 💖 Sponsors

webmanifest is free and always will be. It's part of the [AI Bots DB](https://aibotsdb.com) family, and sponsorships support all of its projects.

| | Who | You get |
|---|---|---|
| ☕ **Individuals** | Any amount, monthly or one-time | Our thanks, a sponsor badge on your GitHub profile, and your name in this README |
| 🚀 **Companies** | Teams that ship installable web apps | Your logo in this README and on [aibotsdb.com](https://aibotsdb.com), with a link to your website |
| 🏛️ **Founding sponsors** | The first companies to back the project | A large logo at the top of this README and the website, and a say in the roadmap |

**[Become a sponsor →](https://aibotsdb.com/sponsors)**

## 🧩 The family

| Project | Job |
|---|---|
| **webmanifest** | Make your site **installable** as an app |
| **[robots-dot-txt](https://github.com/robots-dot-txt/robots.txt)** | Tell crawlers what they may **visit** |
| **[llms-dot-txt](https://github.com/llms-dot-txt/llms-txt)** | Tell AI assistants what to **read** |
| **[AI Bots DB](https://github.com/ai-bots-db/ai-bots-db)** | Know **which** AI bots visit, and block the ones you don't want |
| **[user-agents.txt](https://github.com/user-agents-txt/user-agents.txt)** | Recognize **every** kind of bot in your traffic |

## License

[MIT](LICENSE). The Web App Manifest is a [W3C specification](https://www.w3.org/TR/appmanifest/); this project is an independent implementation.
