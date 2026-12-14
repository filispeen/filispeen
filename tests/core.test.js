import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TINT_PRESETS,
  parseTintColor,
  computeContrastForeground,
  contrastRatio,
} from '../src/config.js';
import { detectInitialLang, LANG_STORAGE_KEY } from '../src/i18n.js';
import { PROJECTS, filterProjects, getProjectById } from '../src/projects.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => { store.set(key, String(val)); },
    removeItem: (key) => { store.delete(key); },
  };
}

test('parseTintColor handles presets, hex (3/6 with or without #), rgb(), CSV strings, arrays, and fallback', () => {
  assert.deepEqual(parseTintColor('amber').rgb, [...TINT_PRESETS.amber]);
  assert.deepEqual(parseTintColor('GREEN').rgb, [...TINT_PRESETS.green]);
  assert.deepEqual(parseTintColor('cyan').rgb, [...TINT_PRESETS.cyan]);

  assert.deepEqual(parseTintColor('#f50').rgb, [255, 85, 0]);
  assert.deepEqual(parseTintColor('f50').rgb, [255, 85, 0]);
  assert.deepEqual(parseTintColor('#ff5500').rgb, [255, 85, 0]);
  assert.deepEqual(parseTintColor('ff5500').rgb, [255, 85, 0]);

  assert.deepEqual(parseTintColor('rgb(12, 200, 90)').rgb, [12, 200, 90]);
  assert.deepEqual(parseTintColor('rgba(12, 200, 90, 0.7)').rgb, [12, 200, 90]);
  assert.deepEqual(parseTintColor('12, 200, 90').rgb, [12, 200, 90]);
  assert.deepEqual(parseTintColor([255, 85, 0]).rgb, [255, 85, 0]);
  assert.deepEqual(parseTintColor([0.2, 0.8, 1.0]).rgb, [51, 204, 255]);

  // Invalid values fall back safely to amber
  assert.deepEqual(parseTintColor('not-a-color').rgb, [...TINT_PRESETS.amber]);
  assert.deepEqual(parseTintColor('').rgb, [...TINT_PRESETS.amber]);
  assert.deepEqual(parseTintColor(null).rgb, [...TINT_PRESETS.amber]);
  assert.deepEqual(parseTintColor([NaN, 10, 20]).rgb, [...TINT_PRESETS.amber]);
});

test('computeContrastForeground picks WCAG-compliant dark or light text', () => {
  assert.equal(computeContrastForeground([255, 255, 255]), '#050506');
  assert.equal(computeContrastForeground([255, 230, 80]), '#050506');
  assert.equal(computeContrastForeground([...TINT_PRESETS.amber]), '#050506');
  assert.equal(computeContrastForeground([20, 40, 180]), '#f4f4f6');
  assert.equal(computeContrastForeground([90, 30, 160]), '#f4f4f6');
  assert.equal(computeContrastForeground([34, 68, 255]), '#f4f4f6');

  // Verify presets achieve >= 4.5:1 contrast with computed foreground
  for (const rgb of Object.values(TINT_PRESETS)) {
    const fg = computeContrastForeground(rgb);
    const fgRgb = fg === '#050506' ? [5, 5, 6] : [244, 244, 246];
    assert.ok(contrastRatio(rgb, fgRgb) >= 4.5, `Expected >=4.5 contrast for ${rgb}`);
  }
});

test('detectInitialLang resolves browser language and respects saved localStorage override', () => {
  assert.equal(
    detectInitialLang({
      storage: createMemoryStorage(),
      navigatorObj: { languages: ['uk-UA', 'en-US'] },
    }),
    'uk',
  );

  assert.equal(
    detectInitialLang({
      storage: createMemoryStorage(),
      navigatorObj: { languages: ['de-DE', 'en-US'] },
    }),
    'en',
  );

  assert.equal(
    detectInitialLang({
      storage: createMemoryStorage({ [LANG_STORAGE_KEY]: 'en' }),
      navigatorObj: { languages: ['uk-UA', 'en-US'] },
    }),
    'en',
  );

  // Storage throwing errors does not crash detection
  const brokenStorage = {
    getItem() { throw new Error('SecurityError'); },
  };
  assert.equal(
    detectInitialLang({
      storage: brokenStorage,
      navigatorObj: { language: 'uk' },
    }),
    'uk',
  );
});

test('projects catalog has 4 bilingual projects all dated 2026 and filterProjects works accurately', () => {
  assert.equal(PROJECTS.length, 4);
  for (const p of PROJECTS) {
    assert.equal(p.year, '2026');
    assert.ok(p.shortDesc.en && p.shortDesc.uk);
    assert.ok(p.fullDesc.en && p.fullDesc.uk);
    assert.ok(p.highlights.en.length >= 3 && p.highlights.uk.length >= 3);
    assert.ok(p.asciiBanner.length > 10 && p.asciiArch.length > 10);
  }

  assert.equal(getProjectById('pear-rs'), null);
  assert.equal(getProjectById('cmdrsins'), null);

  assert.equal(filterProjects({ category: 'all' }).length, 4);
  assert.equal(filterProjects({ category: 'gfx' }).length, 2);
  assert.equal(filterProjects({ category: 'lua' }).length, 1);
  assert.equal(filterProjects({ category: 'web' }).length, 1);

  // Localized search works in Ukrainian and English
  assert.equal(filterProjects({ query: 'корутинах', lang: 'uk' })[0]?.id, 'discord-lua');
  assert.equal(filterProjects({ query: 'DirectX', lang: 'en' })[0]?.id, 'edpe');
  assert.equal(filterProjects({ query: 'nonexistent-xyz' }).length, 0);
  assert.equal(getProjectById('EDPE')?.id, 'edpe');
});
