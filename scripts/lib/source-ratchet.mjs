/**
 * Shared helpers for the "ratchet" source guards (check-memory-leaks, check-storage, check-security-patterns).
 *
 * A ratchet counts a pattern per non-spec .ts file under src/app and compares it with a baseline JSON file.
 * Existing code is recorded in the baseline; a file may only go down, never up, and a file not in the
 * baseline is allowed zero. `--update` rewrites the baseline after you clean code up.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = path.join(root, 'src', 'app');

export const rel = (file) => path.relative(root, file).split(path.sep).join('/');

export function sourceFiles(dir = SRC, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, out);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) out.push(full);
  }
  return out;
}

export const count = (text, regex) => (text.match(regex) ?? []).length;

/** Removes // and /* *\/ comments so documentation that mentions a pattern is not counted. */
export function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/**
 * counts: { [file]: { [metric]: number } } with only non-zero metrics.
 * Returns the exit code; prints what grew.
 */
export function ratchet({ name, baselineFile, counts, hint }) {
  const baselinePath = path.join(root, 'scripts', baselineFile);
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));

  if (process.argv.includes('--update')) {
    fs.writeFileSync(baselinePath, JSON.stringify(sorted, null, 2) + '\n');
    console.log(`${name}: baseline written (${Object.keys(sorted).length} files).`);
    return 0;
  }

  const baseline = fs.existsSync(baselinePath)
    ? JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
    : {};
  const over = [];
  for (const [file, metrics] of Object.entries(sorted)) {
    for (const [metric, n] of Object.entries(metrics)) {
      const allowed = baseline[file]?.[metric] ?? 0;
      if (n > allowed) over.push(`  ${file}: ${metric} ${n} (allowed ${allowed})`);
    }
  }

  if (over.length) {
    console.error(`✖ ${name}: new occurrences.`);
    for (const line of over) console.error(line);
    console.error(hint);
    return 1;
  }
  console.log(`✔ ${name}: no new occurrences.`);
  return 0;
}
