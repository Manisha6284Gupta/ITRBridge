// Task 22: L2 rule wiring. Plugin rules run against a read-scoped projection of
// the compiled form; core rules cover the cross-schedule batch. Every finding
// carries a form-root path and the list is sorted, so callers get deterministic
// output.
import { describe, expect, it } from 'vitest';
import { L2ScopeError, runL2 } from '../../src/core/L2';
import { deductions } from '../../src/sections/deductions';
import { houseProperty } from '../../src/sections/houseProperty';
import { identity } from '../../src/sections/identity';
import { otherSources } from '../../src/sections/otherSources';
import { salary } from '../../src/sections/salary';
import type { FormKey, SectionPlugin } from '../../src/sections/_contract';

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

const schedule80G = (rows: AnyRec[]): AnyRec => ({
  Don100Percent: { DoneeWithPan: rows },
  Don50PercentNoApprReqd: { DoneeWithPan: [] },
  Don100PercentApprReqd: { DoneeWithPan: [] },
  Don50PercentApprReqd: { DoneeWithPan: [] },
});

const donee = (pan: string, cash: number, other: number, eligible: number): AnyRec => ({
  DoneePAN: pan,
  DonationAmtCash: cash,
  DonationAmtOtherMode: other,
  EligibleDonationAmt: eligible,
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

  it('flags cash above ₹2,000 per donee PAN when it stays in the eligible amount', () => {
    const root = form();
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 300_000, 0, 300_000)]);
    const result = runL2('ITR-1', compiled('ITR-1', root), []);
    expect(result.violations).toEqual([expect.objectContaining({
      id: 'core.80g-cash-limit',
      path: 'Schedule80G',
      message: expect.stringMatching(/2,000|2000/),
    })]);
  });

  it('accepts cash at the ₹2,000 limit and cash excluded from the eligible amount', () => {
    const atLimit = form();
    atLimit.Schedule80G = schedule80G([donee('AAAAA1111A', 200_000, 100_000, 300_000)]);
    expect(runL2('ITR-1', compiled('ITR-1', atLimit), []).violations).toEqual([]);

    const excluded = form();
    excluded.Schedule80G = schedule80G([donee('AAAAA1111A', 300_000, 100_000, 100_000)]);
    expect(runL2('ITR-1', compiled('ITR-1', excluded), []).violations).toEqual([]);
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

  it('allows 80GG when no HRA is claimed', () => {
    const root = form();
    root.ScheduleEA10_13A = { EligbleExmpAllwncUs13A: 0 };
    root.ITR1_IncomeDeductions = { DeductUndChapVIA: { Section80GG: 60_000 } };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([]);
  });

  it('bars 80GGA when the return includes business/profession income', () => {
    const root = form();
    root.FilingStatus = { IncFrmBusOrProf: 'Y' };
    root.ITR1_IncomeDeductions = { DeductUndChapVIA: { Section80GGA: 10_000 } };
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([expect.objectContaining({
      id: 'core.80gga-business',
      path: 'ITR1_IncomeDeductions.DeductUndChapVIA.Section80GGA',
    })]);

    root.FilingStatus.IncFrmBusOrProf = 'N';
    expect(runL2('ITR-1', compiled('ITR-1', root), []).violations).toEqual([]);
  });
});

describe('runL2 - plugin rules', () => {
  it('aggregates plugin and core findings in path order', () => {
    const root = form();
    delete root.Verification.Declaration.FatherName;
    root.Schedule80G = schedule80G([donee('AAAAA1111A', 300_000, 0, 300_000)]);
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
