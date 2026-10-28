import { describe, expect, it } from 'vitest';
import { ALL_PLUGINS } from '../../src/forms/plugins';
import { plugins as itr1 } from '../../src/forms/itr1.manifest';
import { plugins as itr2 } from '../../src/forms/itr2.manifest';
import { plugins as itr3 } from '../../src/forms/itr3.manifest';
import { plugins as itr4 } from '../../src/forms/itr4.manifest';

const manifestIds = new Set([...itr1, ...itr2, ...itr3, ...itr4]);

describe('ALL_PLUGINS', () => {
  it('is the union of the per-form manifests', () => {
    expect(new Set(ALL_PLUGINS.map((plugin) => plugin.id))).toEqual(manifestIds);
  });

  it('lists every plugin exactly once, in manifest order', () => {
    const ids = ALL_PLUGINS.map((plugin) => plugin.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([
      'identity',
      'salary',
      'houseProperty',
      'otherSources',
      'capGains',
      'deductions',
      'tdsTcs',
      'taxes',
      'lossoffset',
      'businessPresumptive',
      'businessBooks',
    ]);
  });

  it('declares the forms each plugin is permitted to write', () => {
    for (const plugin of ALL_PLUGINS) {
      expect(plugin.forms.length, plugin.id).toBeGreaterThan(0);
    }
  });
});
