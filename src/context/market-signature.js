'use strict';
// S25.05c: what the release signature of a Marketplace source says. PROTOTYPE. Synthetic data only. Not for clinical use.
//   releaseSignature(source, lists, trustedFile) -> { state: 'verified'|'unsigned'|'tampered'|'not-trusted'|'unchecked', words, publisher? }
// A trusted key names the publisher it belongs to: { keyId, publisher, publicKeyPem, status }. verified carries that publisher (S25.06a).
// It only reports. Refusing by mode (demo/testing, regular) is S25.06. The trusted keys are the EMR's own file, never the source's:
// a publisher cannot declare itself trusted. A signature shows who published the files, not that the content is safe or reviewed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const WORDS = {
  verified: 'The release signature is good and its key is trusted by this EMR. This does not mean the content is reviewed.',
  unsigned: 'This Marketplace source is not signed: nobody can tell who published these files.',
  tampered: 'The signature check failed: the files differ from what was signed, or the signature is damaged.',
  'not-trusted': 'This source is signed with a key that this EMR does not trust.',
  unchecked: 'This source carries a signature, but this EMR has no list of trusted keys, so it was not checked.',
};
const say = (state) => ({ state, words: WORDS[state] });
const read = (f) => { try { return fs.readFileSync(f); } catch { return undefined; } };
const json = (b) => { try { return JSON.parse(b); } catch { return undefined; } };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// lists: Map of list path -> the bytes the sync actually read, so what is judged is what is cached.
function releaseSignature(source, lists, trustedFile) {
  const release = read(path.join(source, 'release.json')), sigText = read(path.join(source, 'release.sig.json'));
  if (!release && !sigText) return say('unsigned');
  const sig = json(sigText), body = json(release);
  if (!release || !sig || sig.algorithm !== 'ed25519' || typeof sig.signature !== 'string' || !body || !Array.isArray(body.files)) return say('tampered');
  for (const rel of ['index.json', 'install-list.json', 'encyclopedia/index.json', 'fhir/manifest.json', 'refresh.json']) {
    const bytes = lists.get(rel) || read(path.join(source, rel));
    const entry = body.files.find((f) => f && f.path === rel);
    if (!entry || !bytes || sha(bytes) !== entry.sha256) return say('tampered');
  }
  const keys = json(trustedFile && read(trustedFile));
  if (!keys || !Array.isArray(keys.keys)) return say('unchecked');
  const key = keys.keys.find((k) => k && k.keyId === sig.keyId && k.status === 'active');
  if (!key) return say('not-trusted');
  try {
    if (!crypto.verify(null, release, crypto.createPublicKey(key.publicKeyPem), Buffer.from(sig.signature, 'base64'))) return say('tampered');
    if (key.publisher && key.publisher !== body.publisher) return say('not-trusted');   // one publisher cannot sign for another
    return { ...say('verified'), ...(key.publisher ? { publisher: key.publisher } : {}) };
  } catch { return say('tampered'); }
}

module.exports = { releaseSignature };
