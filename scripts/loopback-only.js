'use strict';
// S8.13b: preloaded (node -r) by the stack for the two analytics apps, which listen on every network address when no host is given.
// A listen(port) with no host is held to this machine. PROTOTYPE. Synthetic data only. Not for clinical use.
const net = require('node:net');
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (/^\d+$/.test(String(args[0])) && typeof args[1] !== 'string') args.splice(1, 0, '127.0.0.1');
  return listen.apply(this, args);
};
