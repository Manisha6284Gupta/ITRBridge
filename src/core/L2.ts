// Task 22: L2 correctness gate. Plugin rules see only their own permitted
// blocks (a read-scoped projection) and may not report a path outside that
// permit; core owns the cross-schedule batch. Task 20 reconciliation is not
// re-run here: applySummaries writes the totals and throws on drift before the
// validation layers, so L2 has no section/engine inputs to re-derive them from.
// Compiled-form money is whole rupees (D29); engine constants stay in paise and
// are converted once at this boundary.
import { CAP_80G_CASH, RATE_80G_BP } from '../modules/engine/constants';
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

/** A compiled-form value that cannot be read as a non-negative integer amount. */
export class L2TypeError extends Error {
  constructor(
    public readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = 'L2TypeError';
  }
}

const isRecord = (value: unknown): value is AnyRec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: unknown): boolean =>
  typeof value === 'string' && value.trim() !== '';

/** Absent optional amounts read as zero; malformed values are loud. */
const amount = (value: unknown, path: string): number => {
  if (value === undefined || value === null) return 0;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new L2TypeError(path, `L2: ${path} must be a non-negative integer amount.`);
  }
  return value;
};

/** Schema-required amounts never disappear as zero. */
const requiredAmount = (value: unknown, path: string): number => {
  if (value === undefined || value === null) {
    throw new L2TypeError(path, `L2: ${path} is missing.`);
  }
  return amount(value, path);
};

// --- core batch -----------------------------------------------------------

/** ITR-1 rules 88/327, ITR-4 rule 108: cash above ₹2,000 per donee PAN is not eligible. */
const CASH_80G_CAP_RUPEES = toRupees(CAP_80G_CASH);

const G_80G_GROUPS = [
  { key: 'Don100Percent', category: '100' },
  { key: 'Don50PercentNoApprReqd', category: '50_no_appr' },
  { key: 'Don100PercentApprReqd', category: '100_appr' },
  { key: 'Don50PercentApprReqd', category: '50_appr' },
] as const;

const CAPACITY_VALUES: Record<FormKey, string> = {
  'ITR-1': 'S/R',
  'ITR-2': 'S/R/K/A',
  'ITR-3': 'S/R/K/A',
  'ITR-4': 'S/R/K/P',
};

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
    out.push({
      id,
      path: 'Verification.Capacity',
      message: `Verification: Capacity is required (${CAPACITY_VALUES[form]}).`,
    });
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

interface DeductionBlocks {
  /** Allowed (post-cap) Chapter VI-A block. */
  allowed?: AnyRec;
  /** User-claimed Chapter VI-A block, when the form carries one. */
  claimed?: AnyRec;
  /** Form-root path of the allowed block. */
  path: string;
}

const deductionBlock = (form: FormKey, root: AnyRec): DeductionBlocks => {
  if (form === 'ITR-1') {
    const block = root.ITR1_IncomeDeductions;
    return {
      allowed: isRecord(block) && isRecord(block.DeductUndChapVIA) ? block.DeductUndChapVIA : undefined,
      claimed: isRecord(block) && isRecord(block.UsrDeductUndChapVIA) ? block.UsrDeductUndChapVIA : undefined,
      path: 'ITR1_IncomeDeductions.DeductUndChapVIA',
    };
  }
  if (form === 'ITR-4') {
    const block = root.IncomeDeductions;
    return {
      allowed: isRecord(block) && isRecord(block.DeductUndChapVIA) ? block.DeductUndChapVIA : undefined,
      claimed: isRecord(block) && isRecord(block.UsrDeductUndChapVIA) ? block.UsrDeductUndChapVIA : undefined,
      path: 'IncomeDeductions.DeductUndChapVIA',
    };
  }
  const block = root.ScheduleVIA;
  return {
    allowed: isRecord(block) && isRecord(block.DeductUndChapVIA) ? block.DeductUndChapVIA : undefined,
    claimed: isRecord(block) && isRecord(block.UsrDeductUndChapVIA) ? block.UsrDeductUndChapVIA : undefined,
    path: 'ScheduleVIA.DeductUndChapVIA',
  };
};

const deductionClaim = (via: DeductionBlocks, field: string): number => Math.max(
  amount(via.claimed?.[field], `${via.path}.${field}`),
  amount(via.allowed?.[field], `${via.path}.${field}`),
);

const cash80gViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  const schedule = root.Schedule80G;
  // Aggregate-only claims are a documented v1 path (D32): the deductions
  // plugin keeps the aggregate, writes no donee rows, and leaves a loud
  // leftover. L2 has no cash rows to test in that case, so it does not
  // duplicate or escalate the plugin's warning.
  if (schedule === undefined) return [];
  if (!isRecord(schedule)) {
    throw new L2TypeError('Schedule80G', 'L2: Schedule80G must be an object when present.');
  }

  const byPan = new Map<string, Array<{ cash: number; other: number; eligible: number; rateBp: number }>>();
  let rowCount = 0;
  for (const group of G_80G_GROUPS) {
    const node = schedule[group.key];
    const rows = isRecord(node) ? node.DoneeWithPan : undefined;
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) {
      throw new L2TypeError(`Schedule80G.${group.key}.DoneeWithPan`, 'L2: 80G DoneeWithPan must be an array.');
    }
    rows.forEach((row, index) => {
      const base = `Schedule80G.${group.key}.DoneeWithPan[${index}]`;
      if (!isRecord(row)) throw new L2TypeError(base, 'L2: 80G donee row must be an object.');
      if (!nonEmpty(row.DoneePAN)) {
        throw new L2TypeError(`${base}.DoneePAN`, 'L2: 80G DoneePAN is required for the cash-cap check.');
      }
      // ITR-4 makes the cash/other split optional; an absent split must not
      // hide cash, so the total donation is treated as cash until the split
      // says otherwise. ITR-1/2/3 make both fields required: absent is loud.
      let cash: number;
      let other: number;
      if (form === 'ITR-4') {
        other = amount(row.DonationAmtOtherMode, `${base}.DonationAmtOtherMode`);
        if (row.DonationAmtCash === undefined) {
          const total = amount(row.DonationAmt, `${base}.DonationAmt`);
          if (total < other) {
            throw new L2TypeError(base, `L2: ${base}.DonationAmt is less than DonationAmtOtherMode.`);
          }
          cash = total - other;
        } else {
          cash = amount(row.DonationAmtCash, `${base}.DonationAmtCash`);
        }
      } else {
        cash = requiredAmount(row.DonationAmtCash, `${base}.DonationAmtCash`);
        other = requiredAmount(row.DonationAmtOtherMode, `${base}.DonationAmtOtherMode`);
      }
      const entry = {
        cash,
        other,
        eligible: requiredAmount(row.EligibleDonationAmt, `${base}.EligibleDonationAmt`),
        rateBp: RATE_80G_BP[group.category],
      };
      const pan = row.DoneePAN as string;
      const list = byPan.get(pan) ?? [];
      list.push(entry);
      byPan.set(pan, list);
      rowCount += 1;
    });
  }

  if (rowCount === 0) return [];

  const out: L2Violation[] = [];
  for (const [pan, rows] of byPan) {
    const cash = rows.reduce((sum, row) => sum + row.cash, 0);
    if (cash <= CASH_80G_CAP_RUPEES) continue;
    // Minimum cash that must have been included to support the claimed
    // eligible amount. It is a per-PAN budget: only ₹2,000 of cash is eligible.
    const needed = rows.reduce(
      (sum, row) => sum + Math.max(0, Math.ceil((row.eligible * 10_000) / row.rateBp) - row.other),
      0,
    );
    if (needed > CASH_80G_CAP_RUPEES) {
      const eligible = rows.reduce((sum, row) => sum + row.eligible, 0);
      out.push({
        id: 'core.80g-cash-limit',
        path: 'Schedule80G',
        message: `80G donee ${pan}: eligible donation of ₹${eligible} cannot be supported by the first ₹2,000 of cash (cash donations ₹${cash}); cash above ₹2,000 is not eligible (ITR-1 rules 88/327; ITR-4 rule 108).`,
      });
    }
  }
  return out;
};

const hraSection = (form: FormKey, root: AnyRec): { block?: AnyRec; path: string } => {
  if (form === 'ITR-1' || form === 'ITR-4') {
    return {
      block: isRecord(root.ScheduleEA10_13A) ? root.ScheduleEA10_13A : undefined,
      path: 'ScheduleEA10_13A',
    };
  }
  const scheduleS = root.ScheduleS;
  return {
    block: isRecord(scheduleS) && isRecord(scheduleS.Section10_13A) ? scheduleS.Section10_13A : undefined,
    path: 'ScheduleS.Section10_13A',
  };
};

const hra80ggViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  const via = deductionBlock(form, root);
  if (deductionClaim(via, 'Section80GG') <= 0) return [];
  const hra = hraSection(form, root);
  const receipt = amount(hra.block?.ActlHRARecv, `${hra.path}.ActlHRARecv`);
  const exempt = amount(hra.block?.EligbleExmpAllwncUs13A, `${hra.path}.EligbleExmpAllwncUs13A`);
  if (receipt <= 0 && exempt <= 0) return [];
  return [{
    id: 'core.hra-80gg-exclusive',
    path: `${via.path}.Section80GG`,
    message: '80GG cannot be claimed when HRA is received or exempt u/s 10(13A) (s.80GG; ITR-1 Validation Rule 119); remove one of the two claims.',
  }];
};

const ggaBusinessViolations = (form: FormKey, root: AnyRec): L2Violation[] => {
  const via = deductionBlock(form, root);
  if (deductionClaim(via, 'Section80GGA') <= 0) return [];
  if (form !== 'ITR-3') return []; // ITR-1/2/4 cannot carry a business head.
  // s.80GGA bars the deduction only when GTI INCLUDES business/profession
  // income, so the test is the computed PGBP total (a loss does not bar it).
  // This is the total summaries writes after the business section, not the
  // form-choice flag: ITR-3 can be selected for a business head showing a loss.
  const path = 'PartB-TI.ProfBusGain.TotProfBusGain';
  const prof = root['PartB-TI']?.ProfBusGain;
  const total = isRecord(prof) ? prof.TotProfBusGain : undefined;
  if (total === undefined || total === null) {
    return [{
      id: 'core.80gga-business',
      path,
      message: '80GGA is claimed but the ITR-3 business-income total is missing; the business-income bar cannot be verified.',
    }];
  }
  if (amount(total, path) === 0) return [];
  return [{
    id: 'core.80gga-business',
    path: `${via.path}.Section80GGA`,
    message: '80GGA is not available when total income includes business/profession income.',
  }];
};

const CORE_RULES: Array<(form: FormKey, root: AnyRec) => L2Violation[]> = [
  verificationViolations,
  cash80gViolations,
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
