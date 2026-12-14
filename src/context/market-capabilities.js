'use strict';
// S28.02 (W100): what this EMR can run, and why it cannot install something that needs more. PROTOTYPE. Synthetic data only. Not for clinical use.
//   unsupported(item) -> words, or null. item = { id, type, runtime?, json? }; what the list entry and the file require are added together.
// The EMR has no rule evaluation and no agent runtime today. This holds in demo mode too: demo relaxes trust, not what the EMR can do.
// 'rule-eval' goes into EMR_CAPABILITIES with S28.06, when the EMR really evaluates rules.
const EMR_CAPABILITIES = [];
const NEEDS = { 'clinical-rule': ['rule-eval'], 'agentic-workflow': ['agent-exec'], hybrid: ['rule-eval', 'agent-exec'] };   // by type, even when the file names none

const listOf = (r) => (r === undefined ? [] : r && Array.isArray(r.requires) ? r.requires.map(String) : ['(unreadable runtime)']);

function unsupported(item) {
  const missing = [...new Set([...(NEEDS[item.type] || []), ...listOf(item.runtime), ...listOf(item.json && item.json.runtime)])].filter((c) => !EMR_CAPABILITIES.includes(c));
  return missing.length ? `${item.id} needs ${missing.join(' and ')}, which this EMR does not have yet; it cannot be installed` : null;
}

module.exports = { unsupported, EMR_CAPABILITIES, NEW_TYPES: Object.keys(NEEDS) };
