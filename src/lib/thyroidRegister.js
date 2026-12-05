import { createHash, randomBytes } from 'node:crypto';
import { getAuthUser } from './auth.js';
import db, { initSchema } from './db.js';

export const cookieName = 'hormoneher_register';
const digest = value => createHash('sha256').update(value).digest('hex');

// The server derives the owner. A name, patient ID or register tag alone never grants access.
export function getRegister(request, allowNewBrowser) {
  initSchema();
  if (request.headers.has('authorization')) {
    const user = getAuthUser(request);
    if (!user) return { error: 401 };
    // The published demonstration account is shared. Give its visitors a browser register.
    if (user.role === 'patient' && user.email !== 'patient@vitalcare.com') {
      const key = 'patient:' + user.id;
      return { key, tag: digest(key), access: 'account' };
    }
  }
  let secret = request.cookies.get(cookieName)?.value;
  let newCookie;
  if (!/^[a-f0-9]{64}$/.test(secret || '')) {
    if (!allowNewBrowser) return { error: 403 };
    secret = newCookie = randomBytes(32).toString('hex');
  }
  const key = 'browser:' + digest(secret);
  return { key, tag: digest(key), access: 'browser', newCookie };
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value, max) => typeof value === 'string' && value.length <= max;
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9.-]{8,80}$/.test(value);
const list = (value, check) => Array.isArray(value) && value.every(check);
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const optionalDate = value => value === '' || date(value);
const labUnits = {
  TSH: ['mIU/L'], FT4: ['ng/dL', 'pmol/L'], FT3: ['pg/mL', 'pmol/L'],
  TT4: ['µg/dL', 'nmol/L'], TT3: ['ng/dL', 'nmol/L'], TPOAb: ['IU/mL', 'kIU/L'],
  // Older device reports recorded T3 and T4 without a free/total designation.
  T3: ['ng/dL', 'nmol/L', 'pg/mL', 'pmol/L'], T4: ['µg/dL', 'nmol/L', 'ng/dL', 'pmol/L']
};

function validLab(row) {
  if (!isObject(row) || !date(row.date) || !string(row.reference ?? '', 240)) return false;
  return Object.keys(labUnits).some(key => row[key] != null) &&
    Object.entries(labUnits).every(([key, choices]) => row[key] == null ||
      (Number.isFinite(row[key]) && row[key] >= 0 &&
       (row[key + 'Unit'] === undefined || choices.includes(row[key + 'Unit']))));
}

const validRx = row => isObject(row) && date(row.date) && string(row.medicine, 100) &&
  row.medicine.trim().length > 0 && string(row.prescriber, 100) && string(row.directions, 500);
const validCheckin = row => isObject(row) && date(row.date) &&
  ['checkin', 'tested', 'visited', 'undoTest', 'undoVisit'].includes(row.kind) &&
  string(row.note, 500) && optionalDate(row.test) && optionalDate(row.visit);

export function validPatient(p) {
  return isObject(p) && identifier(p.id) && !p.demo && date(p.date) &&
    string(p.name, 80) && p.name.trim().length > 0 && Number.isInteger(p.age) && p.age >= 1 && p.age <= 120 &&
    [true, false, null].includes(p.preg) && [true, false, null].includes(p.family) &&
    list(p.sym, n => Number.isInteger(n) && n >= 0 && n < 8) && new Set(p.sym).size === p.sym.length &&
    (p.symAnswers == null || (p.symAnswers.length === 8 && list(p.symAnswers, a => ['yes','no','unknown'].includes(a)))) &&
    optionalDate(p.test) && optionalDate(p.visit) && typeof p.tested === 'boolean' && typeof p.visited === 'boolean' &&
    string(p.concerns ?? '', 400) && string(p.duration ?? '', 400) &&
    (p.transcript == null || p.transcript === '' || list(p.transcript, a =>
      Array.isArray(a) && a.length === 2 && string(a[0], 30) && string(a[1], 4000))) &&
    list(p.labs, validLab) && new Set(p.labs.map(r => r.date)).size === p.labs.length &&
    list(p.prescriptions ?? [], validRx) && list(p.checkins ?? [], validCheckin);
}

export function readPatients(key) {
  return db.prepare('SELECT record_json, revision FROM hormoneher_records WHERE register_key = ? ORDER BY rowid')
    .all(key).map(row => ({ ...JSON.parse(row.record_json), revision: row.revision }));
}

// One atomic compare-and-swap per patient prevents one visit from overwriting another.
// Identical retries after a lost response return the already committed revision.
export function writePatient(key, patient, revision) {
  const json = JSON.stringify(patient);
  const change = revision === 0
    ? db.prepare('INSERT INTO hormoneher_records (register_key, patient_id, revision, record_json) VALUES (?, ?, 1, ?) ON CONFLICT DO NOTHING')
        .run(key, patient.id, json)
    : db.prepare('UPDATE hormoneher_records SET record_json = ?, revision = revision + 1 WHERE register_key = ? AND patient_id = ? AND revision = ?')
        .run(json, key, patient.id, revision);
  if (change.changes) return revision + 1;
  const current = db.prepare('SELECT record_json, revision FROM hormoneher_records WHERE register_key = ? AND patient_id = ?')
    .get(key, patient.id);
  return current?.revision === revision + 1 && current.record_json === json ? current.revision : null;
}
