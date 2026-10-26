// Snapshots itr-wala's tax_engine.py output into test/golden/cases.json.
// The oracle is the source of expected values (AGENTS.md). Determinism:
// every case pins financial_year/purpose/dates and its own `today`, and the
// file carries no generation timestamp. Python or oracle missing => warn and
// leave the committed snapshot untouched; an oracle error => fail loudly.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test', 'golden', 'cases.json');
const WRAPPER = join(ROOT, 'scripts', 'oracle_run.py');
const ORACLE = 'C:\\AI\\learning\\itr-wala\\skills\\itr-wala\\scripts\\tax_engine.py';
const TODAY = '2026-10-23';

const ret = (income, extra = {}) => ({
  financial_year: '2025-26',
  purpose: 'return',
  regime: 'both',
  age_category: 'regular',
  residential_status: 'resident',
  due_date: '2026-07-31',
  filing_date: '2026-07-28',
  income,
  ...extra,
});

const business = (income, extra = {}) =>
  ret(income, { due_date: '2026-08-31', ...extra });

const salary = (gross, extra = {}) => ({ salary: { gross, ...extra } });

const cases = [
  { id: 'simple_salary_12.5L', note: 'New regime nil tax at ₹12.5L gross; old regime for comparison.', input: ret(salary(1_250_000)) },
  { id: 'salary_12.75L_zero_tax', note: '₹75k standard deduction lands total income exactly at ₹12L (full rebate).', input: ret(salary(1_275_000)) },
  { id: 'exactly_12L_full_rebate', note: '₹12L gross salary; rebate covers slab tax in the new regime.', input: ret(salary(1_200_000)) },
  { id: 'just_over_12L_marginal_87a', note: 'Total income ₹12.1L: 87A marginal relief case.', input: ret(salary(1_285_000)) },
  { id: 'surcharge_band_jump', note: 'Taxable income just above ₹50L: 10% surcharge tier.', input: ret(salary(5_100_000)) },
  { id: 'surcharge_1cr', note: 'Taxable income just above ₹1Cr: 15% surcharge tier.', input: ret(salary(10_100_000)) },
  { id: 'surcharge_2cr_new_cap', note: 'Taxable income just above ₹2Cr: 25% tier; new regime capped at 25%.', input: ret(salary(20_100_000)) },
  { id: 'surcharge_5cr_old_37', note: 'Taxable income just above ₹5Cr: old 37% tier vs new 25% cap.', input: ret(salary(50_100_000)) },
  { id: 'salary_5L', note: 'Low-income salary band.', input: ret(salary(500_000)) },
  { id: 'salary_7.5L', note: 'Salary band crossing the 5% slab.', input: ret(salary(750_000)) },
  { id: 'salary_10L', note: 'Salary band crossing the 10% slab.', input: ret(salary(1_000_000)) },
  { id: 'salary_15L', note: 'Salary band crossing the 15% slab.', input: ret(salary(1_500_000)) },
  { id: 'salary_20L', note: 'Salary band crossing the 20% slab.', input: ret(salary(2_000_000)) },
  { id: 'salary_24L', note: 'Salary band ending at the 25% boundary.', input: ret(salary(2_400_000)) },
  { id: 'salary_25L', note: 'Salary band entering the 30% slab.', input: ret(salary(2_500_000)) },
  { id: 'salary_30L', note: 'Salary band in the 30% slab.', input: ret(salary(3_000_000)) },
  { id: 'senior_old_slabs', note: 'Senior citizen old-regime slabs (₹3L exemption).', input: ret(salary(900_000), { age_category: 'senior' }) },
  { id: 'super_senior_old_slabs', note: 'Super-senior old-regime slabs (₹5L exemption, no 5% band).', input: ret(salary(1_200_000), { age_category: 'super_senior' }) },
  { id: 'cg_112a_at_exemption', note: '112A gain exactly at the ₹1.25L exemption; salary uses up the basic exemption.', input: ret({ salary: { gross: 500_000 }, capital_gains: { ltcg_112a: 125_000 } }) },
  { id: 'cg_112a_boundary_plus1', note: '112A gain one rupee over the exemption; oracle rounds the ₹0.125 special tax to 0.', input: ret({ salary: { gross: 500_000 }, capital_gains: { ltcg_112a: 125_001 } }) },
  { id: 'cg_112a_large', note: '112A gain above the basic exemption: absorption then 12.5%.', input: ret({ capital_gains: { ltcg_112a: 500_000 } }) },
  { id: 'cg_111a_20pct', note: 'STCG 111A at 20%; salary fills the basic exemption.', input: ret({ salary: { gross: 500_000 }, capital_gains: { stcg_111a: 200_000 } }) },
  { id: 'cg_112_other', note: 'Other LTCG 112 at 12.5%; salary fills the basic exemption.', input: ret({ salary: { gross: 500_000 }, capital_gains: { ltcg_other: 300_000 } }) },
  { id: 'cg_mixed_111a_112a', note: 'Mixed 111A and 112A gains with salary.', input: ret({ salary: { gross: 500_000 }, capital_gains: { stcg_111a: 100_000, ltcg_112a: 150_000 } }) },
  { id: 'cg_112a_with_salary', note: '112A gained alongside salary: eligibility uses total income.', input: ret({ salary: { gross: 1_000_000 }, capital_gains: { ltcg_112a: 200_000 } }) },
  { id: 'presumptive_44ad_income', note: '44AD declared presumptive income; business due date.', input: business({ business_presumptive_income: 1_500_000, presumptive_section: '44AD' }) },
  { id: 'presumptive_44ada_income', note: '44ADA declared presumptive income; business due date.', input: business({ business_presumptive_income: 1_200_000, presumptive_section: '44ADA' }) },
  { id: 'presumptive_with_salary', note: 'Mixed presumptive business and salary: engine emits its mixed-income warning.', input: business({ salary: { gross: 600_000 }, business_presumptive_income: 800_000, presumptive_section: '44AD' }) },
  { id: 'old_regime_deductions', note: '80C/80CCD(1B)/80D/80CCD(2) claims; 80CCD(2) differs by regime.', input: ret({ salary: { gross: 1_500_000, basic_plus_da: 800_000, employer_nps_government: false } }, { deductions: { '80c': 150_000, '80ccd_1b': 50_000, '80d': 25_000, '80ccd_2': 100_000 } }) },
  { id: 'hra_exempt_old', note: 'HRA/LTA exempt allowances and professional tax (old regime only).', input: ret({ salary: { gross: 1_500_000, exempt_allowances: 300_000, professional_tax: 2_400 } }) },
  { id: 'senior_80ttb', note: 'Senior savings+FD interest: 80TTB auto-derivation.', input: ret({ other_sources: { savings_interest: 100_000, fd_interest: 300_000 } }, { age_category: 'senior' }) },
  { id: 'tds_refund', note: 'TDS above liability: refund case.', input: ret(salary(1_200_000), { taxes_paid: { tds: 50_000 } }) },
  { id: 'late_filing_234A_B', note: 'Filed after the due date: 234A/234B with payment-date stops.', input: ret(salary(1_500_000), { filing_date: '2026-09-15', taxes_paid: { tds: 100_000 } }) },
  { id: 'advance_tax_instalments', note: 'Advance-tax challans: 234C instalment computation.', input: ret(salary(2_000_000), { taxes_paid: { tds: 100_000, advance_tax: [{ date: '2025-12-10', amount: 50_000 }] } }) },
  { id: 'no_tds_234b', note: 'No credits: 234B advance-tax default.', input: ret(salary(2_000_000)) },
  { id: 'vda_30pct', note: 'VDA/crypto at 30% flat.', input: ret({ capital_gains: { vda: 300_000 } }) },
  { id: 'winnings_30pct', note: 'Lottery/online-game winnings at 30% flat.', input: ret({ other_sources: { winnings: 100_000 } }) },
  { id: 'house_property_self_occupied', note: 'Self-occupied home-loan interest: regime-dependent treatment.', input: ret({ salary: { gross: 2_000_000 }, house_property: [{ type: 'self_occupied', interest_paid: 180_000 }] }) },
  { id: 'house_property_let_out', note: 'Let-out property: 30% NAV deduction and interest.', input: ret({ salary: { gross: 1_500_000 }, house_property: [{ type: 'let_out', rent_received: 600_000, municipal_taxes: 20_000, interest_paid: 150_000 }] }) },
  { id: 'family_pension', note: 'Family pension: s.57(iia) deduction capped per regime.', input: ret({ other_sources: { family_pension: 200_000 } }) },
  { id: 'relief_89', note: 's.89(1) relief transcribed from Form 10E.', input: ret(salary(1_500_000), { relief_89: 50_000 }) },
  // Task-5 review additions: the only oracle cases where surcharge marginal
  // relief interacts with a 112A bucket whose taxable ≠ in_ti, and with the
  // dividend top-slab attribution (rate > 15%) — the sweep could not see either.
  { id: 'surcharge_cg_112a_relief', note: 'Taxable just above ₹50L WITH 112A above the ₹1.25L exemption: total-measure marginal relief shrinks by in_ti (not taxable).', input: ret({ salary: { gross: 4_900_000 }, capital_gains: { ltcg_112a: 200_000 } }) },
  { id: 'surcharge_dividend_cap', note: 'Dividend plus salary crossing ₹2Cr inclusively, 112A present: 25% excl tier, 15% cap with dividend top-slab attribution, excl-measure relief.', input: ret({ salary: { gross: 25_000_000 }, other_sources: { dividends: 1_000_000 }, capital_gains: { ltcg_112a: 300_000 } }) },
  // Task-7 additions: the committed set had no case with positive 234A/B/C
  // (every interest field was zero), so this region had no oracle pin.
  { id: 'interest_234a_belated_no_tds', note: 'Belated, no TDS/advance: positive 234A (day-after-due months), 234B (Apr-1 anchor) and 234C (two quarterly shortfalls).', input: ret({ salary: { gross: 1_500_000 } }, { filing_date: '2026-09-15' }) },
  { id: 'interest_234b_payment_stop', note: 'Partial advance + a mid-year self-assessment payment: 234B charges only months since the previous stop (s.234B(2)).', input: ret({ salary: { gross: 2_000_000 } }, { taxes_paid: { tds: 50_000, advance_tax: [{ date: '2026-01-10', amount: 50_000 }], self_assessment: [{ date: '2026-06-10', amount: 30_000 }] } }) },
  { id: 'interest_234c_special_rate_exempt', note: 'D43: 112A tax paid by 31 Mar; the special slice is excluded from every 234C instalment shortfall.', input: ret({ salary: { gross: 1_500_000 }, capital_gains: { ltcg_112a: 500_000 } }, { filing_date: '2026-09-15', taxes_paid: { special_rate_tax: 46_875, special_rate_tax_paid_by: '2026-03-31' } }) },
  { id: 'interest_senior_no_advance', note: 'Senior, no business, belated: 234A positive but 234B/234C waived (s.207(2)).', input: ret({ salary: { gross: 1_500_000 } }, { age_category: 'senior', filing_date: '2026-09-15' }) },
  // Tasks 6-8 review additions: every ported warning branch gets an oracle pin
  // (the sweep previously left six branches with zero coverage), plus the
  // business-due-date interest shape.
  { id: 'hp_loss_setoff_carryforward', note: 'HP loss sets off against 111A and the remainder carries forward: both set-off notes (old regime).', input: ret({ salary: { gross: 10_000 }, house_property: [{ type: 'let_out', rent_received: 0, municipal_taxes: 0, interest_paid: 200_000 }], capital_gains: { stcg_111a: 100_000 } }) },
  { id: 'old_80c_cap_note', note: '80C above ₹1.5L in the old regime: capped-deduction warning.', input: ret({ salary: { gross: 2_000_000 } }, { deductions: { '80c': 200_000 } }) },
  { id: 'new_rebate_special_note', note: 'Special-rate income lifts total income over ₹12L: new-regime rebate-erosion warning.', input: ret({ salary: { gross: 1_100_000 }, capital_gains: { ltcg_112a: 200_000 } }) },
  { id: 'old_rebate_111a_note', note: 'Old-regime 87A rebate applied against 111A tax: verify-before-filing warning.', input: ret({ salary: { gross: 300_000 }, capital_gains: { stcg_111a: 150_000 } }) },
  { id: 'old_rebate_vda_note', note: 'Old-regime rebate never applies to VDA tax: denial warning.', input: ret({ salary: { gross: 420_000 }, capital_gains: { vda: 50_000 } }) },
  { id: 'presumptive_no_section_mixed', note: 'Biz income without a 44AD/44ADA section plus salary: quarterly-instalment warning.', input: ret({ salary: { gross: 600_000 }, business_presumptive_income: 500_000 }) },
  { id: 'presumptive_legacy_note', note: 'Legacy no-section presumptive-only input: record-the-section warning.', input: ret({ business_presumptive_income: 500_000 }) },
  { id: 'interest_presumptive_belated', note: 'Presumptive business due date, belated: positive 234A and the single 15-Mar 234C instalment.', input: business({ business_presumptive_income: 2_000_000, presumptive_section: '44AD' }, { filing_date: '2026-09-15' }) },
  { id: 'hp_loss_cap_note', note: 'HP loss above the ₹2L set-off cap: clamp warning (old), carry-forward warning, and the new-regime loss note.', input: ret({ salary: { gross: 10_000 }, house_property: [{ type: 'let_out', rent_received: 0, municipal_taxes: 0, interest_paid: 400_000 }] }) },
  { id: 'old_80dd_cap', note: '80DD above the ₹1.25L maximum: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80dd': 200_000 } }) },
  { id: 'old_80u_cap', note: '80U above the ₹1.25L maximum: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80u': 200_000 } }) },
  { id: 'old_80ddb_cap', note: '80DDB above the ₹1L maximum: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80ddb': 120_000 } }) },
  { id: 'old_80ee_cap', note: '80EE above ₹50k: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80ee': 60_000 } }) },
  { id: 'old_80eea_cap', note: '80EEA above ₹1.5L: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80eea': 160_000 } }) },
  { id: 'old_80eeb_cap', note: '80EEB above ₹1.5L: old-regime cap/warning, new-regime skip.', input: ret(salary(1_500_000), { deductions: { '80eeb': 160_000 } }) },
  { id: 'old_80ggc_uncapped', note: '80GGC political donation: 100% uncapped, old-only.', input: ret(salary(1_500_000), { deductions: { '80ggc': 100_000 } }) },
  { id: 'old_80gga_uncapped', note: '80GGA scientific-research donation: 100% uncapped, old-only.', input: ret(salary(1_500_000), { deductions: { '80gga': 100_000 } }) },
  { id: 'old_80e_education_loan', note: 's.80E education-loan interest: old-regime deduction, new-regime loud skip (register D16).', input: ret(salary(1_200_000), { deductions: { '80e': 40_000 } }) },
  { id: 'all_new_va_deductions', note: 'All new Chapter VI-A sections at their caps: pins the new-regime skip label order.', input: ret(salary(2_000_000), { deductions: { '80dd': 125_000, '80u': 75_000, '80ddb': 40_000, '80ee': 50_000, '80eea': 150_000, '80eeb': 150_000, '80ggc': 100_000, '80gga': 100_000 } }) },
];

function findPython() {
  for (const candidate of [['python'], ['py', '-3']]) {
    const probe = spawnSync(candidate[0], [...candidate.slice(1), '--version'], { encoding: 'utf8' });
    if (probe.status === 0) return candidate;
  }
  return null;
}

function skip(message) {
  console.warn(`oracle:sync skipped - ${message}. ${OUT} left untouched.`);
  process.exit(0);
}

if (!existsSync(ORACLE)) skip(`oracle not found at ${ORACLE}`);
if (!existsSync(WRAPPER)) skip(`wrapper not found at ${WRAPPER}`);
const python = findPython();
if (!python) skip('Python not found (tried python, py -3)');

const request = JSON.stringify({
  cases: cases.map(({ id, input }) => ({ id, input, today: TODAY })),
});

const run = spawnSync(python[0], [...python.slice(1), WRAPPER], {
  input: request,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
if (run.error) skip(String(run.error));
if (run.status !== 0) {
  console.error(run.stderr || run.stdout || `oracle_run.py exited ${run.status}`);
  process.exit(1);
}

const payload = JSON.parse(run.stdout);
if (payload.cases.length !== cases.length) {
  console.error(`oracle:sync expected ${cases.length} results, got ${payload.cases.length}`);
  process.exit(1);
}
const byId = new Map(payload.cases.map((entry) => [entry.id, entry.result]));

const doc = {
  meta: {
    source: 'itr-wala skills/itr-wala/scripts/tax_engine.py',
    oracle_path: ORACLE,
    engine_version: payload.engine_version,
    unit: 'rupees',
    conversion: 'Tests convert rupee amounts to paise once, at load (x100).',
    today_policy: `pinned per case to ${TODAY}`,
  },
  manifest: cases.map(({ id, note }) => ({ id, description: note })),
  cases: cases.map(({ id, note, input }) => ({
    id,
    note,
    today: TODAY,
    input,
    expected: byId.get(id),
  })),
};

writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`oracle:sync wrote ${cases.length} cases (engine ${payload.engine_version}) -> ${OUT}`);
