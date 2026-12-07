#!/usr/bin/env node
/**
 * Guard: browser storage (localStorage / sessionStorage / IndexedDB / Cache API) stays small and reviewed.
 *
 * 1. Hard rule: a storage write whose key or line names a secret (token, jwt, password, secret, api key,
 *    refresh, credential, otp) fails. Auth lives in HttpOnly cookies; nothing secret goes in Web Storage.
 * 2. Ratchet: the files that touch storage, and how many storage calls each makes, are recorded in
 *    scripts/storage-baseline.json. A new file or more calls fails until a reviewer approves it with
 *    `--update`, so every new key gets a look: is it user data that must be cleared on logout?
 *
 *   node scripts/check-storage.mjs           check (used by `npm run check:static`)
 *   node scripts/check-storage.mjs --update  approve the current storage usage
 */
import fs from 'node:fs';
import { count, ratchet, rel, sourceFiles, stripComments } from './lib/source-ratchet.mjs';

const STORAGE_CALL =
  /\b(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|getItem|removeItem|clear)\s*\(|\bindexedDB\s*\.\s*open\s*\(|\bcaches\s*\.\s*open\s*\(/g;
const SECRET = /token|jwt|passw|secret|api[_-]?key|refresh|credential|\botp\b/i;

const counts = {};
const secrets = [];
for (const file of sourceFiles()) {
  const text = stripComments(fs.readFileSync(file, 'utf8'));
  const n = count(text, STORAGE_CALL);
  if (!n) continue;
  counts[rel(file)] = { storageCalls: n };

  text.split(/\r?\n/).forEach((line, i) => {
    if (/\b(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(/.test(line) && SECRET.test(line)) {
      secrets.push(`  ${rel(file)}:${i + 1}: ${line.trim()}`);
    }
  });
}

let exit = 0;
if (secrets.length) {
  console.error(
    '✖ Storage guard: a secret-looking value is written to Web Storage. Keep secrets in HttpOnly cookies:',
  );
  for (const line of secrets) console.error(line);
  exit = 1;
}

exit |= ratchet({
  name: 'Storage guard',
  baselineFile: 'storage-baseline.json',
  counts,
  hint: [
    '  New browser-storage usage needs a review. Check that the key holds no secret or personal data,',
    '  that it is cleared on logout if it is user-specific, and that reads survive corrupt JSON and a',
    '  storage that throws (private mode, quota). Then approve it with: node scripts/check-storage.mjs --update',
  ].join('\n'),
});

process.exit(exit);
