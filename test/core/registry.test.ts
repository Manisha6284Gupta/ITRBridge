// Task 13: plugin registry. The registry owns the per-form manifest order and
// the write-permit table built from each plugin's schemaRef; registration
// refuses a plugin whose declared form has no manifest entry.
import { describe, expect, it } from 'vitest';
import { registerPlugins } from '../../src/core/registry';
import type { FormKey, SectionPlugin } from '../../src/sections/_contract';

const stub = (id: string, forms: FormKey[], refs: string[] = ['PersonalInfo']): SectionPlugin => ({
  id,
  forms,
  schemaRef: Object.fromEntries(forms.map((form) => [form, refs])) as SectionPlugin['schemaRef'],
  map: () => ({ sectionTotals: { head: id, grossThisSection: 0 }, leftovers: [] }),
});

describe('registerPlugins', () => {
  it('resolves each manifest in its declared order', () => {
    const registry = registerPlugins(
      ['identity', 'salary', 'houseProperty', 'otherSources', 'capGains', 'deductions', 'tdsTcs', 'taxes']
        .map((id) => stub(id, ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'])),
    );
    expect(registry.pluginsFor('ITR-1').map((plugin) => plugin.id)).toEqual([
      'identity', 'salary', 'houseProperty', 'otherSources', 'capGains', 'deductions', 'tdsTcs', 'taxes',
    ]);
    expect(registry.manifestFor('ITR-1')[0]).toBe('identity');
    expect(registry.manifestFor('ITR-4')).toContain('businessPresumptive');
  });

  it('refuses to silently drop a manifest entry with no registered plugin', () => {
    const registry = registerPlugins([stub('identity', ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'])]);
    expect(() => registry.pluginsFor('ITR-1')).toThrow(/salary.*not registered|no plugin/i);
  });

  it('builds the per-plugin, per-form write permits from schemaRef', () => {
    const registry = registerPlugins([stub('identity', ['ITR-1'], ['PersonalInfo', 'Refund'])]);
    expect(registry.permitsFor('identity', 'ITR-1')).toEqual(['PersonalInfo', 'Refund']);
    expect(registry.permitsFor('identity', 'ITR-2')).toEqual([]);
  });

  it('refuses duplicate plugin ids', () => {
    expect(() => registerPlugins([stub('identity', ['ITR-1']), stub('identity', ['ITR-2'])])).toThrow(
      /duplicate/i,
    );
  });

  it('refuses a plugin id that the declared form manifest does not list', () => {
    expect(() => registerPlugins([stub('lossoffset', ['ITR-1'])])).toThrow(/manifest/i);
  });

  it('refuses a declared form without schemaRef paths', () => {
    const broken: SectionPlugin = {
      id: 'identity',
      forms: ['ITR-1', 'ITR-2'],
      schemaRef: { 'ITR-1': ['PersonalInfo'] },
      map: () => ({ sectionTotals: {}, leftovers: [] }),
    };
    expect(() => registerPlugins([broken])).toThrow(/schemaRef/i);
  });

  it('refuses a plugin that declares no forms', () => {
    expect(() => registerPlugins([stub('identity', [])])).toThrow(/form/i);
  });
});
