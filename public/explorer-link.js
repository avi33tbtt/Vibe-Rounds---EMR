'use strict';
// S8.08a: "Explore" link to the VCC visual explorer at one concept. Only the code is in the address. PROTOTYPE. Synthetic data only.
let explorerUrl;   // undefined: not asked yet (a failed request is asked again); null: not configured
async function explorerBaseUrl() {
  if (explorerUrl === undefined) {
    const r = await api('/explorer').catch(() => null);
    if (r && r.status === 200) explorerUrl = r.body.url;
  }
  return explorerUrl || null;
}

function explorerLink(base, code, name) {
  if (!base || !code) return [];
  const a = document.createElement('a');
  a.href = `${base}/graph.html?q=${encodeURIComponent(code)}`;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = 'Explore';
  a.setAttribute('aria-label', `Explore ${name || code} in the connectome (opens a new tab)`);
  return [a];
}
