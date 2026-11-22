import { describe, expect, it } from 'vitest';
import type { PipelineResult } from '../../../src/core/orchestrator';
import {
  journeyData,
  parseJourney,
  sectionHasAnswers,
  sectionPlan,
  sectionSource,
  sectionStates,
} from '../../../src/ui/session/journey';
import { emptySession, type SessionState } from '../../../src/ui/session/store';

const base = (patch: Partial<SessionState> = {}): SessionState => {
  const empty = emptySession();
  return { ...empty, ...patch, confirmed: { ...empty.confirmed, ...(patch.confirmed ?? {}) } };
};

const facts = (
  over: Partial<{
    business: boolean;
    house: number;
    shares: boolean;
    carriedLoss: boolean;
    stops: string[];
  }> = {},
) => ({
  business: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
  ...over,
});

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

  it('locks business, house, shares and losses from the facts', () => {
    const states = sectionStates(base({ facts: facts() }));
    for (const id of ['business', 'house', 'shares', 'losses']) {
      expect(states.find((section) => section.id === id)?.state, id).toBe('locked');
    }
    expect(states.find((section) => section.id === 'salary')?.state).toBe('open');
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
    const states = sectionStates(base({ result }));
    expect(states.find((section) => section.id === 'house')?.state).toBe('needsLook');
    expect(states.find((section) => section.id === 'salary')?.state).toBe('open');
  });

  it('marks every section stopped when a stop applies', () => {
    const states = sectionStates(
      base({ facts: facts({ house: 1, shares: true, stops: ['crypto'] }) }),
    );
    expect(states.every((section) => section.state === 'stopped')).toBe(true);
  });

  it('tags a section that came from papers', () => {
    const state = base({ documents: { form16: [{} as never] } });
    expect(sectionSource(state, 'salary')).toBe('papers');
    expect(sectionSource(state, 'house')).toBeUndefined();
  });
});
