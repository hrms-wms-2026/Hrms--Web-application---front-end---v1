#!/usr/bin/env node
/**
 * Prettier check on the files this branch changed (the repo is not formatted as a whole yet).
 *
 *   node scripts/check-format-changed.mjs                       compare with origin/Development
 *   node scripts/check-format-changed.mjs origin/main           compare with another base
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const base = process.argv[2] ?? process.env.FORMAT_BASE ?? 'origin/Development';
const diff = spawnSync('git', ['diff', '--name-only', '--diff-filter=ACMR', `${base}...HEAD`], {
  encoding: 'utf8',
});
if (diff.status !== 0) {
  console.error(`✖ Format check: cannot diff against ${base}.\n${diff.stderr}`);
  process.exit(1);
}

const files = diff.stdout
  .split(/\r?\n/)
  .filter((f) => /\.(ts|html|css|scss|json|mjs|js|ya?ml|md)$/.test(f) && fs.existsSync(f));

if (!files.length) {
  console.log(`✔ Format check: no changed files against ${base}.`);
  process.exit(0);
}

const result = spawnSync('npx', ['prettier', '--check', ...files], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (result.status !== 0) {
  console.error(`\n✖ Format check: run  npx prettier --write <file>  on the files above.`);
  process.exit(1);
}
console.log(`✔ Format check: ${files.length} changed file(s) are formatted.`);
