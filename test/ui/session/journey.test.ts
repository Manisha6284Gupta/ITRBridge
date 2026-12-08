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

/** About you finished: every question answered, the details saved and the bank IFSC found. */
async function aboutDone(over: Partial<SessionState> = {}): Promise<SessionState> {
  await rememberFoundIfsc();
  return base({
    facts: facts(),
    answers: { ...DETAILS },
    ...over,
    confirmed: {
      ...emptySession().confirmed,
      factsAnswered: true,
      savedSections: ['details'],
      ...(over.confirmed ?? {}),
    },
  });
}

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

  it('locks business, salary, house, shares and losses from the facts', async () => {
    const states = sectionStates(await aboutDone({ facts: facts() }));
    for (const id of ['business', 'salary', 'house', 'shares', 'losses']) {
      expect(states.find((section) => section.id === id)?.state, id).toBe('locked');
    }
    for (const id of ['other', 'savings', 'paid']) {
      expect(states.find((section) => section.id === id)?.state, id).toBe('open');
    }
  });

  it('locks every section but Details until About you is complete', async () => {
    await rememberFoundIfsc();
    const empty = emptySession();
    const variants: SessionState[] = [
      base(),
      base({ facts: facts(), confirmed: { ...empty.confirmed, factsAnswered: true } }),
      base({
        facts: facts(),
        confirmed: { ...empty.confirmed, savedSections: ['details'] },
        answers: { ...DETAILS },
      }),
    ];
    for (const session of variants) {
      for (const section of sectionStates(session)) {
        if (section.id === 'details') continue;
        expect(section.state, section.id).toBe('locked');
      }
    }
  });

  const openedWith = async (over: Parameters<typeof facts>[0], id: string) =>
    sectionStates(await aboutDone({ facts: facts(over) })).find((section) => section.id === id)?.state;

  it('opens Salary only for the Salary choice', async () => {
    expect(await openedWith({}, 'salary')).toBe('locked');
    expect(await openedWith({ salary: true }, 'salary')).toBe('open');
    expect(await openedWith({ business: true }, 'salary')).toBe('locked');
    expect(await openedWith({ professional: true }, 'salary')).toBe('locked');
    expect(await openedWith({ business: false, professional: false, salary: false }, 'salary')).toBe('locked');
  });

  it('opens both Salary and Business when both facts are true (UI-18)', async () => {
    expect(await openedWith({ business: true, salary: true }, 'salary')).toBe('open');
    expect(await openedWith({ business: true, salary: true }, 'business')).toBe('open');
    expect(await openedWith({ professional: true, salary: true }, 'salary')).toBe('open');
    expect(await openedWith({ professional: true, salary: true }, 'business')).toBe('open');
    // Business without salary: Salary stays locked, Business stays open.
    expect(await openedWith({ business: true, salary: false }, 'salary')).toBe('locked');
    expect(await openedWith({ business: true, salary: false }, 'business')).toBe('open');
  });

  it('opens Business for both Business and Professional, and locks it otherwise', async () => {
    expect(await openedWith({}, 'business')).toBe('locked');
    expect(await openedWith({ business: true }, 'business')).toBe('open');
    expect(await openedWith({ professional: true }, 'business')).toBe('open');
    expect(await openedWith({ salary: true }, 'business')).toBe('locked');
    expect(await openedWith({ business: false, professional: false, salary: false }, 'business')).toBe('locked');
  });

  it('opens the home, shares and losses sections the facts call for', async () => {
    expect(await openedWith({ house: 1 }, 'house')).toBe('open');
    expect(await openedWith({ shares: true }, 'shares')).toBe('open');
    expect(await openedWith({ carriedLoss: true }, 'losses')).toBe('open');
  });

  it('does not open Salary or Business on an unsure income answer', async () => {
    const unsure = await aboutDone({ facts: facts({ business: 'unsure', professional: 'unsure' }) });
    const states = sectionStates(unsure);
    expect(states.find((section) => section.id === 'salary')?.state).toBe('locked');
    expect(states.find((section) => section.id === 'business')?.state).toBe('locked');
  });

  it('locks Salary and Business before any choice is made', () => {
    const states = sectionStates(base());
    expect(states.find((section) => section.id === 'salary')?.state).toBe('locked');
    expect(states.find((section) => section.id === 'business')?.state).toBe('locked');
  });

  it('pauses a section with answers when its fact becomes no', async () => {
    const state = await aboutDone({
      facts: facts(),
      answers: { ...DETAILS, house: [{ type: 'let_out', rent: 1_000_000 }] },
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

  it('marks a section needsLook from a real source alert path', async () => {
    const result = {
      alerts: [
        {
          path: 'reported.houseProperty',
          used: { source: 'manual', value: 1 },
          other: { source: 'form16', value: 2 },
        },
      ],
    } as unknown as PipelineResult;
    const states = sectionStates(
      await aboutDone({ result, facts: facts({ salary: true, house: 1 }) }),
    );
    expect(states.find((section) => section.id === 'house')?.state).toBe('needsLook');
    expect(states.find((section) => section.id === 'salary')?.state).toBe('open');
  });

  it('keeps the sections open when a stop applies', async () => {
    const states = sectionStates(
      await aboutDone({ facts: facts({ salary: true, house: 1, shares: true, stops: ['crypto'] }) }),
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
  it('opens only Start and About until About you is complete', () => {
    const plan = journeyPlan(base(), 'start', null);
    expect(plan.points.find((point) => point.id === 'start')?.state).not.toBe('locked');
    expect(plan.points.find((point) => point.id === 'about')?.state).not.toBe('locked');
    for (const id of ['income', 'deductions', 'tax', 'regime', 'fix', 'file']) {
      expect(plan.points.find((point) => point.id === id)?.state, id).toBe('locked');
    }
    expect(plan.points.find((point) => point.id === 'income')?.reasonKey).toBe('journey.locked.about');
    expect(plan.points.find((point) => point.id === 'deductions')?.reasonKey).toBe('journey.locked.about');
    // The About screen itself is still the active point; the early lock covers Income and Deductions.
    expect(
      journeyPlan(base(), 'facts', null).points.find((point) => point.id === 'about')?.state,
    ).toBe('active');
  });

  it('keeps Income locked even when a Salary screen is restored', () => {
    const session = base({
      facts: facts({ salary: true }),
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
    });
    const plan = journeyPlan(session, 'section', 'salary');
    expect(plan.points.find((point) => point.id === 'income')?.state).toBe('locked');
    expect(plan.points.find((point) => point.id === 'income')?.reasonKey).toBe('journey.locked.about');
  });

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

  it('marks exactly one point active for a shared section scene', async () => {
    const plan = journeyPlan(
      await aboutDone({ facts: facts({ salary: true }) }),
      'section',
      'salary',
    );
    expect(plan.points.filter((point) => point.state === 'active').map((point) => point.id)).toEqual([
      'income',
    ]);
    const menu = journeyPlan(await aboutDone({ sectionPoint: 'deductions' }), 'section', null);
    expect(menu.points.filter((point) => point.state === 'active').map((point) => point.id)).toEqual([
      'deductions',
    ]);
  });

  it('carries the stop without locking the working steps', async () => {
    const plan = journeyPlan(
      await aboutDone({ facts: facts({ stops: ['crypto'] }) }),
      'facts',
      null,
    );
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
