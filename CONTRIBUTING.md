# Contributing to webmanifest

Thanks for helping!

## Good first contributions

- **A real manifest that gets a wrong result.** Open an issue with the site or manifest URL and what you expected. If a browser disagrees with us, say what Chrome DevTools (Application > Manifest) shows.
- **A PNG that icons can't read or that comes out looking wrong.** Attach the image.
- **Integrations** for your framework (Next.js, Astro, Vite…), built on `generate()` and `generateIcons()`.
- **Docs and examples.**

## Development

No dependencies to install; Node.js 18+ is enough.

```sh
npm test           # all tests: core, PNG, web (with a local test server), CLI and CommonJS
npm run build      # regenerates cjs/ (CommonJS) and examples/ (sample files) from src/
npm run ci         # what CI runs: build check + tests
```

- Source lives in `src/` as ES modules. **Don't edit `cjs/` or `examples/`**; run `npm run build` after changing `src/` or `scripts/build-examples.mjs`.
- `src/core.js` must stay free of I/O so it runs everywhere. Network code goes in `src/web.js` (global `fetch` only), and Node.js-only code (files, `node:zlib`) in `src/png.js` and `src/node.js`.
- Every change needs a test. For validator changes, cite the [W3C spec](https://www.w3.org/TR/appmanifest/) or the browser's documentation.

## Validator philosophy

- **Errors** are values browsers reject or ignore, so the manifest doesn't do what its author meant.
- **Warnings** are values that work but are incomplete or risky, like a missing maskable icon.
- **The install checklist** follows Chrome's rules, because Chrome decides whether the "Install app" button appears.
- Messages say what's wrong **and** how to fix it, in plain words, with the path (like `icons[1].sizes`).
