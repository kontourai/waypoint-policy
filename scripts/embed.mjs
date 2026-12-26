import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const policy = readFileSync(new URL('../src/policy.mjs', import.meta.url), 'utf8');
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const digest = createHash('sha256').update(policy).digest('hex');
const start = '// BEGIN kontourai/waypoint';
const end = '// END kontourai/waypoint';
const embedded = start + ' v' + version + ' sha256:' + digest + '\n' + policy + end;

export function render(source) {
  const a = source.indexOf(start), b = source.indexOf(end);
  if (a < 0 || b < a || source.lastIndexOf(start) !== a || source.lastIndexOf(end) !== b)
    throw new Error('Expected exactly one ordered Waypoint block');
  return source.slice(0, a) + embedded + source.slice(b + end.length);
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const [mode, file, ...extra] = process.argv.slice(2);
  if (!['--check', '--write'].includes(mode) || !file || extra.length)
    throw new Error('Usage: node scripts/embed.mjs --check|--write <worker>');
  const source = readFileSync(file, 'utf8');
  const next = render(source);
  if (mode === '--check' && source !== next) throw new Error('Worker differs from this release');
  if (mode === '--write' && source !== next) writeFileSync(file, next);
  console.log('Waypoint', version, digest);
}
