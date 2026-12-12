'use strict';
// S14.02: npm run content:install -- <Marketplace folder> [target folder]. PROTOTYPE. Synthetic data only. Not for clinical use.
const path = require('node:path');
const { installContent, ContentError } = require('../src/context/content');

const [from, to = path.join(__dirname, '..', 'content', 'installed')] = process.argv.slice(2);
if (!from) { console.error('usage: npm run content:install -- <Marketplace folder> [target folder]'); process.exit(2); }
try {
  const { entries } = installContent(path.resolve(from), path.resolve(to));
  const count = {};
  for (const e of entries) count[e.type] = (count[e.type] || 0) + 1;
  console.log('installed into ' + path.resolve(to) + ': ' + JSON.stringify(count));
} catch (e) {
  if (!(e instanceof ContentError)) throw e;
  console.error('refused, nothing changed: ' + e.message);
  process.exit(1);
}
