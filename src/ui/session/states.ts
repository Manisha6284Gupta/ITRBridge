// The state list the form's StateCode accepts, with the names a person reads. The codes are the
// schema's own (data/cbdt/ITR-2_2026_Main_V1.2.json, definitions.StateCode); a name that is not
// here is refused rather than guessed, so a typo can never become a wrong state on the file.
import rows from '../../../data/ui/states.en.json';

export interface StateRow {
  code: string;
  name: string;
}

export const STATES = rows as StateRow[];

/** The choice list: the value stored is the name, because a code is not something to show. */
export const STATE_OPTIONS = STATES.map((row) => ({ value: row.name, label: row.name }));

export function stateCode(name: string): string {
  const row = STATES.find((entry) => entry.name === name);
  if (row === undefined) throw new Error(`unknown state "${name}"`);
  return row.code;
}

/** The name for a form code, or undefined when the list does not know it. */
export function stateName(code: string): string | undefined {
  return STATES.find((entry) => entry.code === code)?.name;
}
