'use strict';
// Start-up settings are judged before any database connection, with a message that names the setting and never its value.
// Runs scripts/serve.js as a child process against an address nobody listens on: a refusal must come first and quickly. No database needed.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { usernameProblem } = require('../src/auth/accounts');

const run = (env) => spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'serve.js')], {
  env: { PATH: process.env.PATH, EMR_DATABASE_URL: 'postgres://nobody:x@127.0.0.1:1/none', ...env }, encoding: 'utf8', timeout: 15000 });

test('usernameProblem follows the database rule', () => {
  for (const ok of ['abc', 'dr.smith', 'dr_smith-2', 'a'.repeat(64)]) assert.strictEqual(usernameProblem(ok), null, ok);
  for (const bad of ['ab', 'a'.repeat(65), 'me@example.com', 'dr smith', 'Doctor', '', null, undefined, 5]) assert.ok(usernameProblem(bad), String(bad));
});

test('an email as the doctor user name is refused by name, before any connection', () => {
  const r = run({ EMR_DOCTOR_USER: 'me@example.com', EMR_DOCTOR_PASSWORD: 'long enough password' });
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /EMR_DOCTOR_USER is not allowed: a user name must be 3 to 64 characters/);
  assert.doesNotMatch(r.stderr, /long enough password/);       // the value of a password is never printed
  assert.doesNotMatch(r.stderr, /ECONNREFUSED|violates check constraint/);
});

test('the admin user name, and a short password, are refused by name', () => {
  assert.match(run({ EMR_ADMIN_USER: 'ad', EMR_ADMIN_PASSWORD: 'long enough password' }).stderr, /EMR_ADMIN_USER is not allowed/);
  const r = run({ EMR_ADMIN_USER: 'admin', EMR_ADMIN_PASSWORD: 'Zq9xK7m' });
  assert.match(r.stderr, /EMR_ADMIN_PASSWORD is not allowed: a password must be 10 to 200 characters/);
  assert.doesNotMatch(r.stderr, /Zq9xK7m/);
});

test('upper case is accepted (it is lower-cased, as before); half a pair warns and the start goes on to the database', () => {
  assert.doesNotMatch(run({ EMR_ADMIN_USER: 'Admin', EMR_ADMIN_PASSWORD: 'long enough password' }).stderr, /not allowed/);
  const r = run({ EMR_DOCTOR_USER: 'doctor1' });
  assert.match(r.stderr, /EMR_DOCTOR_PASSWORD is not set, so no doctor account is created/);
  assert.doesNotMatch(r.stderr, /not allowed/);
});
