#!/usr/bin/env node
/**
 * Guard: no new code that can leak memory after a component or service is destroyed.
 *
 * Per non-spec .ts file under src/app it counts:
 *   unguardedSubscribe  `.subscribe(` calls beyond the teardown operators in the same file
 *                       (takeUntilDestroyed, takeUntil, take(1), first()); the browser's own
 *                       `pushManager.subscribe(` returns a promise and is not counted
 *   uncheckedInterval   `setInterval(` beyond `clearInterval(`
 *   unremovedListener   `addEventListener(` beyond `removeEventListener(`
 *
 * Existing code lives in scripts/memory-leaks-baseline.json, which may only shrink.
 *
 *   node scripts/check-memory-leaks.mjs           check (used by `npm run check:static`)
 *   node scripts/check-memory-leaks.mjs --update  rewrite the baseline after a cleanup
 */
import fs from 'node:fs';
import { count, ratchet, rel, sourceFiles, stripComments } from './lib/source-ratchet.mjs';

const counts = {};
for (const file of sourceFiles()) {
  const text = stripComments(fs.readFileSync(file, 'utf8'));
  const guards = count(
    text,
    /\btakeUntilDestroyed\s*\(|\btakeUntil\s*\(|\btake\s*\(\s*1\s*\)|\bfirst\s*\(\s*\)/g,
  );
  const metrics = {
    unguardedSubscribe: Math.max(0, count(text, /(?<!\bpushManager)\.subscribe\s*\(/g) - guards),
    uncheckedInterval: Math.max(
      0,
      count(text, /\bsetInterval\s*\(/g) - count(text, /\bclearInterval\s*\(/g),
    ),
    unremovedListener: Math.max(
      0,
      count(text, /\baddEventListener\s*\(/g) - count(text, /\bremoveEventListener\s*\(/g),
    ),
  };
  const nonZero = Object.fromEntries(Object.entries(metrics).filter(([, n]) => n > 0));
  if (Object.keys(nonZero).length) counts[rel(file)] = nonZero;
}

process.exit(
  ratchet({
    name: 'Memory-leak guard',
    baselineFile: 'memory-leaks-baseline.json',
    counts,
    hint: [
      '  Tear subscriptions down with takeUntilDestroyed(this.destroyRef) (or take(1) for one-shot calls),',
      '  pair setInterval with clearInterval and addEventListener with removeEventListener in ngOnDestroy /',
      '  DestroyRef.onDestroy. Prefer toSignal() or the async pipe over manual subscribe().',
    ].join('\n'),
  }),
);
