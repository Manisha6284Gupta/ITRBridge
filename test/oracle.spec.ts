// Recomputes the committed golden snapshot against the live oracle. Skipped
// when Python or the itr-wala checkout is absent; the committed file is the
// source of expected values for `npm test` on machines without Python.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadGolden } from './golden/load';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WRAPPER = join(ROOT, 'scripts', 'oracle_run.py');
const ORACLE = 'C:\\AI\\learning\\itr-wala\\skills\\itr-wala\\scripts\\tax_engine.py';

function findPython(): string[] | null {
  for (const candidate of [['python'], ['py', '-3']]) {
    const probe = spawnSync(candidate[0], [...candidate.slice(1), '--version'], { encoding: 'utf8' });
    if (probe.status === 0) return candidate;
  }
  return null;
}

const python = findPython();
const canRun = python !== null && existsSync(ORACLE) && existsSync(WRAPPER);

describe.skipIf(!canRun)('itr-wala oracle snapshot', () => {
  it('recomputes every committed case identically', () => {
    const golden = loadGolden();
    const request = JSON.stringify({
      cases: golden.cases.map(({ id, input, today }) => ({ id, input, today })),
    });
    const run = spawnSync(python![0], [...python!.slice(1), WRAPPER], {
      input: request,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    expect(run.status, run.stderr).toBe(0);

    const recomputed = JSON.parse(run.stdout) as {
      engine_version: string;
      cases: { id: string; result: unknown }[];
    };
    expect(recomputed.engine_version).toBe(golden.meta.engine_version);

    const byId = new Map(recomputed.cases.map((entry) => [entry.id, entry.result]));
    for (const goldenCase of golden.cases) {
      expect(byId.get(goldenCase.id), goldenCase.id).toEqual(goldenCase.expected);
    }
  }, 120_000);
});
