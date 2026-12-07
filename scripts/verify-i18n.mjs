#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const MESSAGES_DIR = path.resolve(process.cwd(), 'src/messages');
const EXPECTED_LOCALES = ['ar', 'bn', 'de', 'en', 'es', 'fr', 'hi', 'ja', 'ko', 'pt', 'ru', 'zh'];

function flattenKeys(obj, prefix = '') {
  const out = new Map();
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [ck, cv] of flattenKeys(v, key)) {
        out.set(ck, cv);
      }
    } else {
      out.set(key, v);
    }
  }
  return out;
}

const files = fs.readdirSync(MESSAGES_DIR).filter((f) => f.endsWith('.json')).sort();
const actualLocales = files.map((f) => f.replace(/\.json$/, ''));

for (const reqLoc of EXPECTED_LOCALES) {
  if (!actualLocales.includes(reqLoc)) {
    console.error(`Missing locale file: ${reqLoc}.json`);
    process.exit(1);
  }
}

const enRaw = JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, 'en.json'), 'utf8'));
const enMap = flattenKeys(enRaw);

let issues = 0;

for (const file of files) {
  const fullPath = path.join(MESSAGES_DIR, file);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const locMap = flattenKeys(raw);

  const missing = [...enMap.keys()].filter((k) => !locMap.has(k));
  const extra = [...locMap.keys()].filter((k) => !enMap.has(k));
  const empty = [...locMap.entries()]
    .filter(([, val]) => typeof val === 'string' && val.trim().length === 0)
    .map(([k]) => k);

  if (missing.length || extra.length || empty.length) {
    issues++;
    console.error(`[${file}] parity check failed:`);
    if (missing.length) console.error('  missing:', missing);
    if (extra.length) console.error('  extra:', extra);
    if (empty.length) console.error('  empty:', empty);
  }
}

if (issues > 0) {
  process.exit(1);
}

console.log(`i18n OK: ${files.length} locales verified (${enMap.size} keys each, 0 mismatches).`);
