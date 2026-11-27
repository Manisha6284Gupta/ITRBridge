// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import type { PipelineResult } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { formatRupees } from '../../../src/ui/components/MoneyFig/format';
import { Runner, nextAfterRestore, openOn, sectionPlan } from '../../../src/ui/scenes/_runner';
import type { Story } from '../../../src/ui/scenes/_contract';
import { loadStory } from '../../../src/ui/scenes/_manifest';
import { markSkipped } from '../../../src/ui/session/record';
import { buildManualInputs } from '../../../src/ui/session/answers';
import type { FilingOutcome } from '../../../src/ui/session/runFiling';
import { clearSession, emptySession, getSession, saveSession } from '../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-motion');
  window.localStorage.clear();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  await clearSession();
});

/** A real compiled return: the ledger is read back from its written form, so a fake would not do. */
let real: PipelineResult;

beforeAll(async () => {
  real = await compilePipeline(
    buildManualInputs(
      {
        pan: 'ABCPE1234F',
        firstName: 'Ravi',
        lastName: 'Sharma',
        dob: '1990-01-15',
        fatherName: 'Suresh Sharma',
        capacity: 'S',
        place: 'Pune',
        tenIea: 'N',
        employerName: 'Acme Systems Pvt Ltd',
        grossSalary: 120000000,
      },
      '2026-07-01',
    ),
    ALL_PLUGINS,
  );
});

const committed = (): FilingOutcome => ({ status: 'committed', result: real, warnings: [] });

/** Answer the five facts on the combined About you page. None is a default. */
const pastFacts = async (
  answers: { business?: 'yes' | 'no'; carriedLoss?: 'yes' | 'no' } = {},
): Promise<void> => {
  const card = (field: string): HTMLElement =>
    document.querySelector(`[data-fact="${field}"]`) as HTMLElement;
  await waitFor(() => expect(card('business')).toBeTruthy());
  fireEvent.click(within(card('business')).getByRole('button', { name: answers.business === 'yes' ? /^yes$/i : /^no$/i }));
  fireEvent.click(within(card('professional')).getByRole('button', { name: /^no$/i }));
  fireEvent.click(within(card('house')).getByRole('button', { name: /^none$/i }));
  fireEvent.click(within(card('shares')).getByRole('button', { name: /^no$/i }));
  fireEvent.click(within(card('carriedLoss')).getByRole('button', { name: answers.carriedLoss === 'yes' ? /^yes$/i : /^no$/i }));
};

/** The papers loop now offers eight kinds; skip each until the facts screen. */
const skipEveryPaper = async (): Promise<void> => {
  for (const kind of [
    'form16',
    'prefill',
    'broker',
    'ais',
    '26as',
    'deductions',
    'bankInterest',
    'form12bb',
  ]) {
    await waitFor(() => expect(document.querySelector(`[data-document="${kind}"]`)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /i don't have this/i }));
  }
};

/** Every fact the manual path needs before a compile can succeed. */
const COMPLETE = {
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
  employerName: 'Acme Systems Pvt Ltd',
  grossSalary: 120000000,
  tds: 0,
  employerAddress: 'Acme House',
  employerCity: 'Pune',
  employerState: 'Maharashtra',
  natureOfEmployment: 'OTH',
};

describe('runner — the spine', () => {
  it('opens the papers door at the documents, then the facts', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    await skipEveryPaper();
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
  });

  it('keeps the eight journey points visible on the empty-handed door', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelectorAll('.ledger-panel__point')).toHaveLength(8),
    );
    const labels = [...container.querySelectorAll('.ledger-panel__point')].map(
      (node) => node.textContent,
    );
    expect(labels).not.toContain('Your documents');
    expect(labels).not.toContain('How to get them');
    expect(labels).not.toContain('What I found');
  });

  it('has no pending scene left in the manifest it reads', () => {
    expect(loadStory().pending).toEqual([]);
  });

  it('starts the papers branch at the facts each time the device kept nothing', async () => {
    // A door was chosen but no screen was saved, so the person is in the papers branch already and
    // goes back to the facts, not to the question they already answered.
    await saveSession({ door: 'papers', result: real });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('facts'),
    );
    // The record is read after mount now, so the warning appears one tick later, not on first paint.
    await waitFor(() => expect(screen.getByText(/started again from the beginning/i)).toBeTruthy());
  });

  it('asks the one question when no door was ever chosen', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('warns when a return is stored with nothing behind it, even with a screen saved', async () => {
    // The shape the app itself writes: a papers filing stores a result and a screen, but no
    // fragments and no documents until the document loop lands.
    await saveSession({ door: 'papers', screen: 'review', result: real });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/started again from the beginning/i)).toBeTruthy());
  });

  it('does not warn when the return still has what it needs', async () => {
    // The app stores answers, not fragments, so the "what it needs" record is one with answers.
    await saveSession({ door: 'empty', screen: 'review', result: real, answers: { pan: 'ABCPE1234F' } });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/continue where you left off/i)).toBeTruthy());
    expect(screen.queryByText(/started again from the beginning/i)).toBeNull();
  });

  // data-view is set from the scene state, so it would read 'facts' even with no screen rendered.
  // This asserts the screen itself, which is what the task is for.
  it('opens on the screen the record says, not on the start screen', async () => {
    await saveSession({ door: 'empty', screen: 'section' });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(container.querySelector('.section')).toBeTruthy();
    expect(screen.queryByText(/started again from the beginning/i)).toBeNull();
  });

  it('opens a record saved on the old one-page questions screen at the sections', async () => {
    // A record written before the sections shipped still says 'questions'. That screen is no
    // longer in the journey, so opening it would paint a blank stage. The work lives in the
    // sections now, and the saved answers are already there.
    await saveSession({ door: 'empty', screen: 'questions' });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(container.querySelector('.section')).toBeTruthy();
  });

  it('falls back to the facts when no screen was saved', async () => {
    await saveSession({ door: 'papers' });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('facts'),
    );
  });

  it('opens the document loop when the papers facts are already answered', async () => {
    await saveSession({
      door: 'papers',
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
    });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    expect(container.querySelector('.document')).toBeTruthy();
  });

  it('maps a record saved on the old drop screen into the saved-work screen, then the papers', async () => {
    await saveSession({
      door: 'papers',
      screen: 'dropHero',
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
    });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
  });

  it('remounts the stage when the scene changes', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    const first = container.querySelector('.spine__stage');

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(container.querySelector('.spine__stage')).not.toBe(first);
  });

  it('shows the documents before the facts on the papers door', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    expect(container.querySelector('.document')).toBeTruthy();
  });

  it('enters without a transition when the device asks for less motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const { container } = render(<Runner run={vi.fn()} />);
    const stage = container.querySelector('.spine__stage')!;

    expect(stage.getAttribute('data-stage')).toBe('static');
    expect(stage.hasAttribute('style')).toBe(false);
  });
});

describe('runner — the chrome', () => {
  it('mounts the rail with the chosen side’s estimate once a return exists', async () => {
    await saveSession({ door: 'papers', result: real, chosenRegime: 'old' });
    const { container } = render(<Runner run={vi.fn()} />);

    // The island used to float over the fields. The rail sits beside them instead, and no island may
    // be left anywhere on the page.
    const rail = container.querySelector('.context-rail');
    expect(rail).toBeTruthy();
    expect(container.querySelector('.dynamic-island')).toBeNull();
    expect(container.querySelector('.spine__summary')).toBeNull();
    expect(rail?.textContent).toContain(formatRupees(real.forms.old.totals.total));
    expect(rail?.textContent).toContain('AY 2026-27');
    expect(rail?.textContent).toContain('Old regime');
  });

  it('mounts the theme toggle on every view', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    const toggle = container.querySelector('.theme-toggle');

    expect(toggle).toBeTruthy();
    fireEvent.click(toggle as Element);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('links the brand back to the app home', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() => expect(container.querySelector('.app-header__brand')).toBeTruthy());

    const brand = container.querySelector('.app-header__brand') as HTMLAnchorElement;
    expect(brand.getAttribute('href')).toBe('/app');
    expect(brand.textContent).toBe('ITRBridge');
  });

  it('shows the chapter and point, then adds the section on a section screen', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    // Before a point is chosen the header carries the pill; once one is chosen it carries crumbs.
    // On the start screen the crumbs read "You / Start", which is the same statement.
    await waitFor(() => expect(container.querySelector('.app-header__pill, .app-header__crumbs')).toBeTruthy());
    expect(
      container.querySelector('.app-header__pill, .app-header__crumbs')?.textContent,
    ).toMatch(/you\s*\/\s*start/i);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(container.querySelector('.app-header__crumbs')?.textContent).toMatch(
      /you\s*\/\s*about you/i,
    );
    expect(container.querySelector('.app-header__crumbs')?.textContent).not.toMatch(
      /about you\s*\/\s*about you/i,
    );
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );
    await clickContinue();
    await waitFor(() => expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy());

    expect(container.querySelector('.app-header__crumbs')?.textContent).toMatch(
      /income\s*\/\s*what you earned\s*\/\s*your salary/i,
    );
  });

  it('hides the breadcrumb on the resume screen', async () => {
    await saveSession({ door: 'empty', screen: 'questions', answers: { pan: 'ABCPE1234F' } });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    expect(container.querySelector('.spine__crumbs')).toBeNull();
  });

  it('brings a new view back to the top', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { container } = render(<Runner run={vi.fn()} />);
    scrollIntoView.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('does not crash when the deletion empties the record it is reading', async () => {
    await saveSession({ door: 'empty', screen: 'questions', answers: { pan: 'ABCPE1234F' } });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /start over/i }));
    fireEvent.click(screen.getByRole('button', { name: /yes, delete everything/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
    expect(container.querySelector('.spine')).toBeTruthy();
  });

  it('does not show a journey line on a screen that is not part of it', async () => {
    await saveSession({ door: 'empty', screen: 'questions', answers: { pan: 'ABCPE1234F' } });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    expect(container.querySelector('.journey-line')).toBeNull();
  });

  it('sends Continue to the sections when the saved screen has no result behind it', async () => {
    // The saved screen is the ledger, but no return is stored, so opening it would show an empty
    // ledger. Continue applies the same rule openOn does, and nothing tested that composition.
    await saveSession({ door: 'empty', screen: 'review', answers: { pan: 'ABCPE1234F' } });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
  });

  it('sends Continue back to the saved screen when it is safe to open', async () => {
    await saveSession({ door: 'empty', screen: 'questions', answers: { pan: 'ABCPE1234F' } });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(container.querySelector('.section')).toBeTruthy());
  });

  it('restores a document screen to the list, never to a receipt', async () => {
    // §5.5: after a reload the file is gone, so a receipt would be a claim about bytes that no
    // longer exist. The loop opens on the next document that still needs an answer.
    await saveSession({ door: 'papers', screen: 'documents' });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    expect(container.querySelector('.document')).toBeTruthy();
    expect(container.querySelector('[data-receipt]')).toBeNull();
  });

  it('never leaves a blank stage when every document is answered', async () => {
    // F9: with nothing left to ask for, the documents branch rendered null -- no text, no button,
    // only the theme toggle. Both entry paths go through nextAfterRestore. Papers now hand over to
    // the facts, not the sections.
    let state = emptySession();
    for (const kind of [
      'form16',
      'prefill',
      'broker',
      'ais',
      '26as',
      'deductions',
      'bankInterest',
      'form12bb',
    ] as const) {
      state = markSkipped(state, kind);
    }
    await saveSession({ door: 'papers', screen: 'documents', confirmed: state.confirmed });

    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('facts'),
    );
    expect(container.querySelector('.facts')).toBeTruthy();
  });

  it('names the form on the review screen, with the engine’s own reasons', async () => {
    // A plain salary return compiles to ITR-1, whose reason the gate records as 'no disqualifiers'.
    // This is the composition: the sentence has to reach the screen, not merely exist as a component.
    const result = await compilePipeline(
      buildManualInputs({
        pan: 'ABCPE1234F',
        firstName: 'Ravi',
        lastName: 'Sharma',
        dob: '1990-01-15',
        fatherName: 'Suresh Sharma',
        capacity: 'S',
        place: 'Pune',
        tenIea: 'N',
        employerName: 'Acme Systems Pvt Ltd',
        grossSalary: 120000000,
      }),
      ALL_PLUGINS,
    );
    const form = result.forms.new.form;
    await saveSession({ door: 'empty', screen: 'review', result });

    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() => expect(container.querySelector('.resume')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('review'),
    );

    expect(container.querySelector('.verdict__line')?.textContent).toContain(form);
    expect(container.querySelector('.verdict')).toBeTruthy();
    // The reasons come from the form side, not `recommended`. A plain salary records
    // 'no disqualifiers', so the button must be there; an empty list would show the none-line.
    expect(container.querySelector('.verdict__why')).toBeTruthy();
    expect(container.querySelector('.verdict__none')).toBeNull();
  });
});

describe('runner — the doors', () => {
  it('shows facts and all detail cards on one About you page', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(container.querySelectorAll('[data-fact]')).toHaveLength(5);
    expect(container.querySelectorAll('.details-card')).toHaveLength(6);
    expect(screen.getAllByRole('button', { name: /^continue$/i })).toHaveLength(1);
    expect(container.querySelector('.section__next')?.hasAttribute('disabled')).toBe(true);

    await pastFacts();
    await waitFor(() =>
      expect(container.querySelector('.section__next')?.hasAttribute('disabled')).toBe(false),
    );
  });

  it('re-asks the two split income questions for an older saved record', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      facts: { business: false, house: 0, shares: false, carriedLoss: false, stops: [] } as never,
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(container.querySelector('[data-fact="business"]')?.tagName).toBe('FIELDSET');
    expect(container.querySelector('[data-fact="professional"]')?.tagName).toBe('FIELDSET');
    expect(screen.getByText('3 of 5 answered')).toBeTruthy();
    expect(container.querySelector('.section__next')?.hasAttribute('disabled')).toBe(true);
  });

  it('takes the empty-handed door straight to the sections', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
  });

  it('takes the papers door to the document loop, one paper at a time', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    expect(container.querySelector('.document')).toBeTruthy();
    expect(container.querySelector('input[type="file"]')).toBeTruthy();
  });

  it('does not warn about lost work when the return is still in the record', async () => {
    // F3: nothing in the app writes `fragments`, so testing it meant the warning fired on every
    // reload of a perfectly good return. The message is about a result whose papers are gone.
    await saveSession({ door: 'empty', screen: 'review', result: real, answers: { pan: 'ABCPE1234F' } });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/continue where you left off/i)).toBeTruthy());
    expect(screen.queryByText(/started again from the beginning/i)).toBeNull();
  });
});

async function clickContinue(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
}

/**
 * Walks the section screens until the named one, which stays open. The walk is order-independent:
 * the grouped order moved Business before Savings, and different facts open a different set of
 * screens. The order itself is pinned by the `sectionPlan` test, not by this helper.
 */
async function walkTo(title: RegExp): Promise<void> {
  for (let step = 0; step < 12; step += 1) {
    if (screen.queryByRole('heading', { name: title }) !== null) return;
    const next = screen.queryByRole('button', { name: /^continue$/i });
    if (next === null) throw new Error('the section was not in the journey');
    fireEvent.click(next);
    await act(async () => {
      await Promise.resolve();
    });
  }
  throw new Error('the section was not in the journey');
}

describe('runner — the sections are the manual journey', () => {
  it('asks only the sections the facts call for, in the spec order', () => {
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'other', 'savings', 'paid']);

    // One home and a share sale add their two screens. The empty losses and business lists stay
    // out until they have something to ask (Task 9).
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: false, professional: false, house: 1, shares: true, carriedLoss: false, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'house', 'other', 'shares', 'savings', 'paid']);

    // A business and a loss carried forward add the two screens that ask for them.
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: true, professional: false, house: 0, shares: false, carriedLoss: true, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'other', 'business', 'savings', 'paid', 'losses']);
  });

  it('compiles from the answers, not the raw Form 16', async () => {
    const run = vi.fn(async () => committed());
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'savings',
      sectionIndex: 0,
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: {
        skipped: [],
        documentsSkipped: [],
        documentsDeferred: [],
        factsAnswered: true,
        savedSections: ['details', 'salary'],
        reviewed: false,
        downloaded: false,
      },
      answers: { ...COMPLETE },
      sectionPoint: null,
      documents: { form16: [{ name: 'form16.pdf', figures: 1, summary: {} }] },
    });
    render(<Runner run={run} />);

    await waitFor(() => expect(screen.getByText(/continue where you left off/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /your savings/i })).toBeTruthy(),
    );
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /tax already paid/i })).toBeTruthy(),
    );
    await clickContinue();
    await waitFor(() => expect(run).toHaveBeenCalled());
    const call = run.mock.calls.at(-1) as unknown[] | undefined;
    const inputs = call?.[1] as { form16?: unknown; manualCertificate?: unknown };
    expect(inputs.form16).toBeUndefined();
    expect(inputs.manualCertificate).toBeDefined();
  });

  it('marks an edited seeded answer as edited', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      sectionIndex: 0,
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: {
        skipped: [],
        documentsSkipped: [],
        documentsDeferred: [],
        factsAnswered: true,
        savedSections: [],
        reviewed: false,
        downloaded: false,
      },
      answers: { ...COMPLETE },
      answerSources: { pan: 'form16' },
    });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/continue where you left off/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy(),
    );
    fireEvent.change(screen.getByDisplayValue('ABCPE1234F'), {
      target: { value: 'ABCPE1234G' },
    });
    await waitFor(() => expect(getSession().answerSources.pan).toBe('edited'));
  });

  it('keeps the typed answer when the person keeps it', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      sectionIndex: 0,
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: {
        skipped: [],
        documentsSkipped: [],
        documentsDeferred: [],
        factsAnswered: true,
        savedSections: [],
        reviewed: false,
        downloaded: false,
      },
      answers: { ...COMPLETE },
      answerProposals: [{ path: 'pan', value: 'ZZZZZ9999Z', source: 'form16' }],
    });
    const { container } = render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(/continue where you left off/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /resume filing/i }));
    await waitFor(() => expect(screen.getByText(/The Form 16 says ZZZZZ9999Z/)).toBeTruthy());
    fireEvent.click(container.querySelector('[data-card="pan"] .details-card__toggle') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /keep mine/i }));

    await waitFor(() => expect(getSession().answerProposals).toEqual([]));
    expect(getSession().answers.pan).toBe('ABCPE1234F');
  });

  it('compiles once, and only when the last section is done', async () => {
    const run = vi.fn().mockResolvedValue(committed());
    render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    await walkTo(/your savings/i);
    expect(run).not.toHaveBeenCalled();

    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /tax already paid/i })).toBeTruthy(),
    );
    expect(run).not.toHaveBeenCalled();

    await clickContinue();
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(run.mock.calls[0][0]).toEqual([]);
    expect(run.mock.calls[0][1]).toMatchObject({ manualIdentity: { pan: 'ABCPE1234F' } });
  });

  it('switches to the error scene when the last section’s compile refuses', async () => {
    const run = vi.fn().mockResolvedValue({
      status: 'error',
      code: 'manual_review_needed',
      reasons: ['Form 16: the assessment year is not 2025-26.'],
      warnings: [],
    } satisfies FilingOutcome);
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.getByText('Form 16: the assessment year is not 2025-26.')).toBeTruthy();
  });

  it('walks back to the screen before it, and to the facts at the start', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );
    await clickContinue();
    await waitFor(() => expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
  });

  it('returns to the point menu after a fact is changed there', async () => {
    render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );

    const house = document.querySelector('[data-section="house"]');
    fireEvent.click(house!.querySelector('button')!);
    await waitFor(() =>
      expect(screen.getByLabelText(/business income/i)).toBeTruthy(),
    );
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );
  });

  it('refuses when the facts say business but the business screen was left empty', async () => {
    const run = vi.fn();
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts({ business: 'yes' });
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    // Business now sits before Savings in the grouped order. Leave it empty, finish the
    // deductions, and the compile still refuses rather than silently dropping the income.
    await walkTo(/^business$/i);
    await clickContinue();
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.getByText(/business screen has no answer/i)).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses when the facts say a loss but the losses screen has no row', async () => {
    const run = vi.fn();
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts({ carriedLoss: 'yes' });
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    await walkTo(/tax already paid/i);
    await clickContinue();
    await waitFor(() => expect(screen.getByRole('heading', { name: /^losses$/i })).toBeTruthy());
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.getByText(/losses screen has no row/i)).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('runner — the injected story', () => {
  it('renders the fixed journey rail even when a story is injected', async () => {
    const story: Story = {
      scenes: [
        { id: 'documents', doors: ['papers'], forms: ['ITR-1'] },
        { id: 'review', doors: ['papers'], forms: ['ITR-1'] },
      ],
      pending: [],
    };
    await saveSession({
      door: 'papers',
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
    });
    const { container } = render(<Runner run={vi.fn()} story={story} />);

    // The rail is the 8-point journey now, not the old screen list. The injected story still
    // controls the screens the runner may show; this test pins that the rail does not drift.
    await waitFor(() =>
      expect(container.querySelectorAll('.ledger-panel__point')).toHaveLength(8),
    );
  });
});

describe('runner — which screen opens', () => {
  it('uses the saved screen when it is safe to show', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'section' })).toBe('section');
  });

  it('opens an old questions record at the sections', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'questions' })).toBe('section');
  });

  it('sends a result screen back to the sections when there is no result', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'downloadGuide' })).toBe('section');
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'regimeCompare' })).toBe('section');
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'review' })).toBe('section');
  });

  it('shows a result screen when a result is stored', () => {
    // A stored result is work worth resuming, so it now goes through the resume screen first, and
    // Continue opens it. This asserted 'downloadGuide' before F4 counted a return as work.
    const saved = { ...emptySession(), door: 'empty' as const, screen: 'downloadGuide' as const, result: real };
    expect(openOn(saved)).toBe('resume');
    expect(nextAfterRestore('downloadGuide', saved)).toBe('downloadGuide');
  });

  it('starts at the beginning when nothing was saved', () => {
    expect(openOn(emptySession())).toBe('start');
  });

  it('starts at the beginning rather than painting a screen it does not know', () => {
    // A record written by an older build, or a hand-edited export, can name a scene that is gone.
    expect(openOn({ ...emptySession(), screen: 'nonsense' as never })).toBe('start');
  });

  it('routes a saved Fix these screen to the regime, and a saved file to Fix these', () => {
    expect(
      nextAfterRestore('fixThese', { ...emptySession(), screen: 'fixThese', result: real }),
    ).toBe('regimeCompare');
    expect(
      nextAfterRestore('downloadGuide', {
        ...emptySession(),
        screen: 'downloadGuide',
        result: real,
        chosenRegime: 'new',
      }),
    ).toBe('fixThese');
  });
});

describe('runner — the portal shell', () => {
  it('shows the save status and no estimate strip before a result', async () => {
    render(<Runner run={vi.fn()} />);
    await waitFor(() => expect(document.querySelector('.app-header__save')).toBeTruthy());
    expect(screen.getByText(/saved automatically|not saved to a device/i)).toBeTruthy();
    expect(document.querySelector('.app-header__save svg')).toBeTruthy();
    expect(document.querySelector('.context-rail')).toBeNull();
  });

  it('explains a locked rail point instead of opening it', async () => {
    render(<Runner run={vi.fn()} />);
    const tax = (await screen.findAllByRole('button', { name: /your tax/i }))[0];
    fireEvent.click(tax);
    expect(document.querySelector('.spine__rail-note')?.textContent).toMatch(/build the return first/i);
  });

  it('renders the full step list behind the phone disclosure', async () => {
    render(<Runner run={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/step 1 of 8/i)).toBeTruthy());
    expect(screen.getAllByRole('list', { name: /steps/i }).length).toBeGreaterThan(0);
  });
});

describe('runner — the papers-first order', () => {
  it('opens papers at documents, then facts when the loop is done', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
    );
    await skipEveryPaper();
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
  });

  it('opens the manual door at About you and marks the facts answered', async () => {
    render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await waitFor(() => expect(getSession().confirmed.factsAnswered).toBe(true));
  });

  it('goes back from the facts to the door', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
  });
});

describe('runner — the stop and paused rules', () => {
  it('walks a stop through the working steps and refuses at the end', async () => {
    const run = vi.fn();
    const { container } = render(<Runner run={run} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    fireEvent.click(await screen.findByLabelText(/crypto or virtual assets/i));
    await waitFor(() => expect(getSession().facts?.stops).toContain('crypto'));

    await pastFacts();

    // The tick no longer blocks the normal journey: details comes first.
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());

    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe(
        'manualReview',
      ),
    );
    expect(getSession().facts?.stops).toContain('crypto');
    expect(screen.getByText(/needs its own schedule/i)).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('sends a saved download screen back to facts when a stop is ticked', () => {
    const emptyFacts = { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] };
    const session = {
      ...emptySession(),
      facts: { ...emptyFacts, stops: ['crypto'] },
      screen: 'downloadGuide' as const,
    };
    expect(openOn(session)).toBe('facts');
  });

  it('drops the compiled result as soon as an answer changes', async () => {
    await saveSession({
      answers: { ...COMPLETE },
      result: real,
      confirmed: { ...emptySession().confirmed, reviewed: true, downloaded: true },
      screen: 'section',
      sectionId: 'salary',
      sectionPoint: 'income',
    });
    render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i })); // saved-work screen
    const gross = await screen.findByLabelText(/gross salary/i);
    fireEvent.change(gross, { target: { value: '1200001' } });

    await waitFor(() => expect(getSession().result).toBeNull());
    expect(getSession().confirmed.reviewed).toBe(false);
    expect(getSession().confirmed.downloaded).toBe(false);
  });

  it('removes a paused section answers on Remove and clears its flags', async () => {
    await saveSession({
      facts: { business: false, professional: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      answers: {
        house: [{ type: 'let_out' as const, rent: 1_000_000 }],
        houseProperties: 1,
      },
      confirmed: { ...emptySession().confirmed, savedSections: ['house'] },
      screen: 'facts',
    });
    render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i })); // saved-work screen
    fireEvent.click(await screen.findByRole('button', { name: /^remove$/i }));

    await waitFor(() => expect(getSession().answers.house).toBeUndefined());
    expect(getSession().confirmed.savedSections).not.toContain('house');
  });
});

describe('runner — the section walk', () => {
  it('walks details, opens the income menu, then salary', async () => {
    render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });

    fireEvent.click(screen.getByRole('button', { name: /continue/i })); // details
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i })); // income menu
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy(),
    );
  });
});
