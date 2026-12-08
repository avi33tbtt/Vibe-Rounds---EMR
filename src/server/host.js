'use strict';
// Which address the server listens on. PROTOTYPE. Synthetic data only. Not for clinical use.
// An explicit HOST always wins. On Render (RENDER is set) the default is 0.0.0.0, because Render finds the service
// through the container's public interface and never sees a server bound to loopback. Anywhere else it stays 127.0.0.1.
const listenHost = (env = process.env) => (env.HOST && env.HOST.trim()) || (env.RENDER ? '0.0.0.0' : '127.0.0.1');
module.exports = { listenHost };
