// Task 22: L2 rule wiring. Plugin rules run against a read-scoped projection of
// the compiled form; core rules cover the cross-schedule batch. Every finding
// carries a form-root path and the list is sorted, so callers get deterministic
// output. Compiled forms are in whole rupees (D29), so the 80G cash cap is
// compared in rupees, never in the engine's internal paise.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleIncome } from '../../src/core/income';
import { L2ScopeError, L2TypeError, runL2 } from '../../src/core/L2';
import { registerPlugins } from '../../src/core/registry';
import { buildSkeleton } from '../../src/core/skeleton';
import { deductions } from '../../src/sections/deductions';
import { houseProperty } from '../../src/sections/houseProperty';
import { identity } from '../../src/sections/identity';
import { otherSources } from '../../src/sections/otherSources';
import { salary } from '../../src/sections/salary';
import type { FormKey, SectionPlugin } from '../../src/sections/_contract';
import type { Fragments, NormalizedIncome } from '../../src/modules/types';

const HERE = dirname(fileURLToPath(import.meta.url));

type AnyRec = Record<string, any>;

const verification = (): AnyRec => ({
  Declaration: {
    AssesseeVerName: 'RAVI K SHARMA',
    FatherName: 'K SHARMA',
    AssesseeVerPAN: 'ABCDE1234F',
  },
  Capacity: 'S',
  Place: 'PUNE',
});

const form = (): AnyRec => ({ Verification: verification() });

const itr3Form = (): AnyRec => {
  const root = form();
  root.Verification.Date = '2026-10-27';
  return root;
};

const compiled = (key: FormKey, root: AnyRec): AnyRec => ({
  ITR: { [key.replace('-', '')]: root },
});

const fakePlugin = (
  rules: NonNullable<SectionPlugin['rules']>,
  permits = ['PersonalInfo'],
  forms: FormKey[] = ['ITR-1'],
): SectionPlugin => ({
  id: 'fake-plugin',
  forms,
  schemaRef: Object.fromEntries(forms.map((formKey) => [formKey, permits])) as SectionPlugin['schemaRef'],
  map: () => ({ sectionTotals: { head: 'fake', grossThisSection: 0 }, leftovers: [] }),
  rules,
});

const schedule80G = (rows: AnyRec[], group = 'Don100Percent'): AnyRec => ({
  Don100Percent: { DoneeWithPan: [] },
  Don50PercentNoApprReqd: { DoneeWithPan: [] },
  Don100PercentApprReqd: { DoneeWithPan: [] },
  Don50PercentApprReqd: { DoneeWithPan: [] },
  [group]: { DoneeWithPan: rows },
});

const donee = (pan: string, cash: number, other: number, eligible: number): AnyRec => ({
  DoneePAN: pan,
  DonationAmtCash: cash,
  DonationAmtOtherMode: other,
  EligibleDonationAmt: eligible,
});

const claim80g = (amount: number): AnyRec => ({
  ITR1_IncomeDeductions: { DeductUndChapVIA: { Section80G: amount } },
});

describe('runL2 - core batch', () => {
  it('passes a complete ITR-1 return with no plugin findings', () => {
    expect(runL2('ITR-1', compiled('ITR-1', form()), [])).toEqual({ violations: [] });
  });

  it('requires every schema-required verification field', () => {
    const root = form();
    delete root.Verification.Declaration.FatherName;
    root.Verification.Place = '   ';
    const result = runL2('ITR-1', compiled('ITR-1', root), []);
    expect(result.violations).toEqual([
      {
        id: 'core.verification-complete',
        path: 'Verification.Declaration.FatherName',
        message: expect.stringMatching(/FatherName/),
      },
      {
        id: 'core.verification-complete',
        path: 'Verification.Place',
        message: expect.stringMatching(/Place/),
      },
    ]);
  });

  it('does not require the optional ITR-2 place, but requires the ITR-3 date', () => {
    const itr2 = form();
    delete itr2.Verification.Place;
    expect(runL2('ITR-2', compiled('ITR-2', itr2), []).violations).toEqual([]);

    const itr3 = form();
    expect(runL2('ITR-3', compiled('ITR-3', itr3), []).violations).toEqual([
      expect.objectContaining({ id: 'core.verification-complete', path: 'Verification.Date' }),
    ]);
  });

  it('names the form-specific verification capacity values', () => {
    const itr1 = form();
    delete itr1.Verification.Capacity;
    expect(runL2('ITR-1', compiled('ITR-1', itr1), []).violations).toEqual([
      expect.objectContaining({ path: 'Verification.Capacity', message: expect.stringMatching(/S\/R/) }),
    ]);

    const itr4 = form();
    delete itr4.Verification.Capacity;
    expect(runL2('ITR-4', compiled('ITR-4', itr4), []).violations).toEqual([
      expect.objectContaining({ path: 'Verification.Capacity', message: expect.stringMatching(/S\/R\/K\/P/) }),
    ]);
  });

  it('flags cash above ₹2,000 per donee PAN when it stays in the eligible amount', () => {
    const root = form();
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 0, 3_000)]);
    const result = runL2('ITR-1', compiled('ITR-1', root), []);
    expect(result.violations).toEqual([expect.objectContaining({
      id: 'core.80g-cash-limit',
      path: 'Schedule80G',
      message: expect.stringMatching(/2,000|2000/),
    })]);
  });

  it('accepts cash at the ₹2,000 limit and cash excluded from the eligible amount', () => {
    const atLimit = form();
    atLimit.Schedule80G = schedule80G([donee('AAAAA1111A', 2_000, 1_000, 3_000)]);
    expect(runL2('ITR-1', compiled('ITR-1', atLimit), []).violations).toEqual([]);

    const excluded = form();
    excluded.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 1_000, 1_000)]);
    expect(runL2('ITR-1', compiled('ITR-1', excluded), []).violations).toEqual([]);
  });

  it('accepts the first ₹2,000 of cash when the eligible amount includes it', () => {
    const root = form();
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 0, 2_000)]);
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([]);
  });

  it('applies the cash cap inside a 50% group', () => {
    const valid = form();
    valid.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 0, 1_000)], 'Don50PercentNoApprReqd');
    expect(runL2('ITR-1', compiled('ITR-1', valid), []).violations).toEqual([]);

    const invalid = form();
    invalid.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 0, 1_500)], 'Don50PercentNoApprReqd');
    expect(runL2('ITR-1', compiled('ITR-1', invalid), []).violations).toEqual([expect.objectContaining({
      id: 'core.80g-cash-limit',
    })]);
  });

  it('aggregates cash per donee PAN across categories', () => {
    const root = form();
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 2_000, 0, 2_000)]);
    root.Schedule80G.Don100PercentApprReqd = {
      DoneeWithPan: [donee('AAAAA1111A', 2_000, 0, 2_000)],
    };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.80g-cash-limit',
    })]);
  });

  it('leaves an aggregate-only 80G claim to the plugin leftover, not L2', () => {
    const root = form();
    Object.assign(root, claim80g(1_000));
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([]);
  });

  it('accepts an ITR-4 80G row whose optional cash/other split is absent', () => {
    const root = form();
    root.Schedule80G = schedule80G([{
      DoneeWithPanName: 'HELP FOUNDATION',
      DoneePAN: 'AAAAA1111A',
      DonationAmt: 1_000,
      EligibleDonationAmt: 1_000,
    }]);
    expect(runL2('ITR-4', compiled('ITR-4', root), []).violations).toEqual([]);
  });

  it('treats an absent ITR-4 split as cash and flags cash above ₹2,000', () => {
    const root = form();
    root.Schedule80G = schedule80G([{
      DoneeWithPanName: 'HELP FOUNDATION',
      DoneePAN: 'AAAAA1111A',
      DonationAmt: 5_000,
      EligibleDonationAmt: 5_000,
    }]);
    expect(runL2('ITR-4', compiled('ITR-4', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.80g-cash-limit',
    })]);
  });

  it('throws when a required ITR-1 80G cash/other split is missing', () => {
    const root = form();
    root.Schedule80G = schedule80G([{
      DoneePAN: 'AAAAA1111A',
      DonationAmtOtherMode: 0,
      EligibleDonationAmt: 3_000,
    }]);
    expect(() => runL2('ITR-1', compiled('ITR-1', root), [])).toThrow(/DonationAmtCash/);
  });

  it('throws when Schedule80G is present but not an object', () => {
    const root = form();
    Object.assign(root, claim80g(1_000));
    root.Schedule80G = [];
    expect(() => runL2('ITR-1', compiled('ITR-1', root), [])).toThrow(L2TypeError);
  });

  it('throws on malformed 80G amounts instead of treating them as zero', () => {
    const root = form();
    root.Schedule80G = schedule80G([donee('AAAAA1111A', '3000' as unknown as number, 0, 3_000)]);
    expect(() => runL2('ITR-1', compiled('ITR-1', root), [])).toThrow(L2TypeError);
  });

  it('refuses 80GG while HRA is claimed in both form layouts', () => {
    const itr1 = form();
    itr1.ScheduleEA10_13A = { EligbleExmpAllwncUs13A: 100_000 };
    itr1.ITR1_IncomeDeductions = { DeductUndChapVIA: { Section80GG: 60_000 } };
    expect(runL2('ITR-1', compiled('ITR-1', itr1), []).violations).toEqual([expect.objectContaining({
      id: 'core.hra-80gg-exclusive',
      path: 'ITR1_IncomeDeductions.DeductUndChapVIA.Section80GG',
    })]);

    const itr2 = form();
    itr2.ScheduleS = { Section10_13A: { EligbleExmpAllwncUs13A: 100_000 } };
    itr2.ScheduleVIA = { DeductUndChapVIA: { Section80GG: 60_000 } };
    expect(runL2('ITR-2', compiled('ITR-2', itr2), []).violations).toEqual([expect.objectContaining({
      id: 'core.hra-80gg-exclusive',
      path: 'ScheduleVIA.DeductUndChapVIA.Section80GG',
    })]);
  });

  it('refuses 80GG when HRA is received even if the exemption is zero', () => {
    const root = form();
    root.ScheduleEA10_13A = { ActlHRARecv: 100_000, EligbleExmpAllwncUs13A: 0 };
    root.ITR1_IncomeDeductions = { DeductUndChapVIA: { Section80GG: 60_000 } };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.hra-80gg-exclusive',
    })]);
  });

  it('checks the user claim as well as the allowed 80GG amount', () => {
    const root = form();
    root.ScheduleEA10_13A = { ActlHRARecv: 100_000 };
    root.ITR1_IncomeDeductions = {
      UsrDeductUndChapVIA: { Section80GG: 60_000 },
      DeductUndChapVIA: { Section80GG: 0 },
    };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.hra-80gg-exclusive',
    })]);
  });

  it('allows 80GG when no HRA is received or exempt', () => {
    const root = form();
    root.ScheduleEA10_13A = { ActlHRARecv: 0, EligbleExmpAllwncUs13A: 0 };
    root.ITR1_IncomeDeductions = { DeductUndChapVIA: { Section80GG: 60_000 } };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([]);
  });

  it('bars 80GGA on ITR-3 only when the business head is positive', () => {
    const root = itr3Form();
    root['PartB-TI'] = { ProfBusGain: { TotProfBusGain: 10_000 } };
    root.ScheduleVIA = { DeductUndChapVIA: { Section80GGA: 10_000 } };
    expect(runL2('ITR-3', compiled('ITR-3', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.80gga-business',
      path: 'ScheduleVIA.DeductUndChapVIA.Section80GGA',
    })]);

    // A business loss reports zero here; a loss is not "income included in GTI".
    root['PartB-TI'].ProfBusGain.TotProfBusGain = 0;
    expect(runL2('ITR-3', compiled('ITR-3', root), []).violations).toEqual([]);
  });

  it('refuses to guess the ITR-3 business total when 80GGA is claimed', () => {
    const root = itr3Form();
    root.PartA_GEN1 = { FilingStatus: { IncFrmBusOrProf: 'N' } };
    root.ScheduleVIA = { DeductUndChapVIA: { Section80GGA: 10_000 } };
    expect(runL2('ITR-3', compiled('ITR-3', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.80gga-business',
      path: 'PartB-TI.ProfBusGain.TotProfBusGain',
    })]);
  });
});

describe('runL2 - real deductions map units', () => {
  it('reads plugin-written 80G amounts as whole rupees', () => {
    const schema = JSON.parse(
      readFileSync(join(HERE, '../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'),
    ) as Record<string, unknown>;
    const form = buildSkeleton(schema, 'ITR-1') as { ITR: { ITR1: AnyRec } };
    const income: NormalizedIncome & { fragments: Fragments } = {
      ...assembleIncome({
        salary: 0,
        dividend: 0,
        otherIncome: 0,
        houseProperty: 0,
        housePropertyNew: 0,
        deductionsOld: { '80g': 300_000 },
        specialPlus: { stcg111a: 0, ltcg112a: 0, ltcg112: 0 },
        agricultural: 0,
        employerNps: 0,
        basicPlusDa: 0,
        bflLoss: 0,
        capitalLossBf: 0,
        presumptive: { applicable: false, turnover: 0, profit: 0, cashShare: 0 },
      }),
      fragments: {
        deductions: {
          section80G: [{
            doneeName: 'HELP FOUNDATION',
            doneePan: 'ABCDE1234F',
            address: {
              addrDetail: '1 Charity Road',
              cityOrTownOrDistrict: 'PUNE',
              stateCode: '19',
              pinCode: 411001,
            },
            category: '100',
            donationCash: 300_000,
            donationOther: 0,
            eligible: 300_000,
          }],
        },
      },
    };
    const registry = registerPlugins([deductions]);
    registry.apply('deductions', 'ITR-1', income, form.ITR.ITR1, { regime: 'old', age: 18 });

    const written = form.ITR.ITR1.Schedule80G.Don100Percent.DoneeWithPan[0];
    expect(written.DonationAmtCash).toBe(3_000);
    // D32: the plugin writes the post-cap eligible amount (₹2,000 of cash), so
    // its own row is self-consistent and the gate has nothing to flag.
    expect(written.EligibleDonationAmt).toBe(2_000);
    expect(runL2('ITR-1', form, [deductions]).violations.map((violation) => violation.id))
      .not.toContain('core.80g-cash-limit');

    // A stale pre-cap amount is still read in rupees and flagged.
    written.EligibleDonationAmt = 3_000;
    const result = runL2('ITR-1', form, [deductions]);
    expect(result.violations).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'core.80g-cash-limit' }),
    ]));
  });
});

describe('runL2 - plugin rules', () => {
  it('aggregates plugin and core findings in path order', () => {
    const root = form();
    delete root.Verification.Declaration.FatherName;
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 3_000, 0, 3_000)]);
    const plugin = fakePlugin([{
      id: 'fake.personal',
      check: () => ({ path: 'PersonalInfo.PAN', message: 'plugin says PAN is missing' }),
    }]);
    const result = runL2('ITR-1', compiled('ITR-1', root), [plugin]);
    expect(result.violations.map((violation) => violation.path)).toEqual([
      'PersonalInfo.PAN',
      'Schedule80G',
      'Verification.Declaration.FatherName',
    ]);
    expect(result.violations.map((violation) => violation.id)).toEqual([
      'fake.personal',
      'core.80g-cash-limit',
      'core.verification-complete',
    ]);
  });

  it('anchors a message-only plugin finding at the plugin permit', () => {
    const plugin = fakePlugin([{ id: 'fake.message', check: () => 'no PAN' }]);
    const result = runL2('ITR-1', compiled('ITR-1', form()), [plugin]);
    expect(result.violations).toEqual([{ id: 'fake.message', path: 'PersonalInfo', message: 'no PAN' }]);
  });

  it('hides every block outside the plugin permit from its rule', () => {
    const root = form();
    root.ScheduleS = { TotalGrossSalary: 1 };
    const plugin = fakePlugin([{
      id: 'fake.read-scope',
      check: (json) => {
        const view = (json as AnyRec).ITR.ITR1;
        return view.ScheduleS === undefined ? null : 'read a block outside the permit';
      },
    }]);
    expect(runL2('ITR-1', compiled('ITR-1', root), [plugin]).violations).toEqual([]);
  });

  it('fails the build check when a plugin rule reports a path outside its permit', () => {
    const plugin = fakePlugin([{
      id: 'fake.cross-block',
      check: () => ({ path: 'ScheduleS.TotalGrossSalary', message: 'cross-block finding' }),
    }]);
    expect(() => runL2('ITR-1', compiled('ITR-1', form()), [plugin])).toThrow(L2ScopeError);
    expect(() => runL2('ITR-1', compiled('ITR-1', form()), [plugin])).toThrow(/outside its ITR-1 schemaRef/);
  });

  it('rejects a malformed plugin path that only looks like it is inside the permit', () => {
    const plugin = fakePlugin([{
      id: 'fake.malformed',
      check: () => ({ path: 'PersonalInfo..FilingStatus', message: 'malformed path' }),
    }]);
    expect(() => runL2('ITR-1', compiled('ITR-1', form()), [plugin])).toThrow(L2ScopeError);
  });

  it('runs every real ITR-1 plugin rule through the scoped view', () => {
    const root: AnyRec = {
      ...form(),
      PersonalInfo: { PAN: 'ABCDE1234F', AssesseeName: { SurNameOrOrgName: 'SHARMA' } },
      ITR1_IncomeDeductions: {
        PropertyDetails: [],
        IncomeOthSrc: 0,
        OthersInc: { OthersIncDtlsOthSrc: [] },
        DeductionUs57iia: 0,
        UsrDeductUndChapVIA: { TotalChapVIADeductions: 0 },
        DeductUndChapVIA: { TotalChapVIADeductions: 0 },
      },
    };
    const plugins = [identity, salary, houseProperty, otherSources, deductions];
    expect(runL2('ITR-1', compiled('ITR-1', root), plugins)).toEqual({ violations: [] });
  });
});
