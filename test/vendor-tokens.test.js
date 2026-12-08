'use strict';
// S1.02c: the vendored UI tokens equal the Case app's, carry the plan's accent colours, work in light and dark, and
// load nothing from outside (no CDN, no external fonts). No browser needed.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'vendor/ui-tokens.css'), 'utf8');
const pin = JSON.parse(fs.readFileSync(path.join(root, 'vendor/vendor-pin.json'), 'utf8'));

const begin = css.match(/^\/\* ---- BEGIN VERBATIM.*\*\/\n/m);
const a = css.search(/^\/\* ---- BEGIN VERBATIM/m), b = css.search(/^\/\* ---- END VERBATIM ---- \*\/$/m);
const block = a >= 0 && b > a ? css.slice(a + begin[0].length, b) : '';

test('the verbatim block matches the pinned checksum', () => {
  assert.ok(block, 'markers missing');
  const sha = crypto.createHash('sha256').update(block).digest('hex');
  assert.strictEqual(sha, pin.files['ui-tokens.css'].blockSha256, 'vendored block changed: re-sync from the Case app and update the pin on purpose');
});

const vars = (s) => Object.fromEntries([...s.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const darkAt = block.indexOf('@media (prefers-color-scheme: dark)');
const light = vars(block.slice(0, darkAt)), darkOnly = vars(block.slice(darkAt)), dark = { ...light, ...darkOnly };

test('plan tokens: accent #0d6b50, hover #0a553f, tint #e7f3ee; white panel in light mode', () => {
  assert.strictEqual(light.accent, '#0d6b50'); assert.strictEqual(light['accent-hover'], '#0a553f');
  assert.strictEqual(light['accent-tint'], '#e7f3ee'); assert.strictEqual(light.panel, '#fff');
});

test('dark mode redefines the colour tokens and keeps radius, spacing and shadows', () => {
  for (const k of ['bg', 'panel', 'text', 'muted', 'line', 'accent', 'accent-hover', 'accent-tint', 'on-accent']) {
    assert.ok(darkOnly[k], 'dark value missing: ' + k); assert.notStrictEqual(darkOnly[k], light[k], k);
  }
  for (const k of ['radius-sm', 'radius-md', 'space-1', 'space-4']) assert.strictEqual(dark[k], light[k]);
});

const lum = (hex) => {
  let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join('');
  const [r, g, bl] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
};
const contrast = (x, y) => { const [p, q] = [lum(x), lum(y)].sort((m, n) => n - m); return (p + 0.05) / (q + 0.05); };

test('text and button colours reach WCAG AA (4.5:1) in light and dark', () => {
  for (const [mode, t] of [['light', light], ['dark', dark]]) {
    for (const [fg, bg] of [['text', 'bg'], ['text', 'panel'], ['muted', 'panel'], ['on-accent', 'accent'], ['accent', 'panel']]) {
      const c = contrast(t[fg], t[bg]);
      assert.ok(c >= 4.5, `${mode}: ${fg} on ${bg} is ${c.toFixed(2)}:1`);
    }
  }
});

test('nothing is loaded from outside: no url(), @import or http links', () => {
  assert.ok(!/url\(|@import|https?:\/\//.test(block));
});
