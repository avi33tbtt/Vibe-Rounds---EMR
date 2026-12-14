'use strict';
// S25.06a: which Marketplace content this EMR may install (D-25e). PROTOTYPE. Synthetic data only. Not for clinical use.
//   policyFrom({ mode?, minLevel? }) -> { mode: 'regular'|'demo', minLevel: 'reviewed'|'endorsed' }   anything unknown is the stricter choice
//   refusal(item, signature, policy) -> words, or null when the item may be installed
// regular (the default): a good signature from a trusted key that belongs to the item's publisher, and level reviewed or better.
// demo: everything installs, drafts and unsigned included. Both modes: a source that failed its signature check installs nothing.
// An ai-draft counts as draft whatever its status says: the governance plan is not decided (G1, 0 = unclear; D-26n).
const LEVELS = { reviewed: 1, published: 1, endorsed: 2 };

const policyFrom = ({ mode = process.env.EMR_MARKET_MODE, minLevel = process.env.EMR_MARKET_MIN_LEVEL } = {}) =>
  ({ mode: mode === 'demo' ? 'demo' : 'regular', minLevel: minLevel === undefined || minLevel === '' || minLevel === 'reviewed' ? 'reviewed' : 'endorsed' });

function refusal(item, signature, policy) {
  if (signature && signature.state === 'tampered') return signature.words + ' Nothing is installed from it, in any mode.';
  if (policy.mode === 'demo') return null;
  if (!signature) return 'the signature of this source has not been checked yet; sync first';
  if (signature.state !== 'verified') return signature.words + ' Regular mode installs only from a trusted publisher.';
  if (!signature.publisher || item.publisher !== signature.publisher) return `${item.id} does not name the trusted publisher of this source; regular mode does not install it`;
  const level = item.origin === 'ai-draft' ? 0 : LEVELS[item.status] || 0;
  if (level < LEVELS[policy.minLevel]) return `${item.id} is not ${policy.minLevel} yet; regular mode does not install it`;
  return null;
}

module.exports = { policyFrom, refusal };
