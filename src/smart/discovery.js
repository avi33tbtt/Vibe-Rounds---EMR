'use strict';
// S19.09b (W43): the body of /.well-known/smart-configuration. Pure. PROTOTYPE. Synthetic data only. Not for clinical use.
// It lists only what is built: `built` names the features. The route that serves it is mounted with the token endpoint (S19.09c), so it never points at an endpoint that does not exist.
// features: 'backend' (client_credentials with private_key_jwt), 'standalone' (authorization code, PKCE S256), 'ehr-launch', 'patient-context'.
const FEATURES = Object.freeze(['backend', 'standalone', 'ehr-launch', 'patient-context']);
const { SERVED_TYPES } = require('../fhir/capability');

function smartConfiguration({ base, built }) {
  if (typeof base !== 'string' || !/^https?:\/\/[^/?#]+(\/[^?#]*)?$/.test(base) || base.endsWith('/')) throw new Error('base must be the FHIR base URL without a trailing slash');
  const has = (f) => { if (!FEATURES.includes(f)) throw new Error('unknown feature ' + f); return built.includes(f); };
  const app = has('standalone') || has('ehr-launch');
  const scopes = ['system/*.rs', ...SERVED_TYPES.flatMap((t) => [`patient/${t}.rs`, `user/${t}.rs`])];
  const capabilities = ['permission-v2', ...(has('backend') ? ['client-confidential-asymmetric'] : []), ...(has('ehr-launch') ? ['launch-ehr'] : []),
    ...(has('standalone') ? ['launch-standalone'] : []), ...(has('patient-context') && has('ehr-launch') ? ['context-ehr-patient'] : []),
    ...(has('patient-context') && has('standalone') ? ['context-standalone-patient'] : []), ...(app ? ['client-public', 'client-confidential-asymmetric'] : [])];
  const grants = [...(has('backend') ? ['client_credentials'] : []), ...(app ? ['authorization_code'] : [])];
  if (!grants.length) throw new Error('nothing is built: no discovery document');
  return {
    ...(app ? { authorization_endpoint: `${base}/auth/authorize` } : {}),
    token_endpoint: `${base}/auth/token`,
    grant_types_supported: grants,
    token_endpoint_auth_methods_supported: ['private_key_jwt', ...(app ? ['none'] : [])],
    token_endpoint_auth_signing_alg_values_supported: ['RS384', 'ES384'],
    scopes_supported: [...(has('ehr-launch') ? ['launch'] : []), ...(has('standalone') && has('patient-context') ? ['launch/patient'] : []), ...scopes.filter((s) => app || s.startsWith('system/'))],
    response_types_supported: app ? ['code'] : [],
    ...(app ? { code_challenge_methods_supported: ['S256'] } : {}),
    capabilities: [...new Set(capabilities)],
  };
}

module.exports = { smartConfiguration, FEATURES };
