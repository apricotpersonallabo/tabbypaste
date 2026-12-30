import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const readSource = path => readFile(new URL(path, import.meta.url), 'utf8');

test('options displays the installed manifest version above the support link', async () => {
  const html = await readSource('../../src/options.html');
  const script = await readSource('../../src/options.js');
  assert.match(html, /data-i18n="optionsExtensionVersion"/);
  assert.ok(html.indexOf('id="extensionVersion"') >= 0);
  assert.ok(html.indexOf('id="extensionVersion"') < html.indexOf('data-i18n="supportSite"'));
  assert.match(script, /getElementById\('extensionVersion'\)\.textContent = chrome\.runtime\.getManifest\(\)\.version/);
});

test('version label is translated in every locale', async () => {
  const locales = new URL('../../src/_locales/', import.meta.url);
  for (const locale of await readdir(locales)) {
    const messages = JSON.parse(await readFile(new URL(`${locale}/messages.json`, locales), 'utf8'));
    assert.ok(messages.optionsExtensionVersion?.message, locale);
  }
});
