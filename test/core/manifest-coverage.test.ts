// Task 19 / D21: manifest coverage. For the form the gates select, every
// fragment the gates consume must still have a manifest-listed plugin. This
// spans every plugin, so it lives with the registry rather than a section.
import { describe, expect, it } from 'vitest';
import { registerPlugins } from '../../src/core/registry';
import type { FormKey } from '../../src/sections/_contract';
import { businessBooks } from '../../src/sections/businessBooks';
import { businessPresumptive } from '../../src/sections/businessPresumptive';
import { capGains } from '../../src/sections/capGains';
import { deductions } from '../../src/sections/deductions';
import { houseProperty } from '../../src/sections/houseProperty';
import { identity } from '../../src/sections/identity';
import { lossoffset } from '../../src/sections/lossoffset';
import { otherSources } from '../../src/sections/otherSources';
import { salary } from '../../src/sections/salary';
import { taxes } from '../../src/sections/taxes';
import { tdsTcs } from '../../src/sections/tdsTcs';

const FORMS: FormKey[] = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'];

const registry = registerPlugins([
  identity,
  salary,
  houseProperty,
  otherSources,
  capGains,
  deductions,
  tdsTcs,
  taxes,
  lossoffset,
  businessPresumptive,
  businessBooks,
]);

const GATE_FRAGMENTS: Array<{ fragment: string; plugin: string; forms: FormKey[] }> = [
  { fragment: 'form16', plugin: 'salary', forms: FORMS },
  { fragment: 'hra', plugin: 'salary', forms: FORMS },
  { fragment: 'houseProperty', plugin: 'houseProperty', forms: FORMS },
  { fragment: 'otherSources', plugin: 'otherSources', forms: FORMS },
  { fragment: 'broker / capital gains', plugin: 'capGains', forms: FORMS },
  { fragment: 'deductions', plugin: 'deductions', forms: FORMS },
  { fragment: 'tdsTcs', plugin: 'tdsTcs', forms: FORMS },
  { fragment: 'taxPayments', plugin: 'taxes', forms: FORMS },
  { fragment: 'regime (Form 10-IEA)', plugin: 'identity', forms: FORMS },
  { fragment: 'loss', plugin: 'lossoffset', forms: ['ITR-2', 'ITR-3'] },
  { fragment: 'presumptive', plugin: 'businessPresumptive', forms: ['ITR-3', 'ITR-4'] },
  { fragment: 'business turnover', plugin: 'businessBooks', forms: ['ITR-3'] },
];

describe('manifest coverage (D21)', () => {
  it('resolves every gate fragment to a manifest-listed plugin on the form that consumes it', () => {
    for (const entry of GATE_FRAGMENTS) {
      for (const form of entry.forms) {
        expect(registry.manifestFor(form), `${entry.fragment} on ${form}`).toContain(entry.plugin);
        expect(registry.pluginsFor(form).map((plugin) => plugin.id), `${entry.fragment} on ${form}`)
          .toContain(entry.plugin);
      }
    }
  });

  it('leaves no manifest entry without a registered plugin on any form', () => {
    for (const form of FORMS) {
      const registered = new Set(registry.pluginsFor(form).map((plugin) => plugin.id));
      expect(
        registry.manifestFor(form).filter((id) => !registered.has(id)),
        form,
      ).toEqual([]);
    }
  });
});
