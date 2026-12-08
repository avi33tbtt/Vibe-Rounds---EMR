'use strict';
// S2.02a (E1.2): the permission matrix. The expected table below is written by hand, one string per cell,
// and compared with every cell of src/auth/permissions.js. No database needed.
// Letters: r read, c create, a amend, e mark_error, k acknowledge.
// PROTOTYPE. Synthetic data only. Not for clinical use.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ROLES, ACTIONS, TYPES, ADMIN_PERMISSIONS, can, canAdmin } = require('../src/auth/permissions');

const LETTER = { read: 'r', create: 'c', amend: 'a', mark_error: 'e', acknowledge: 'k' };
//                      admin  doctor   nurse   lab     viewer
const EXPECTED = {
  Patient:               ['',    'rcae',  'rcae', 'r',    'r'],
  Condition:             ['',    'rcae',  'r',    '',     'r'],
  Observation:           ['',    'rcaek', 'rcae', 'rcae', 'r'],
  DiagnosticReport:      ['',    'rcaek', 'r',    'rcae', 'r'],
  ServiceRequest:        ['',    'rcae',  'r',    'r',    'r'],
  MedicationRequest:     ['',    'rcae',  'r',    '',     'r'],
  MedicationStatement:   ['',    'rcae',  'r',    '',     'r'],
  AllergyIntolerance:    ['',    'rcae',  'rcae', '',     'r'],
  Encounter:             ['',    'rcae',  'rcae', '',     'r'],
  Procedure:             ['',    'rcae',  'rcae', '',     'r'],
  Immunization:          ['',    'rcae',  'rcae', '',     'r'],
  DocumentReference:     ['',    'rcae',  'rcae', '',     'r'],
  QuestionnaireResponse: ['',    'rcae',  'rcae', '',     'r'],
  Provenance:            ['',    'rc',    'rc',   'c',    'r'],
  Practitioner:          ['rcae', 'r',    'r',    'r',    'r'],
  Organization:          ['rcae', 'r',    'r',    'r',    'r'],
};
const EXPECTED_ADMIN = { admin: ['users.manage', 'audit.read', 'feed.status'], doctor: [], nurse: [], lab: [], viewer: [] };

const cell = (role, type) => ACTIONS.filter(a => can(role, a, type)).map(a => LETTER[a]).join('');

test('the roles are the five in PLAN section 6', () => {
  assert.deepStrictEqual([...ROLES], ['admin', 'doctor', 'nurse', 'lab', 'viewer']);
});

test('every cell of the matrix equals the expected table', () => {
  assert.deepStrictEqual([...TYPES].sort(), Object.keys(EXPECTED).sort());
  const wrong = [];
  for (const type of TYPES) ROLES.forEach((role, i) => {
    const got = cell(role, type);
    if (got !== EXPECTED[type][i]) wrong.push(`${role} on ${type}: expected '${EXPECTED[type][i]}', got '${got}'`);
  });
  assert.deepStrictEqual(wrong, []);
});

test('administration permissions go to the admin only', () => {
  for (const role of ROLES) {
    for (const p of ADMIN_PERMISSIONS) assert.strictEqual(canAdmin(role, p), EXPECTED_ADMIN[role].includes(p), role + ' ' + p);
  }
});

test('deny by default: unknown role, action, type or permission is refused', () => {
  assert.strictEqual(can('janitor', 'read', 'Patient'), false);
  assert.strictEqual(can('doctor', 'delete', 'Patient'), false);   // there is no delete: the store is append only
  assert.strictEqual(can('doctor', 'read', 'Basic'), false);
  assert.strictEqual(can(undefined, undefined, undefined), false);
  assert.strictEqual(can('__proto__', 'read', 'Patient'), false);
  assert.strictEqual(can('constructor', 'read', 'Patient'), false);
  assert.strictEqual(canAdmin('admin', 'db.drop'), false);
  assert.strictEqual(canAdmin('toString', 'users.manage'), false);
});

test('rules that must hold whatever the table says', () => {
  for (const type of TYPES) for (const role of ROLES) {
    if (can(role, 'mark_error', type)) assert.ok(can(role, 'amend', type), `${role} may mark ${type} in error but not amend it`);
    for (const a of ['create', 'amend', 'mark_error', 'acknowledge']) {
      if (can(role, a, type)) assert.ok(can(role, 'read', type) || role === 'lab' && a === 'create' && type === 'Provenance',
        `${role} may ${a} ${type} but not read it`);
    }
  }
  for (const type of TYPES) for (const a of ['create', 'amend', 'mark_error', 'acknowledge']) assert.strictEqual(can('viewer', a, type), false);
  for (const type of TYPES.filter(t => t !== 'Practitioner' && t !== 'Organization')) assert.strictEqual(can('admin', 'read', type), false, 'admin must not read ' + type);
  assert.strictEqual(can('doctor', 'amend', 'Provenance'), false);   // Provenance is added, never changed
  assert.strictEqual(can('nurse', 'acknowledge', 'Observation'), false);
});

test('the matrix cannot be changed at run time', () => {
  assert.throws(() => { 'use strict'; ROLES.push('x'); });
  assert.throws(() => { 'use strict'; TYPES.push('Basic'); });
  assert.strictEqual(can('viewer', 'create', 'Patient'), false);
});

test('every resource type in the shared fixtures has a row in the matrix', () => {
  const dir = path.join(__dirname, '..', 'contracts', 'fixtures');
  const seen = new Set();
  for (const b of JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).bundles) {
    for (const e of JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')).entry) seen.add(e.resource.resourceType);
  }
  assert.ok(seen.size >= 6);
  for (const t of seen) assert.ok(TYPES.includes(t), t + ' is not in the matrix');
});
