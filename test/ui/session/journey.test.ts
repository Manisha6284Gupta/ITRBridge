import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PipelineResult } from '../../../src/core/orchestrator';
import {
  fixClassification,
  journeyData,
  journeyPlan,
  parseJourney,
  removeSectionAnswers,
  sectionHasAnswers,
  sectionPlan,
  sectionSource,
  sectionStates,
  withoutPausedSections,
} from '../../../src/ui/session/journey';
import { copy } from '../../../src/ui/session/copy';
import { clearIfscCache, lookupIfsc } from '../../../src/ui/session/ifsc';
import { emptySession, type SessionState } from '../../../src/ui/session/store';

afterEach(() => {
  clearIfscCache();
  vi.unstubAllGlobals();
});

async function rememberFoundIfsc(): Promise<void> {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ BANK: 'HDFC Bank', BRANCH: 'Koramangala', CITY: 'Bangalore' }),
  } as Response));
  await lookupIfsc('HDFC0001234');
}

const base = (patch: Partial<SessionState> = {}): SessionState => {
  const empty = emptySession();
  return { ...empty, ...patch, confirmed: { ...empty.confirmed, ...(patch.confirmed ?? {}) } };
};

const facts = (
  over: Partial<{
    business: boolean | 'unsure';
    professional: boolean | 'unsure';
    salary: boolean;
    house: number;
    shares: boolean;
    carriedLoss: boolean;
    stops: string[];
  }> = {},
) => ({
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
  ...over,
});

const resultWith = (paid: { refundOrPayable: number } | undefined, banks: unknown[] = []): PipelineResult =>
  ({
    forms: {
      old: {
        form: 'ITR-1',
        json: { ITR: { ITR1: { Refund: { BankAccountDtls: { AddtnlBankDetails: banks } } } } },
        runs: {
          L1: { pass: true, errors: [] },
          L2: { pass: true, errors: [] },
          L3: { pass: true, errors: [] },
        },
        warnings: [],
        paid,
      },
      new: {
        form: 'ITR-1',
        json: { ITR: { ITR1: { Refund: { BankAccountDtls: { AddtnlBankDetails: banks } } } } },
        runs: {
          L1: { pass: true, errors: [] },
          L2: { pass: true, errors: [] },
          L3: { pass: true, errors: [] },
        },
        warnings: [],
        paid,
      },
    },
    warnings: [],
    alerts: [],
  }) as unknown as PipelineResult;

const DETAILS = {
  pan: 'ABCPE1234F',
  revised: 'no',
  firstName: 'Ravi',
  lastName: 'Sharma',
  dob: '1990-01-15',
  email: 'ravi.sharma@example.com',
  mobile: '9876543210',
  residenceNo: '12A',
  localityOrArea: 'Kothrud',
  cityOrTownOrDistrict: 'Pune',
  state: 'Maharashtra',
  pinCode: '411038',
  bankRows: [
    {
      bankName: 'HDFC Bank',
      accountNumber: '1234567890',
      ifsc: 'HDFC0001234',
      accountType: 'SB',
      accountConfirmed: true,
    },
  ],
  fatherName: 'Suresh Sharma',
  capacity: 'S',
  place: 'Pune',
};

describe('journey data', () => {
  it('has 8 points under 4 chapters and maps every section once', () => {
    expect(journeyData.points).toHaveLength(8);
    expect(journeyData.chapters.map((chapter) => chapter.id)).toEqual([
      'you',
      'income',
      'deductions',
      'summary',
    ]);
    const ids = journeyData.sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        'details',
        'salary',
        'house',
        'other',
        'shares',
        'business',
        'savings',
        'paid',
        'losses',
      ]),
    );
  });

  it('rejects a duplicate section', () => {
    expect(() =>
      parseJourney({
        chapters: [{ id: 'you', labelKey: 'journey.chapter.you' }],
        points: [
          { id: 'start', chapter: 'you', labelKey: 'journey.point.start', icon: 'door', scenes: ['start'] },
          { id: 'about', chapter: 'you', labelKey: 'journey.point.about', icon: 'person', scenes: ['facts'] },
        ],
        sections: [
          { id: 'details', point: 'about', icon: 'person', order: 1, whyKey: 'journey.why.details', sourcePrefixes: ['identity.'] },
          { id: 'details', point: 'about', icon: 'person', order: 2, whyKey: 'journey.why.details', sourcePrefixes: ['identity.'] },
        ],
      }),
    ).toThrow(/details/);
  });
});

describe('section plan and states', () => {
  it('orders enabled sections by point', () => {
    expect(sectionPlan(base())).toEqual([
      'details',
      'salary',
      'house',
      'other',
      'shares',
      'business',
      'savings',
      'paid',
      'losses',
    ]);
  });

  it('includes Business in the plan for both Business and Professional', () => {
    expect(sectionPlan(base({ facts: facts({ business: true }) }))).toContain('business');
    expect(sectionPlan(base({ facts: facts({ professional: true }) }))).toContain('business');
    expect(sectionPlan(base({ facts: facts({ salary: true }) }))).not.toContain('business');
  });

  it('locks business, salary, house, shares and losses from the facts', () => {
    const states = sectionStates(base({ facts: facts() }));
    for (const id of ['business', 'salary', 'house', 'shares', 'losses']) {
      expect(states.find((section) => section.id === id)?.state, id).toBe('locked');
    }
  });

  it('opens Business for Business and Professional', () => {
    const business = base({ facts: facts({ business: true }) });
    expect(sectionStates(business).find((section) => section.id === 'business')?.state).toBe('open');
    const professional = base({ facts: facts({ professional: true }) });
    expect(sectionStates(professional).find((section) => section.id === 'business')?.state).toBe('open');
  });

  it('opens Salary only for the Salary choice', () => {
    const business = base({ facts: facts({ business: true }) });
    expect(sectionStates(business).find((section) => section.id === 'salary')?.state).toBe('locked');
    const salary = base({ facts: facts({ salary: true }) });
    expect(sectionStates(salary).find((section) => section.id === 'salary')?.state).toBe('open');
    const professional = base({ facts: facts({ professional: true }) });
    expect(sectionStates(professional).find((section) => section.id === 'salary')?.state).toBe('locked');
    const both = base({ facts: facts({ business: true, professional: true }) });
    expect(sectionStates(both).find((section) => section.id === 'salary')?.state).toBe('locked');
    const unsure = base({ facts: facts({ business: 'unsure' }) });
    expect(sectionStates(unsure).find((section) => section.id === 'salary')?.state).toBe('locked');
  });

  it('pauses a section with answers when its fact becomes no', () => {
    const state = base({
      facts: facts(),
      answers: { house: [{ type: 'let_out', rent: 1_000_000 }] },
    });
    expect(sectionHasAnswers(state, 'house')).toBe(true);
    expect(sectionStates(state).find((section) => section.id === 'house')?.state).toBe('paused');
  });

  it('does not call a section done while a requiredWhen answer is missing', () => {
    const state = base({
      facts: facts(),
      confirmed: { ...emptySession().confirmed, savedSections: ['details'] },
      answers: { ...DETAILS, revised: 'yes' },
    });
    expect(sectionStates(state).find((section) => section.id === 'details')?.state).not.toBe('done');
  });

  it('does not call details done when the bank account is missing', () => {
    const state = base({
      facts: facts(),
      confirmed: { ...emptySession().confirmed, savedSections: ['details'] },
      answers: { ...DETAILS, bankRows: [] },
    });
    expect(sectionStates(state).find((section) => section.id === 'details')?.state).not.toBe('done');
  });

  it('keeps Details open until the prefilled IFSC is found', async () => {
    const state = base({
      facts: facts({ salary: true }),
      confirmed: { ...emptySession().confirmed, savedSections: ['details'] },
      answers: { ...DETAILS },
    });
    expect(sectionStates(state).find((section) => section.id === 'details')?.state).toBe('open');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 } as Response));
    await lookupIfsc('HDFC0001234');
    expect(sectionStates(state).find((section) => section.id === 'details')?.state).toBe('open');

    clearIfscCache();
    await rememberFoundIfsc();
    expect(sectionStates(state).find((section) => section.id === 'details')?.state).toBe('done');
  });

  it('marks a section needsLook from a real source alert path', () => {
    const result = {
      alerts: [
        {
          path: 'reported.houseProperty',
          used: { source: 'manual', value: 1 },
          other: { source: 'form16', value: 2 },
        },
      ],
    } as unknown as PipelineResult;
    const states = sectionStates(base({ result, facts: facts({ salary: true, house: 1 }) }));
    expect(states.find((section) => section.id === 'house')?.state).toBe('needsLook');
    expect(states.find((section) => section.id === 'salary')?.state).toBe('open');
  });

  it('keeps the sections open when a stop applies', () => {
    const states = sectionStates(
      base({ facts: facts({ salary: true, house: 1, shares: true, stops: ['crypto'] }) }),
    );
    expect(states.some((section) => section.state === 'stopped')).toBe(false);
    expect(states.find((section) => section.id === 'salary')?.state).toBe('open');
  });

  it('tags a section that came from papers', () => {
    const state = base({ documents: { form16: [{} as never] } });
    expect(sectionSource(state, 'salary')).toBe('papers');
    expect(sectionSource(state, 'house')).toBeUndefined();
  });

  it('removes a paused section from the compile input and keeps the rest', () => {
    const answers = {
      employerName: 'Acme',
      grossSalary: 120000000,
      house: [{ type: 'let_out' as const, rent: 1_000_000 }],
      houseProperties: 1,
    };
    const filtered = withoutPausedSections(answers, ['house']);
    expect(filtered.house).toBeUndefined();
    expect(filtered.houseProperties).toBeUndefined();
    expect(filtered.employerName).toBe('Acme');
  });

  it('deletes the answers on Remove but keeps the other sections', () => {
    const answers = {
      employerName: 'Acme',
      house: [{ type: 'let_out' as const, rent: 1_000_000 }],
      houseProperties: 1,
    };
    const removed = removeSectionAnswers(answers, 'house');
    expect(removed.house).toBeUndefined();
    expect(removed.houseProperties).toBeUndefined();
    expect(removed.employerName).toBe('Acme');
  });
});

describe('journey plan', () => {
  it('locks the summary points until a result exists', () => {
    const plan = journeyPlan(base(), 'start', null);
    for (const id of ['tax', 'regime', 'fix', 'file']) {
      expect(plan.points.find((point) => point.id === id)?.state, id).toBe('locked');
    }
  });

  it('never claims manual review is the Fix these point', () => {
    const plan = journeyPlan(base(), 'manualReview', null);
    expect(plan.current).toBe('tax');
    expect(plan.current).not.toBe('fix');
  });

  it('marks About done only after factsAnswered and the details section is done', async () => {
    await rememberFoundIfsc();
    const notYet = journeyPlan(base({ facts: facts() }), 'facts', null);
    expect(notYet.points.find((point) => point.id === 'about')?.state).not.toBe('done');

    const done = journeyPlan(
      base({
        facts: facts(),
        confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
        answers: { ...DETAILS },
      }),
      'section',
      'details',
    );
    expect(done.points.find((point) => point.id === 'about')?.state).toBe('done');
  });

  it('marks exactly one point active for a shared section scene', () => {
    const plan = journeyPlan(base(), 'section', 'salary');
    expect(plan.points.filter((point) => point.state === 'active').map((point) => point.id)).toEqual([
      'income',
    ]);
    const menu = journeyPlan(base({ sectionPoint: 'deductions' }), 'section', null);
    expect(menu.points.filter((point) => point.state === 'active').map((point) => point.id)).toEqual([
      'deductions',
    ]);
  });

  it('carries the stop without locking the working steps', () => {
    const plan = journeyPlan(base({ facts: facts({ stops: ['crypto'] }) }), 'facts', null);
    expect(plan.stopped?.id).toBe('crypto');
    for (const id of ['income', 'deductions']) {
      expect(plan.points.find((point) => point.id === id)?.state, id).not.toBe('locked');
    }
    for (const id of ['tax', 'regime', 'fix', 'file']) {
      expect(plan.points.find((point) => point.id === id)?.state, id).toBe('locked');
    }
  });

  it('moves the summary points to done with the flags and a clean result', () => {
    const layer = { pass: true, errors: [] };
    const clean = {
      forms: {
        old: { runs: { L1: layer, L2: layer, L3: layer }, warnings: [] },
        new: { runs: { L1: layer, L2: layer, L3: layer }, warnings: [] },
      },
      warnings: [],
      alerts: [],
    } as unknown as PipelineResult;
    const plan = journeyPlan(
      base({
        result: clean,
        chosenRegime: 'new',
        confirmed: { ...emptySession().confirmed, reviewed: true, downloaded: true },
      }),
      'downloadGuide',
      null,
    );
    for (const id of ['tax', 'regime', 'fix', 'file']) {
      expect(plan.points.find((point) => point.id === id)?.state, id).toBe('done');
    }
  });
});

describe('fix classification', () => {
  it('collects L1/L2/L3 failures and warnings in order', () => {
    const result = {
      forms: {
        old: {
          runs: {
            L1: { pass: false, errors: ['L1 broke'] },
            L2: { pass: true, errors: [] },
            L3: { pass: true, errors: [] },
          },
          warnings: ['salary warning'],
        },
        new: {
          runs: {
            L1: { pass: true, errors: [] },
            L2: { pass: true, errors: [] },
            L3: { pass: true, errors: [] },
          },
          warnings: [],
        },
      },
      warnings: ['pipeline warning'],
      alerts: [
        {
          path: 'salary',
          used: { source: 'manual', value: 1 },
          other: { source: 'form16', value: 2 },
        },
      ],
    } as unknown as PipelineResult;
    expect(fixClassification(result, 'old')).toEqual({
      mustFix: ['L1 broke'],
      pleaseCheck: ['salary warning', 'pipeline warning', 'salary'],
    });
    expect(fixClassification(result, 'new')).toEqual({
      mustFix: [],
      pleaseCheck: ['pipeline warning', 'salary'],
    });
  });

  it('clears both salary shapes when the section is removed', () => {
    const answers = {
      employerName: 'Acme',
      grossSalary: 100,
      tds: 0,
      salaryRows: [{ employerName: 'Acme', grossSalary: 100, tds: 0 }],
    };
    const next = removeSectionAnswers(answers as never, 'salary');
    expect(next.salaryRows).toBeUndefined();
    expect(next.employerName).toBeUndefined();
    expect(next.grossSalary).toBeUndefined();
  });

  it('clears both bank shapes when the details section is removed', () => {
    const answers = {
      bankName: 'HDFC Bank',
      bankAccountNumber: '1234567890',
      bankIfsc: 'HDFC0001234',
      bankAccountType: 'SB',
      bankRows: [{ bankName: 'HDFC Bank', accountNumber: '1234567890', ifsc: 'HDFC0001234', accountType: 'SB' }],
    };
    const next = removeSectionAnswers(answers as never, 'details');
    expect(next.bankRows).toBeUndefined();
    expect(next.bankName).toBeUndefined();
    expect(next.bankAccountNumber).toBeUndefined();
  });

  it('clears both challan shapes when the paid section is removed', () => {
    const answers = {
      advanceTax: 100,
      advanceTaxBsr: '0012345',
      advanceTaxSerial: '11111',
      advanceTaxDate: '2026-03-31',
      advanceRows: [{ amount: 100, bsrCode: '0012345', serial: '11111', date: '2026-03-31' }],
    };
    const next = removeSectionAnswers(answers as never, 'paid');
    expect(next.advanceRows).toBeUndefined();
    expect(next.advanceTax).toBeUndefined();
    expect(next.advanceTaxBsr).toBeUndefined();
  });

  it('blocks a refund return with no bank account', () => {
    expect(fixClassification(resultWith({ refundOrPayable: 500_000 }), 'new').mustFix).toContain(
      copy('fix.refundBank'),
    );
    expect(fixClassification(resultWith({ refundOrPayable: -500_000 }), 'new').mustFix).not.toContain(
      copy('fix.refundBank'),
    );
  });
});
