// Task 13: plugin registry. The registry owns the per-form manifest order and
// the write-permit table built from each plugin's schemaRef. The walker stays
// pure: `apply` runs a plugin's map() against a draft, diffs EVERY write, and
// refuses atomically anything outside the plugin's per-form permit.
import type { FormKey, PluginContext, SectionPlugin } from '../sections/_contract';
import type { Fragments, NormalizedIncome, SectionTotals } from '../modules/types';
import { plugins as itr1 } from '../forms/itr1.manifest';
import { plugins as itr2 } from '../forms/itr2.manifest';
import { plugins as itr3 } from '../forms/itr3.manifest';
import { plugins as itr4 } from '../forms/itr4.manifest';

const MANIFESTS: Record<FormKey, string[]> = {
  'ITR-1': itr1,
  'ITR-2': itr2,
  'ITR-3': itr3,
  'ITR-4': itr4,
};

const FORMS: FormKey[] = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'];

export interface PluginResult {
  sectionTotals: SectionTotals;
  leftovers: string[];
}

export class PluginPermitError extends Error {
  constructor(
    public pluginId: string,
    public form: FormKey,
    public path: string,
  ) {
    super(`Plugin ${pluginId} wrote "${path}" outside its ${form} schemaRef permit.`);
    this.name = 'PluginPermitError';
  }
}

export interface Registry {
  manifestFor(form: FormKey): string[];
  pluginsFor(form: FormKey): SectionPlugin[];
  permitsFor(pluginId: string, form: FormKey): string[];
  apply(
    pluginId: string,
    form: FormKey,
    income: NormalizedIncome & { fragments: Fragments },
    into: object,
    ctx: PluginContext,
  ): PluginResult;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Every leaf path that changed/was added between two plain objects. */
function changedPaths(before: unknown, after: unknown, prefix: string, out: string[]): void {
  if (before === after) return;
  const bothArrays = Array.isArray(before) && Array.isArray(after);
  const bothRecords = isRecord(before) && isRecord(after) && !Array.isArray(before) && !Array.isArray(after);
  if (bothArrays) {
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index += 1) {
      changedPaths(before[index], after[index], `${prefix}[${index}]`, out);
    }
    return;
  }
  if (bothRecords) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
      changedPaths(before[key], after[key], prefix === '' ? key : `${prefix}.${key}`, out);
    }
    return;
  }
  out.push(prefix);
}

const FORM_PATH_SEGMENT = /^[A-Za-z_$][A-Za-z0-9_$-]*(?:\[\d+\])*$/;

/** Reject empty/doubled segments so a malformed path cannot fake a permit. */
export const isValidFormPath = (path: string): boolean =>
  path.length > 0 && path.split('.').every((part) => FORM_PATH_SEGMENT.test(part));

export const isPermitted = (path: string, permits: string[]): boolean => {
  if (!isValidFormPath(path)) return false;
  return permits.some(
    (permit) => isValidFormPath(permit)
      && (path === permit || path.startsWith(`${permit}.`) || path.startsWith(`${permit}[`)),
  );
};

export function registerPlugins(plugins: SectionPlugin[]): Registry {
  const byId = new Map<string, SectionPlugin>();
  for (const plugin of plugins) {
    if (byId.has(plugin.id)) {
      throw new Error(`Duplicate plugin id "${plugin.id}".`);
    }
    if (plugin.forms.length === 0) {
      throw new Error(`Plugin "${plugin.id}" declares no forms.`);
    }
    const ruleIds = new Set<string>();
    for (const rule of plugin.rules ?? []) {
      if (ruleIds.has(rule.id)) {
        throw new Error(`Plugin "${plugin.id}" has duplicate rule id "${rule.id}".`);
      }
      ruleIds.add(rule.id);
    }
    for (const form of plugin.forms) {
      if (!FORMS.includes(form)) {
        throw new Error(`Plugin "${plugin.id}" declares unknown form "${form}".`);
      }
      const refs = plugin.schemaRef[form];
      if (!Array.isArray(refs) || refs.length === 0) {
        throw new Error(`Plugin "${plugin.id}" declares no ${form} schemaRef paths.`);
      }
      for (const ref of refs) {
        if (!isValidFormPath(ref)) {
          throw new Error(`Plugin "${plugin.id}" declares malformed ${form} schemaRef path "${ref}".`);
        }
      }
      if (!MANIFESTS[form].includes(plugin.id)) {
        throw new Error(
          `Plugin "${plugin.id}" is registered for ${form} but its manifest does not list it.`,
        );
      }
    }
    byId.set(plugin.id, plugin);
  }

  return {
    manifestFor(form) {
      return [...MANIFESTS[form]];
    },
    pluginsFor(form) {
      return MANIFESTS[form].map((id) => {
        const plugin = byId.get(id);
        if (!plugin) {
          throw new Error(`Manifest ${form} lists "${id}" but no plugin is registered for it.`);
        }
        return plugin;
      });
    },
    permitsFor(pluginId, form) {
      return [...(byId.get(pluginId)?.schemaRef[form] ?? [])];
    },
    apply(pluginId, form, income, into, ctx) {
      const plugin = byId.get(pluginId);
      if (!plugin || !plugin.forms.includes(form)) {
        throw new Error(`Plugin ${pluginId} is not registered for ${form}.`);
      }
      const permits = plugin.schemaRef[form] ?? [];
      const draft = structuredClone(into) as object;
      const result = plugin.map(form, income, draft, ctx);
      const changes: string[] = [];
      changedPaths(into, draft, '', changes);
      for (const path of changes) {
        if (!isPermitted(path, permits)) {
          throw new PluginPermitError(pluginId, form, path);
        }
      }
      const target = into as Record<string, unknown>;
      for (const key of Object.keys(target)) delete target[key];
      Object.assign(target, draft as Record<string, unknown>);
      return result;
    },
  };
}
