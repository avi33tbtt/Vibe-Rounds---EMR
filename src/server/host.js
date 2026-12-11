'use strict';
// Which address the server listens on. PROTOTYPE. Synthetic data only. Not for clinical use.
// An explicit HOST always wins. On Render (RENDER is set) the default is 0.0.0.0, because Render finds the service
// through the container's public interface and never sees a server bound to loopback. Anywhere else it stays 127.0.0.1.
const listenHost = (env = process.env) => (env.HOST && env.HOST.trim()) || (env.RENDER ? '0.0.0.0' : '127.0.0.1');
// Host names the EMR answers to (S8.15g2, finding 8). EMR_ALLOWED_HOSTS is a comma list of names without ports; RENDER_EXTERNAL_HOSTNAME is added.
// With nothing set: loopback names only, except on Render (RENDER set) where the public name is not known here, so no check is made.
const allowedHostList = (env = process.env) => {
  const named = [...String(env.EMR_ALLOWED_HOSTS || '').split(','), env.RENDER_EXTERNAL_HOSTNAME || ''].map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (named.length) return [...new Set([...named, 'localhost', '127.0.0.1', '[::1]'])];
  return env.RENDER ? null : ['localhost', '127.0.0.1', '[::1]'];
};
module.exports = { listenHost, allowedHostList };
