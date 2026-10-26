// Test-local normalizer: mirrors the oracle's normalization (tax_engine.py
// compute_salary / compute_house_property / compute_other_sources). Task 10
// owns the production version of this mapping; HP now uses the production
// core/houseProperty normalizer so the golden sweep pins that code.
import type { HousePropertyFrag, NormalizedIncome } from '../../src/modules/types';
import { normalizeHouseProperty } from '../../src/core/houseProperty';

/** Rules amounts are rupees (golden inputs); ×100 once, at this boundary. */
export const rupees = (n: number): number => n * 100;

function housePropertyNets(
  props: { type?: string; rent_received?: number; municipal_taxes?: number; interest_paid?: number }[],
): { old: number; new: number; preClampOld: number } {
  const result = normalizeHouseProperty({
    properties: props.map((property) => {
      const row: HousePropertyFrag['properties'][number] = {
        type: property.type === 'let_out' ? 'let_out' : 'self_occupied',
        address: { addrDetail: 'golden', cityOrTownOrDistrict: 'golden', stateCode: '19', countryCode: '91' },
        owner: 'SE',
        sharePercent: 100,
        rentReceived: rupees(property.rent_received ?? 0),
        municipalTaxes: rupees(property.municipal_taxes ?? 0),
        interestPaid: rupees(property.interest_paid ?? 0),
      };
      // The oracle's self-occupied model assumes the ₹2L purchase/construction
      // category; the production contract requires that flag explicitly.
      if (row.type === 'self_occupied' && row.interestPaid > 0) {
        row.loan = {
          lenderType: 'B',
          lenderName: 'golden',
          accountNo: 'golden',
          date: '2020-04-01',
          totalLoan: 0,
          outstanding: 0,
          interest: row.interestPaid,
          qualifiesFor2L: true,
        };
      }
      return row;
    }),
  });
  return { old: result.old, new: result.new, preClampOld: result.preClampOld };
}

export function fromOracleInput(inp: Record<string, unknown>): NormalizedIncome {
  const income = (inp.income ?? {}) as Record<string, unknown>;
  const sal = (income.salary ?? {}) as Record<string, any>;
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
    employerNpsGovernment: typeof sal.employer_nps_government === 'boolean'
      ? sal.employer_nps_government
      : undefined,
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
    relief89: inp.relief_89 ? rupees(inp.relief_89 as number) : undefined,
    presumptive: {
      applicable: business > 0,
      section: (income.presumptive_section as '44AD' | '44ADA') ?? undefined,
      turnover: 0,
      profit: rupees(business),
      cashShare: 0,
    },
  };
}
