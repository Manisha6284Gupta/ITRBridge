// Task 13: write-permit enforcement. The walker stays pure; the registry runs
// a plugin's map() against a draft, diffs every write, and refuses (atomic,
// original untouched) anything outside the plugin's per-form schemaRef.
import { describe, expect, it } from 'vitest';
import { PluginPermitError, registerPlugins } from '../../src/core/registry';
import type { FormKey, SectionPlugin } from '../../src/sections/_contract';
import type { Fragments, NormalizedIncome } from '../../src/modules/types';

const income = { fragments: {} } as unknown as NormalizedIncome & { fragments: Fragments };

const plugin = (id: string, forms: FormKey[], refs: string[], map: SectionPlugin['map']): SectionPlugin => ({
  id,
  forms,
  schemaRef: Object.fromEntries(forms.map((form) => [form, refs])) as SectionPlugin['schemaRef'],
  map,
});

const emptyForm = (): Record<string, unknown> => ({
  PersonalInfo: { PAN: '', Address: { CityOrTownOrDistrict: '' } },
  FilingStatus: { ReturnFileSec: 0 },
});

describe('registry.apply — write permits', () => {
  it('applies permitted writes and returns the plugin result', () => {
    const registry = registerPlugins([
      plugin('identity', ['ITR-1'], ['PersonalInfo'], (_form, _income, into) => {
        (into as { PersonalInfo: { PAN: string } }).PersonalInfo.PAN = 'ABCDE1234F';
        return { sectionTotals: { head: 'identity', grossThisSection: 0 }, leftovers: [] };
      }),
    ]);
    const form = emptyForm();
    const result = registry.apply('identity', 'ITR-1', income, form, { regime: 'new' });
    expect((form.PersonalInfo as { PAN: string }).PAN).toBe('ABCDE1234F');
    expect(result.sectionTotals).toEqual({ head: 'identity', grossThisSection: 0 });
  });

  it('refuses a write outside the schemaRef and leaves the object untouched', () => {
    const registry = registerPlugins([
      plugin('identity', ['ITR-1'], ['PersonalInfo'], (_form, _income, into) => {
        (into as { PersonalInfo: { PAN: string } }).PersonalInfo.PAN = 'ABCDE1234F';
        (into as { FilingStatus: { ReturnFileSec: number } }).FilingStatus.ReturnFileSec = 139;
        return { sectionTotals: {}, leftovers: [] };
      }),
    ]);
    const form = emptyForm();
    expect(() => registry.apply('identity', 'ITR-1', income, form, { regime: 'new' })).toThrow(PluginPermitError);
    expect((form.PersonalInfo as { PAN: string }).PAN).toBe('');
    expect((form.FilingStatus as { ReturnFileSec: number }).ReturnFileSec).toBe(0);
  });

  it('refuses a form the plugin does not declare', () => {
    const registry = registerPlugins([
      plugin('identity', ['ITR-1'], ['PersonalInfo'], () => ({ sectionTotals: {}, leftovers: [] })),
    ]);
    expect(() => registry.apply('identity', 'ITR-2', income, emptyForm(), { regime: 'new' })).toThrow(/not registered/i);
  });

  it('passes the regime side to the plugin map', () => {
    const registry = registerPlugins([
      plugin('identity', ['ITR-1'], ['PersonalInfo'], (_form, _income, into, ctx) => {
        (into as { PersonalInfo: { PAN: string } }).PersonalInfo.PAN = ctx.regime === 'old' ? 'OLD1234567A' : 'NEW1234567A';
        return { sectionTotals: {}, leftovers: [] };
      }),
    ]);
    const form = emptyForm();
    registry.apply('identity', 'ITR-1', income, form, { regime: 'old' });
    expect((form.PersonalInfo as { PAN: string }).PAN).toBe('OLD1234567A');
  });
});
