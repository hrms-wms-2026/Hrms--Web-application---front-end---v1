#!/usr/bin/env node
/**
 * Guard: the frontend security rules in CLAUDE.md, checked on every PR.
 *
 * Always forbidden (any occurrence fails):
 *   bypassSecurityTrust*, eval(, new Function(, document.write(, string setTimeout/setInterval,
 *   javascript: URLs, and http:// URLs to anything but localhost.
 * Ratchet (scripts/security-patterns-baseline.json, may only shrink):
 *   rawHtmlSink  element.innerHTML / outerHTML assignments and insertAdjacentHTML. New code must use
 *                Angular's [innerHTML] binding or sanitizeEditableHtml() (shared/utils/editable-html.util.ts).
 *
 *   node scripts/check-security-patterns.mjs           check (used by `npm run check:static`)
 *   node scripts/check-security-patterns.mjs --update  rewrite the baseline after removing sinks
 */
import fs from 'node:fs';
import { count, ratchet, rel, sourceFiles, stripComments } from './lib/source-ratchet.mjs';

const FORBIDDEN = [
  [/\bbypassSecurityTrust\w*\s*\(/, 'bypassSecurityTrust* disables Angular sanitization'],
  [/(?<![\w.])eval\s*\(/, 'eval() runs arbitrary code'],
  [/\bnew\s+Function\s*\(/, 'new Function() runs arbitrary code'],
  [/\bdocument\s*\.\s*write(?:ln)?\s*\(/, 'document.write() is an injection sink'],
  [/\bset(?:Timeout|Interval)\s*\(\s*['"`]/, 'a string timer is eval()'],
  [/['"`]javascript:/i, 'javascript: URLs run code'],
  [
    /['"`]http:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org)[a-z0-9]/i,
    'plain http:// URL (use https)',
  ],
];
const RAW_HTML_SINK = /\.(?:innerHTML|outerHTML)\s*=(?!=)|\binsertAdjacentHTML\s*\(/g;

const forbidden = [];
const counts = {};
for (const file of sourceFiles()) {
  const text = stripComments(fs.readFileSync(file, 'utf8'));
  text.split(/\r?\n/).forEach((line, i) => {
    for (const [regex, why] of FORBIDDEN) {
      if (regex.test(line)) forbidden.push(`  ${rel(file)}:${i + 1}: ${why}\n      ${line.trim()}`);
    }
  });
  const sinks = count(text, RAW_HTML_SINK);
  if (sinks) counts[rel(file)] = { rawHtmlSink: sinks };
}

let exit = 0;
if (forbidden.length) {
  console.error('✖ Security guard: forbidden patterns (see "Security rules" in CLAUDE.md):');
  for (const line of forbidden) console.error(line);
  exit = 1;
}

exit |= ratchet({
  name: 'Security guard (raw HTML sinks)',
  baselineFile: 'security-patterns-baseline.json',
  counts,
  hint: "  Use Angular's [innerHTML] binding, or pass the HTML through sanitizeEditableHtml() and keep the sink in an existing file.",
});

process.exit(exit);
