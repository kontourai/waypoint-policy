import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldFailOver, divertTraffic } from '../src/policy.mjs';
import { render } from '../scripts/embed.mjs';

test('only classified failures reach a second origin', () => {
  for (let status = 100; status <= 599; status++) {
    const never = [521, 523, 525, 526, 530].includes(status);
    assert.equal(shouldFailOver(false, status), never);
    assert.equal(shouldFailOver(true, status), never || [502, 504, 520, 522, 524].includes(status));
  }
  assert.ok(shouldFailOver(true, null));
  for (const flag of [false, undefined, 'yes']) {
    assert.equal(shouldFailOver(flag, null), false);
    assert.equal(shouldFailOver(flag, 522), false);
  }
});

test('strict entry and exit at both boundaries', () => {
  for (const [prior, total, expected] of [[false,250000000,false], [false,250000001,true],
    [true,150000000,true], [true,149999999,false]])
    assert.equal(divertTraffic(prior, total), expected);
  assert.equal(divertTraffic(false, 21, 20, 10), true);
  assert.equal(divertTraffic(true, 10, 20, 10), true);
  for (const low of [10, 11, -1, NaN]) assert.throws(() => divertTraffic(false, 4, 10, low));
});

test('one deterministic block, unrelated host code remains intact', () => {
  const block = '// BEGIN kontourai/waypoint\n// END kontourai/waypoint';
  const result = render('before\n' + block + '\nafter');
  assert.equal(render(result), result);
  assert.ok(result.startsWith('before\n// BEGIN kontourai/waypoint v'));
  assert.ok(result.endsWith('// END kontourai/waypoint\nafter'));
  for (const bad of ['', block + block, block.split('\n').reverse().join('\n')])
    assert.throws(() => render(bad));
});

import { rollingTraffic, usageWindowStart, DAY_MS } from '../src/policy.mjs';

test('an existing daily counter rolls over even with no new traffic', () => {
  const saved = { buckets: { 0: 100_000_001, 1: 150_000_000 }, full: true };
  const day = rollingTraffic(saved, 0, DAY_MS);
  assert.deepEqual(day, { buckets: { 1: 150_000_000 }, full: true });
  assert.equal(saved.buckets[0], 100_000_001);
  assert.deepEqual(rollingTraffic(day, 0, DAY_MS + 300_000), { buckets: {}, full: false });
  assert.ok(rollingTraffic({ buckets: {}, full: false }, 11, 0, 10, 5).full);
  assert.equal(usageWindowStart(DAY_MS, 60_000), 60_000);
  assert.throws(() => usageWindowStart(0, DAY_MS));
  for (const bytes of [NaN, -1, 0.5]) assert.throws(() => rollingTraffic(saved, bytes, 0));
});

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('the command checks and writes through a symlinked checkout path', t => {
  const tmp = mkdtempSync(join(tmpdir(), 'worker-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  symlinkSync(fileURLToPath(new URL('../scripts', import.meta.url)), join(tmp, 'linked'), 'dir');
  const worker = join(tmp, 'worker.mjs');
  const source = '// host\n// BEGIN kontourai/waypoint\n// END kontourai/waypoint\n';
  writeFileSync(worker, source);
  const command = mode => execFileSync(process.execPath, [join(tmp, 'linked/embed.mjs'), mode, worker],
    { encoding: 'utf8', stdio: 'pipe' });
  assert.throws(() => command('--check'), /differs from this release/);
  assert.match(command('--write'), /^Waypoint /);
  assert.equal(readFileSync(worker, 'utf8'), render(source));
  assert.match(command('--check'), /^Waypoint /);
});
