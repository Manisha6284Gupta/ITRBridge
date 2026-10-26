// Task 22: L2 correctness gate. Plugin rules see only their own permitted
// blocks (a read-scoped projection) and may not report a path outside that
// permit; core owns the cross-schedule batch. Task 20 reconciliation is not
// re-run here: applySummaries writes the totals and throws on drift before the
// validation layers, so L2 has no section/engine inputs to re-derive them from.
import { toRupees } from '../modules/money/money';
import type { FormKey, SectionPlugin } from '../sections/_contract';
import { isPermitted } from './registry';

type AnyRec = Record<string, any>;

export interface L2Violation {
  id: string;
  /** Form-root path (no `ITR.<form>` prefix), matching the plugin schemaRef vocabulary. */
  path: string;
  message: string;
}

export interface L2Result {
  violations: L2Violation[];
}

export class L2ScopeError extends Error {
  constructor(
    public pluginId: string,
    public form: FormKey,
    public ruleId: string,
    public path: string,
  ) {
    super(`Plugin ${pluginId} rule "${ruleId}" reported "${path}" outside its ${form} schemaRef permit.`);
    this.name = 'L2ScopeError';
  }
}

const isRecord = (value: unknown): value is AnyRec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: unknown): boolean =>
  typeof value === 'string' && value.trim() !== '';

const money = (value: unknown): number => (typeof value === 'number' ? value : 0);

// --- core batch -----------------------------------------------------------

/** ITR-1 rules 88/327, ITR-4 rule 108: cash above ₹2,000 per donee PAN is not eligible. */
const CASH_80G_CAP = 200_000;

const G_80G_GROUPS = [
  'Don100Percent',
  'Don50PercentNoApprReqd',
  'Don100PercentApprReqd',
  'Don50PercentApprReqd',
] as const;

const verificationViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  const id = 'core.verification-complete';
  const block = root.Verification;
  if (!isRecord(block)) {
    return [{ id, path: 'Verification', message: 'Verification: the declaration block is missing.' }];
  }
  const out: L2Violation[] = [];
  const declaration = block.Declaration;
  if (!isRecord(declaration)) {
    out.push({ id, path: 'Verification.Declaration', message: 'Verification: the declaration is missing.' });
  } else {
    for (const field of ['AssesseeVerName', 'FatherName', 'AssesseeVerPAN'] as const) {
      if (!nonEmpty(declaration[field])) {
        out.push({
          id,
          path: `Verification.Declaration.${field}`,
          message: `Verification: ${field} is required before filing.`,
        });
      }
    }
  }
  if (!nonEmpty(block.Capacity)) {
    out.push({ id, path: 'Verification.Capacity', message: 'Verification: Capacity is required (S/R/K/A).' });
  }
  // ITR-2's schema makes Place optional; ITR-1/3/4 require it.
  if (form !== 'ITR-2' && !nonEmpty(block.Place)) {
    out.push({ id, path: 'Verification.Place', message: 'Verification: Place is required before filing.' });
  }
  if (form === 'ITR-3' && !nonEmpty(block.Date)) {
    out.push({ id, path: 'Verification.Date', message: 'Verification: Date is required for ITR-3.' });
  }
  return out;
};

const cash80gViolations = (root: AnyRec): L2Violation[] => {
  const schedule = root.Schedule80G;
  if (!isRecord(schedule)) return [];
  const byPan = new Map<string, { cash: number; other: number; eligible: number }>();
  for (const groupName of G_80G_GROUPS) {
    const group = schedule[groupName];
    const rows = isRecord(group) ? group.DoneeWithPan : undefined;
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!isRecord(row) || !nonEmpty(row.DoneePAN)) continue;
      const pan = row.DoneePAN as string;
      const entry = byPan.get(pan) ?? { cash: 0, other: 0, eligible: 0 };
      entry.cash += money(row.DonationAmtCash);
      entry.other += money(row.DonationAmtOtherMode);
      entry.eligible += money(row.EligibleDonationAmt);
      byPan.set(pan, entry);
    }
  }
  const out: L2Violation[] = [];
  for (const [pan, entry] of byPan) {
    if (entry.cash > CASH_80G_CAP && entry.eligible > entry.other) {
      out.push({
        id: 'core.80g-cash-limit',
        path: 'Schedule80G',
        message: `80G donee ${pan}: cash donations of ₹${toRupees(entry.cash)} exceed ₹2,000; cash above ₹2,000 is not eligible (ITR-1 rules 88/327; ITR-4 rule 108).`,
      });
    }
  }
  return out;
};

const deductionBlock = (
  form: FormKey,
  root: AnyRec,
): { block: AnyRec | undefined; path: string } => {
  if (form === 'ITR-1') {
    return { block: root.ITR1_IncomeDeductions?.DeductUndChapVIA, path: 'ITR1_IncomeDeductions.DeductUndChapVIA' };
  }
  if (form === 'ITR-4') {
    return { block: root.IncomeDeductions?.DeductUndChapVIA, path: 'IncomeDeductions.DeductUndChapVIA' };
  }
  return { block: root.ScheduleVIA?.DeductUndChapVIA, path: 'ScheduleVIA.DeductUndChapVIA' };
};

const hra80ggViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  const hra = form === 'ITR-1' || form === 'ITR-4'
    ? money(root.ScheduleEA10_13A?.EligbleExmpAllwncUs13A)
    : money(root.ScheduleS?.Section10_13A?.EligbleExmpAllwncUs13A);
  const via = deductionBlock(form, root);
  const claim = money(via.block?.Section80GG);
  if (hra <= 0 || claim <= 0) return [];
  return [{
    id: 'core.hra-80gg-exclusive',
    path: `${via.path}.Section80GG`,
    message: '80GG cannot be claimed when HRA u/s 10(13A) is exempt (s.80GG; ITR-1 Validation Rule 119); remove one of the two claims.',
  }];
};

const ggaBusinessViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  if (form === 'ITR-4') return [];
  const via = deductionBlock(form, root);
  if (money(via.block?.Section80GGA) <= 0) return [];
  const filing = form === 'ITR-1' ? root.FilingStatus : root.PartA_GEN1?.FilingStatus;
  if (filing?.IncFrmBusOrProf !== 'Y') return [];
  return [{
    id: 'core.80gga-business',
    path: `${via.path}.Section80GGA`,
    message: '80GGA is not available when total income includes business/profession income.',
  }];
};

const CORE_RULES: Array<(form: FormKey, root: AnyRec) => L2Violation[]> = [
  verificationViolations,
  (_form, root) => cash80gViolations(root),
  hra80ggViolations,
  ggaBusinessViolations,
];

// --- plugin rules ---------------------------------------------------------

/** Copy only the permitted subtrees; sibling blocks stay invisible to the rule. */
const project = (source: AnyRec, permits: string[]): AnyRec => {
  const sorted = [...permits].sort((a, b) => a.split('.').length - b.split('.').length);
  const accepted: string[] = [];
  for (const permit of sorted) {
    const covered = accepted.some(
      (parent) => permit === parent || permit.startsWith(`${parent}.`) || permit.startsWith(`${parent}[`),
    );
    if (!covered) accepted.push(permit);
  }
  const out: AnyRec = {};
  for (const permit of accepted) {
    const parts = permit.split('.');
    let value: unknown = source;
    for (const part of parts) value = isRecord(value) ? value[part] : undefined;
    if (value === undefined) continue;
    let target = out;
    for (const part of parts.slice(0, -1)) {
      if (!isRecord(target[part])) target[part] = {};
      target = target[part];
    }
    target[parts[parts.length - 1]] = structuredClone(value);
  }
  return out;
};

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function runL2(form: FormKey, compiled: object, plugins: SectionPlugin[]): L2Result {
  const formKey = form.replace('-', '');
  const root = (compiled as AnyRec)?.ITR?.[formKey];
  if (!isRecord(root)) {
    throw new Error(`L2: the compiled ${form} form object is missing.`);
  }

  const violations: L2Violation[] = [];
  for (const rule of CORE_RULES) violations.push(...rule(form, root));

  for (const plugin of plugins) {
    if (!plugin.forms.includes(form)) continue;
    const permits = plugin.schemaRef[form] ?? [];
    if (permits.length === 0) {
      throw new Error(`Plugin ${plugin.id} declares no ${form} schemaRef permit for L2.`);
    }
    for (const rule of plugin.rules ?? []) {
      // Fresh view per rule: one check cannot poison another check's input.
      const view = { ITR: { [formKey]: project(root, permits) } };
      const finding = rule.check(view);
      if (finding === null) continue;
      if (typeof finding === 'string') {
        violations.push({ id: rule.id, path: permits[0], message: finding });
        continue;
      }
      if (!isPermitted(finding.path, permits)) {
        throw new L2ScopeError(plugin.id, form, rule.id, finding.path);
      }
      violations.push({ id: rule.id, path: finding.path, message: finding.message });
    }
  }

  violations.sort(
    (a, b) => compare(a.path, b.path) || compare(a.id, b.id) || compare(a.message, b.message),
  );
  return { violations };
}
