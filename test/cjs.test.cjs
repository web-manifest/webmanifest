// The CommonJS build must behave exactly like the ES modules.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const cjs = require('webmanifest');
const cjsNode = require('webmanifest/node');

const SAMPLE = '{"name":"Acme","start_url":"/","display":"standalone","icons":[{"src":"/i.png","sizes":"512x512"}],"bogus":1}';

test('require() exposes the full API', () => {
  for (const name of ['parse', 'validate', 'generate', 'htmlTags', 'isColor', 'parseSizes', 'check', 'findManifestLink', 'imageSize', 'pageUrl']) {
    assert.equal(typeof cjs[name], 'function', name);
  }
  for (const name of ['generateIcons', 'decodePng', 'encodePng', 'resize', 'placeOnSquare', 'encodeIco', 'validate']) {
    assert.equal(typeof cjsNode[name], 'function', `node: ${name}`);
  }
});

test('CommonJS and ES module builds give identical results', async () => {
  const esm = await import('webmanifest');
  assert.deepEqual(cjs.validate(SAMPLE), esm.validate(SAMPLE));
  assert.deepEqual(cjs.parse(SAMPLE, { manifestUrl: 'https://a.com/m.json' }), esm.parse(SAMPLE, { manifestUrl: 'https://a.com/m.json' }));
  assert.equal(cjs.generate({ name: 'A' }), esm.generate({ name: 'A' }));
  const img = { width: 2, height: 2, data: new Uint8Array(16).fill(99) };
  assert.deepEqual(cjsNode.encodePng(img), (await import('webmanifest/node')).encodePng(img));
});
