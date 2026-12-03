import { it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { compilePipeline } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';

it('compiles the captured audit session with the app helpers', async () => {
  const captured = JSON.parse(
    readFileSync('status/audit-ui/scratch/ux2-session.json', 'utf8'),
  ) as {
    answers: Record<string, unknown>;
    documents: Record<string, unknown>;
  };
  const inputs = buildManualInputs(captured.answers as never, '2026-11-30', captured.documents as never);
  const result = await compilePipeline(inputs, ALL_PLUGINS);
  writeFileSync(
    'status/audit-ui/scratch/ux2-result.json',
    JSON.stringify({ inputs, result }, null, 1),
  );
});
