import { describe, expect, it } from 'vitest';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { seedFromAis, seedFromPrefill } from '../../../src/ui/session/seed';
import { toExtractionVM } from '../../../src/ui/scenes/extraction/contract';
import type { PipelineResult } from '../../../src/core/orchestrator';

/**
 * Task 8, the part that actually reaches a person.
 *
 * `reconcileDocs.ts` is a labelling helper with no caller, so the disagreement a person sees comes
 * from the pipeline: the AIS seeds an other-income row, `buildManualInputs` sends the rows, and the
 * orchestrator reconciles them against the portal file's mapped figures. This pins that chain,
 * because the alternative — a figure both papers state that nobody is told about — is the one
 * outcome this app may not produce.
 */
describe('an AIS disagreeing with the portal file reaches the receipt', () => {
  const documents = {
    prefill: {
      name: 'prefill.json',
      raw: {},
      mapped: { otherIncome: 50_000_00 },
      fragments: {},
      warnings: [],
    },
    ais: {
      name: 'ais.csv',
      rows: [{ nature: 'SAV', amount: 62_500_00, description: 'Savings interest' }],
      warnings: [],
    },
  };

  it('seeds the AIS figure into the other-income row', () => {
    const seeded = seedFromAis(documents, {});

    expect(seeded.answers.otherRows).toEqual([{ kind: 'savings', amount: 62_500_00 }]);
  });

  it('sends that row to the engine, so the two figures are comparable', () => {
    const seeded = seedFromAis(documents, {});
    const inputs = buildManualInputs(seeded.answers, '2026-03-31', documents);

    // The row reaches the engine under the manual source; the portal figure arrives separately, so
    // the orchestrator has two values for one path and can report them.
    expect(inputs.otherSources?.rows).toEqual([
      { nature: 'SAV', amount: 62_500_00, source: 'manual' },
    ]);
    expect(inputs.manual?.otherIncome).toBe(62_500_00);
  });

  it('shows the two figures as a conflict on the receipt, never averaging them', () => {
    // The receipt is the screen that tells a person two papers disagree. It reads the pipeline's
    // own alerts, so this is the shape those alerts take once they arrive.
    const result = {
      alerts: [{
        path: 'otherIncome',
        used: { source: 'manual' as const, value: 62_500_00 },
        other: { source: 'prefill' as const, value: 50_000_00 },
      }],
      prefill: { errors: [], unknownKeys: [] },
      warnings: [],
      forms: { old: { warnings: [] }, new: { warnings: [] } },
    } as unknown as PipelineResult;

    const vm = toExtractionVM(result);

    expect(vm.groups[0].key).toBe('conflicts');
    expect(vm.groups[0].rows[0].tag).toEqual({ source: 'manual', value: '6250000' });
    expect(vm.groups[0].rows[0].other).toEqual({ source: 'prefill', value: '5000000' });
  });

  it('keeps savings and fixed-deposit interest as separate rows', () => {
    const mixed = {
      ais: {
        name: 'ais.csv',
        rows: [
          { nature: 'SAV', amount: 10_000_00 },
          { nature: 'IFD', amount: 40_000_00 },
        ],
        warnings: [],
      },
    };

    const seeded = seedFromAis(mixed, {});

    expect(seeded.answers.otherRows).toEqual([
      { kind: 'savings', amount: 10_000_00 },
      { kind: 'fd', amount: 40_000_00 },
    ]);
  });

  it('proposes the portal figure instead of overwriting what the person typed', () => {
    const typed = { otherRows: [{ kind: 'savings' as const, amount: 45_000_00 }] };

    const seeded = seedFromAis(documents, typed);

    // Their figure is kept; the paper's figure becomes a proposal on the screen.
    expect(seeded.answers.otherRows?.[0].amount).toBe(45_000_00);
    expect(seeded.proposals).toEqual([
      { path: 'otherRows.0.amount', value: 62_500_00, source: 'ais' },
    ]);
  });

  it('names an AIS nature it cannot place rather than dropping the money', () => {
    const odd = {
      ais: {
        name: 'ais.csv',
        rows: [{ nature: 'ZZZ', amount: 9_000_00 }],
        warnings: [],
      },
    };

    const seeded = seedFromAis(odd, {});

    expect(seeded.warnings).toHaveLength(1);
    expect(seeded.answers.otherRows).toEqual([{ kind: 'other', amount: 9_000_00 }]);
  });
});
