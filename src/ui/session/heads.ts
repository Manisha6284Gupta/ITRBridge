import { registerPlugins } from '../../core/registry';
import { ALL_PLUGINS } from '../../forms/plugins';
import type { FormKey } from '../scenes/_contract';

const registry = registerPlugins(ALL_PLUGINS);

/** The form's composed heads, in manifest order — never a list hardcoded per form. */
export function headsFor(form: FormKey): string[] {
  return registry.manifestFor(form);
}
