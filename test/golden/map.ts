// Test-local normalizer: mirrors the oracle's normalization (tax_engine.py
// compute_salary / compute_house_property / compute_other_sources). Task 10
// owns the production version of this mapping.
import type { NormalizedIncome } from '../../src/modules/types';

/** Rules amounts are rupees (golden inputs); ×100 once, at this boundary. */
export const rupees = (n: number): number => n * 100;

function housePropertyNets(
  props: { type?: string; rent_received?: number; municipal_taxes?: number; interest_paid?: number }[],
): { old: number; new: number; preClampOld: number } {
  let oldNet = 0;
  let newNet = 0;
  for (const p of props) {
    const interest = p.interest_paid ?? 0;
    const nav = Math.max(0, (p.rent_received ?? 0) - (p.municipal_taxes ?? 0));
    if (p.type === 'let_out') {
      // 30% NAV deduction is regime-INDEPENDENT (oracle L197, both regimes)
      oldNet += nav - 0.3 * nav - interest;
      newNet += nav - 0.3 * nav - interest;
    } else {
      oldNet -= Math.min(interest, 200_000); // self-occupied cap, old regime only
    }
  }
  const preClampOld = oldNet;
  if (oldNet < 0) oldNet = Math.max(oldNet, -200_000); // s.71(3A) clamp on the net
  if (newNet < 0) newNet = 0; // new regime: no HP loss set-off
  return { old: rupees(oldNet), new: rupees(newNet), preClampOld: rupees(preClampOld) };
}

export function fromOracleInput(inp: Record<string, unknown>): NormalizedIncome {
  const income = (inp.income ?? {}) as Record<string, unknown>;
  const sal = (income.salary ?? {}) as Record<string, number>;
  const gross = sal.gross ?? 0;
  const retire = Math.min(sal.exempt_retirement ?? 0, gross);
  const os = (income.other_sources ?? {}) as Record<string, number>;
  const hpRaw = income.house_property ?? [];
  const hpList = Array.isArray(hpRaw) ? hpRaw : [hpRaw];
  const ded = (inp.deductions ?? {}) as Record<string, number>;
  const cg = (income.capital_gains ?? {}) as Record<string, number>;
  const age = (inp.age_category as string) ?? 'regular';

  // 80TTA/80TTB auto-derivation (L271-277) — the normalizer's job once otherIncome is collapsed.
  const deductionsOld: Record<string, number> = { ...ded };
  const savings = os.savings_interest ?? 0;
  const fd = os.fd_interest ?? 0;
  const claimedTta = ded['80tta_ttb'] ?? 0;
  if (age === 'senior' || age === 'super_senior') {
    deductionsOld['80tta_ttb'] = Math.min(claimedTta || savings + fd, 50_000, savings + fd);
  } else if (deductionsOld['80tta_ttb'] === undefined) {
    deductionsOld['80tta_ttb'] = Math.min(claimedTta || savings, 10_000, savings);
  }

  const business = (income.business_presumptive_income as number) ?? 0;
  const hp = housePropertyNets(hpList as Parameters<typeof housePropertyNets>[0]);
  const selfOccInterest = (hpList as { type?: string; interest_paid?: number }[])
    .filter((p) => p.type !== 'let_out')
    .reduce((a, p) => a + (p.interest_paid ?? 0), 0);
  const taxes = (inp.taxes_paid ?? {}) as Record<string, number>;
  return {
    salary: rupees(gross - retire),
    salaryExemptAllowances: sal.exempt_allowances ? rupees(sal.exempt_allowances) : undefined,
    professionalTax: sal.professional_tax ? rupees(sal.professional_tax) : undefined,
    dividend: rupees(os.dividends ?? 0),
    houseProperty: hp.old,
    housePropertyNew: hp.new,
    otherIncome: rupees(savings + fd + (os.other ?? 0)),
    stcgSlab: cg.stcg_slab ? rupees(cg.stcg_slab) : undefined,
    familyPension: os.family_pension ? rupees(os.family_pension) : undefined,
    employerNps: ded['80ccd_2'] ? rupees(ded['80ccd_2']) : undefined,
    basicPlusDa: sal.basic_plus_da ? rupees(sal.basic_plus_da) : undefined,
    agricultural: 0,
    // Warning-channel inputs only (mixed-presumptive condition, HP note flags).
    tds: taxes.tds ? rupees(taxes.tds) : undefined,
    tcs: taxes.tcs ? rupees(taxes.tcs) : undefined,
    hpSelfOccInterest: selfOccInterest ? rupees(selfOccInterest) : undefined,
    hpPreClampNet: hp.preClampOld,
    deductionsOld: Object.fromEntries(Object.entries(deductionsOld).map(([k, v]) => [k, rupees(v ?? 0)])),
    specialPlus: {
      stcg111a: rupees(cg.stcg_111a ?? 0),
      ltcg112a: rupees(cg.ltcg_112a ?? 0),
      ltcg112: rupees(cg.ltcg_other ?? 0),
      vda: cg.vda ? rupees(cg.vda) : undefined,
      winnings: os.winnings ? rupees(os.winnings) : undefined,
    },
    capitalLossBf: 0,
    bflLoss: 0,
    presumptive: {
      applicable: business > 0,
      section: (income.presumptive_section as '44AD' | '44ADA') ?? undefined,
      turnover: 0,
      profit: rupees(business),
      cashShare: 0,
    },
  };
}
