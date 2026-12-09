// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as XLSX from 'xlsx';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../src/core/orchestrator';
import type { PipelineResult } from '../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../src/forms/plugins';
import { formatRupees } from '../../../src/ui/components/MoneyFig/format';
import { Runner, nextAfterRestore, openOn, sectionPlan } from '../../../src/ui/scenes/_runner';
import { journeyPlan } from '../../../src/ui/session/journey';
import type { Story } from '../../../src/ui/scenes/_contract';
import { loadStory } from '../../../src/ui/scenes/_manifest';
import { markSkipped, type FilingFacts } from '../../../src/ui/session/record';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { cachedIfsc, clearIfscCache, lookupIfsc } from '../../../src/ui/session/ifsc';
import type { FilingOutcome } from '../../../src/ui/session/runFiling';
import { clearSession, emptySession, getSession, saveSession } from '../../../src/ui/session/store';

// The full runner writes several IndexedDB records; five seconds is too short under parallel load.
vi.setConfig({ testTimeout: 30000 });

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearIfscCache();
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

const brokerFile = (name: string, symbol: string, buyValue: string, sellValue: string): File => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ['Symbol', 'Segment', 'Quantity', 'Buy Value', 'Sell Value', 'Brokerage', 'Taxes and Charges', 'Realised P&L'],
      [symbol, 'EQ', '1', buyValue, sellValue, '0.00', '0.00', '100.00'],
    ]),
    'PnL',
  );
  return new File([XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })], name);
};

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ BANK: 'HDFC Bank', BRANCH: 'Koramangala', CITY: 'Bangalore' }),
  } as Response));
  await lookupIfsc('HDFC0001234');
});

/**
 * Answer the four facts on the combined About you page. Business tests choose Business;
 * everything else chooses Salary so the Salary screen is open. Nothing is a display default.
 */
const pastFacts = async (
  answers: { business?: 'yes' | 'no'; carriedLoss?: 'yes' | 'no' } = {},
): Promise<void> => {
  if (document.querySelector('[data-fact="income"]') === null) {
    await waitFor(() =>
      expect(document.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
  }
  const answer = (field: string, name: RegExp): void => {
    fireEvent.click(within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }));
  };
  fireEvent.click(
    within(document.querySelector('[data-fact="income"]') as HTMLElement).getByRole('radio', {
      name: answers.business === 'yes' ? /^business$/i : /^salary or pension$/i,
    }),
  );
  if (answers.business === 'yes') {
    // UI-18: Business now asks about salary or pension as a separate follow-up.
    // This helper keeps its business-only meaning by answering No.
    fireEvent.click(
      within(document.querySelector('[data-fact="income"]') as HTMLElement).getByRole('button', {
        name: /^no$/i,
      }),
    );
  }
  answer('house', /^none$/i);
  answer('shares', /^no$/i);
  answer('carriedLoss', answers.carriedLoss === 'yes' ? /^yes$/i : /^no$/i);
  await waitFor(() => {
    const save = document.querySelector('.about-group__actions .section__next') as HTMLButtonElement | null;
    expect(save?.disabled).toBe(false);
  });
  fireEvent.click(document.querySelector('.about-group__actions .section__next') as HTMLButtonElement);
  await waitFor(() => expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy());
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
    expect(container.querySelector('.about-overview')).toBeTruthy();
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
    expect(container.querySelector('.about-overview')).toBeTruthy();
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
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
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
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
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
    expect(rail?.textContent).toContain(formatRupees(real.forms.old.paid?.taxAndInterest ?? 0));
    expect(rail?.textContent).toContain('AY 2026-27');
    expect(rail?.textContent).toContain('Old regime');
  });

  it('keeps the app up when a stored return predates the totals read-back', async () => {
    // A record saved before `paid` existed has no read-back totals; the rail must
    // refuse the figure loudly, never blank the whole app during render.
    const stale = {
      ...real,
      forms: { ...real.forms, old: { ...real.forms.old, paid: undefined } },
    } as typeof real;
    await saveSession({ door: 'papers', result: stale, chosenRegime: 'old' });
    const { container } = render(<Runner run={vi.fn()} />);

    const rail = container.querySelector('.context-rail');
    expect(rail).toBeTruthy();
    expect(rail?.textContent).toContain('AY 2026-27');
  });

  it('refreshes details progress when a prefilled IFSC is found', async () => {
    clearIfscCache();
    let finish!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      finish = resolve;
    })));
    await saveSession({
      door: 'empty',
      screen: 'facts',
      facts: { business: false, professional: true, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(screen.getByText('5 of 6 required details filled')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /open details/i }));
    fireEvent.click(container.querySelector('.about-details .section__next') as HTMLButtonElement);
    finish({
      ok: true,
      status: 200,
      json: async () => ({ BANK: 'HDFC Bank', BRANCH: 'Koramangala', CITY: 'Bangalore' }),
    } as Response);

    await waitFor(() => expect(screen.getByText('6 of 6 required details filled')).toBeTruthy());
    await waitFor(() => expect(getSession().confirmed.savedSections).toContain('details'));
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
    await finishDetails();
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

    await waitFor(() => expect(container.querySelector('.about-overview')).toBeTruthy());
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

  it('keeps both broker papers and both sets of answers from one drop', async () => {
    await saveSession({ door: 'papers', screen: 'documents' });
    const { container } = render(<Runner run={vi.fn()} />);
    const input = await waitFor(() => {
      const found = container.querySelector('.batch__input');
      expect(found).toBeTruthy();
      return found as HTMLInputElement;
    });

    fireEvent.change(input, {
      target: {
        files: [
          brokerFile('first.xlsx', 'FIRSTONE', '1000.00', '1100.00'),
          brokerFile('second.xlsx', 'SECONDTWO', '2000.00', '2500.00'),
        ],
      },
    });

    await waitFor(() =>
      expect(container.querySelectorAll('.batch__card[data-status="ready"]')).toHaveLength(2),
    );
    const state = getSession();
    expect(state.documents.broker?.map((slot) => slot.name)).toEqual(['first.xlsx', 'second.xlsx']);
    expect(state.documents.broker?.map((slot) => slot.rows.length)).toEqual([1, 1]);
    expect(state.answers.shareSales).toHaveLength(2);
    expect(state.answers.shareSales).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'FIRSTONE', qty: '1', buyValue: 100_000, sellValue: 110_000 }),
        expect.objectContaining({ name: 'SECONDTWO', qty: '1', buyValue: 200_000, sellValue: 250_000 }),
      ]),
    );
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
    expect(container.querySelector('.about-overview')).toBeTruthy();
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
  it('opens About you as two groups and shows only the selected content', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /open details/i })).toBeTruthy();
    expect(container.querySelectorAll('[data-fact]')).toHaveLength(0);
    expect(container.querySelectorAll('.details-card')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(container.querySelectorAll('[data-fact]')).toHaveLength(4));
    expect(container.querySelectorAll('.details-card')).toHaveLength(0);
    expect(container.querySelector('.app-header__crumb[aria-current="page"]')?.textContent).toBe('Questions');
    expect(screen.getByText(/do any of these special situations apply/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /back to about you/i }));
    expect(container.querySelector('.app-header__crumb[aria-current="page"]')?.textContent).toBe('About you');
    fireEvent.click(screen.getByRole('button', { name: /open details/i }));
    await waitFor(() => expect(container.querySelectorAll('.details-card')).toHaveLength(6));
    expect(container.querySelectorAll('[data-fact]')).toHaveLength(0);
    expect(container.querySelector('.app-header__crumb[aria-current="page"]')?.textContent).toBe('Personal details');

    fireEvent.click(
      container.querySelector('[data-about-group="questions"] button') as HTMLButtonElement,
    );
    await waitFor(() => expect(container.querySelectorAll('[data-fact]')).toHaveLength(4));
  });

  it('locks Salary in the sidebar after About you is complete when Business is chosen', async () => {
    await aboutDone({ business: true }, { salaryRows: [] });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-ledger-section="salary"]')?.getAttribute('data-state')).toBe('locked'),
    );
    expect(container.querySelector('[data-ledger-section="salary"] button')).toBeNull();
    // Business is the answer that opened it, so its button is there.
    expect(container.querySelector('[data-ledger-section="business"] button')).toBeTruthy();
  });

  it('keeps untouched questions open after leaving and reopening Questions', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await waitFor(() =>
      expect(document.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(container.querySelector('[data-fact="income"]')).toBeTruthy());
    fireEvent.click(
      within(container.querySelector('[data-fact="income"]') as HTMLElement).getByRole('radio', {
        name: /no source of income/i,
      }),
    );
    await waitFor(() =>
      expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-state')).toBe('answered'),
    );
    fireEvent.click(screen.getByRole('button', { name: /back to about you/i }));
    expect(screen.getByText('1 of 4 questions answered')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(container.querySelector('[data-fact="house"]')).toBeTruthy());
    expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-state')).toBe('answered');
    expect(container.querySelector('[data-fact="house"]')?.getAttribute('data-state')).toBe('open');
    expect(container.querySelector('.about-group__status')?.textContent).toContain('1 of 4 questions answered');
    expect(getSession().factAnswers).toEqual(['business', 'professional']);
  });

  it('restores the exact Questions count on the overview', async () => {
    await saveSession({
      door: 'empty',
      screen: 'facts',
      sectionId: null,
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(screen.getByText('4 of 4 questions answered')).toBeTruthy();
    expect(screen.getByText('6 of 6 required details filled')).toBeTruthy();
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(container.querySelectorAll('[data-fact]')).toHaveLength(4));
    expect(container.querySelector('.app-header__crumb[aria-current="page"]')?.textContent).toBe('Questions');
  });

  it('marks filled details done and keeps that state after visiting Start', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
      answers: { ...COMPLETE, place: undefined },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /open details/i }));
    fireEvent.click(container.querySelector('[data-card="declaration"] .details-card__head') as HTMLElement);
    fireEvent.change(container.querySelector('#section-place') as HTMLInputElement, {
      target: { value: 'Pune' },
    });
    await waitFor(() => expect(getSession().confirmed.savedSections).toContain('details'));

    fireEvent.click(container.querySelector('[data-point="start"] button') as HTMLButtonElement);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
    expect(container.querySelector('[data-point="about"]')?.getAttribute('data-state')).toBe('done');
  });

  it('opens Income and Deductions subsections directly from the left panel', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'salary',
      facts: { business: false, professional: false, salary: true, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy());

    fireEvent.click(container.querySelector('[data-point="start"] button') as HTMLButtonElement);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
    expect(container.querySelector('[data-point="income"] [data-ledger-section="salary"]')).toBeTruthy();
    expect(container.querySelector('[data-point="deductions"] [data-ledger-section="savings"]')).toBeTruthy();

    fireEvent.click(
      container.querySelector('[data-point="income"] [data-ledger-section="salary"] button') as HTMLButtonElement,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy());
    fireEvent.click(container.querySelector('[data-point="start"] button') as HTMLButtonElement);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );
    fireEvent.click(
      container.querySelector('[data-point="deductions"] [data-ledger-section="savings"] button') as HTMLButtonElement,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: /your savings/i })).toBeTruthy());
  });

  it('offers the direct paper chooser after the facts are already answered', async () => {
    await saveSession({
      door: 'empty',
      screen: 'start',
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      factAnswers: ['business', 'professional', 'house', 'shares', 'carriedLoss'],
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /upload your tax papers/i }));
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start');
    expect((container.querySelector('.start__need-drawer') as HTMLDetailsElement).open).toBe(true);
    expect(container.querySelector('.start__need-file')).toBeTruthy();
  });

  it('keeps a restored Not sure answer out of the completed count', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      facts: { business: 'unsure', professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    expect(screen.getByText('4 of 4 questions answered')).toBeTruthy();
    expect(screen.getByText('1 to confirm')).toBeTruthy();
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(true);
  });

  it('re-asks the combined income question for an older saved record', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(container.querySelector('[data-fact="income"]')).toBeTruthy());
    expect(container.querySelector('[data-fact="income"]')?.tagName).toBe('FIELDSET');
    expect(container.querySelector('.about-group__status')?.textContent).toContain('3 of 4 questions answered');
    expect(container.querySelector('.about-group__review')?.textContent).toBe('1 to confirm');
    expect(container.querySelector('.section__next')?.hasAttribute('disabled')).toBe(true);

    fireEvent.click(
      within(container.querySelector('[data-fact="income"]') as HTMLElement).getByRole('radio', {
        name: /^business$/i,
      }),
    );
    // UI-18: Business alone is not complete until the salary follow-up is answered.
    expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-state')).toBe('open');
    expect(container.querySelector('.about-group__status')?.textContent).toContain('3 of 4 questions answered');
    fireEvent.click(
      within(container.querySelector('[data-fact="income"]') as HTMLElement).getByRole('button', {
        name: /^no$/i,
      }),
    );
    await waitFor(() =>
      expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-state')).toBe('answered'),
    );
    expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-status')).toBe('yes');
    expect(container.querySelector('.about-group__status')?.textContent).toContain('4 of 4 questions answered');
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

const EMPTY_FACTS: FilingFacts = {
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
};

/** About you finished in the record: questions answered, details saved, bank IFSC found. */
async function aboutDone(
  factsPatch: Partial<FilingFacts> = {},
  answers: Record<string, unknown> = {},
): Promise<void> {
  await saveSession({
    door: 'empty',
    screen: 'facts',
    sectionId: null,
    facts: { ...EMPTY_FACTS, ...factsPatch },
    confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
    answers: { ...COMPLETE, ...answers },
  });
}

/**
 * Opens Tax already paid from the side rail and presses Continue. Your tax stays locked until a
 * result exists, so this is the Continue that reaches the build guard.
 */
async function continueFromTaxPaid(container: HTMLElement): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
  await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
  fireEvent.click(
    container.querySelector(
      '[data-point="deductions"] [data-ledger-section="paid"] button',
    ) as HTMLButtonElement,
  );
  await waitFor(() => expect(screen.getByRole('heading', { name: /tax already paid/i })).toBeTruthy());
  await clickContinue();
}

async function finishDetails(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: /open details/i }));
  await waitFor(() => expect(document.querySelectorAll('.details-card')).toHaveLength(6));
  fireEvent.click(document.querySelector('.about-details .section__next') as HTMLButtonElement);
  await waitFor(() => expect(screen.getByRole('button', { name: /open details/i })).toBeTruthy());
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
        facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'other', 'savings', 'paid']);

    // One home and a share sale add their two screens. The empty losses and business lists stay
    // out until they have something to ask (Task 9).
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: false, professional: false, salary: false, house: 1, shares: true, carriedLoss: false, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'house', 'other', 'shares', 'savings', 'paid']);

    // A business and a loss carried forward add the two screens that ask for them.
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: true, professional: false, salary: false, house: 0, shares: false, carriedLoss: true, stops: [] },
      }),
    ).toEqual(['details', 'salary', 'other', 'business', 'savings', 'paid', 'losses']);

    // A profession alone still reaches the business screen, where 44ADA is asked.
    expect(
      sectionPlan({
        ...emptySession(),
        facts: { business: false, professional: true, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      }),
    ).toContain('business');
  });

  it('stops the business section for both incomes, and leaves each single head as it was', () => {
    const businessState = (patch: Partial<FilingFacts>): string | undefined =>
      journeyPlan(
        {
          ...emptySession(),
          facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [], ...patch },
        },
        'facts',
        null,
      ).sections.find((section) => section.id === 'business')?.state;

    expect(businessState({ business: true, professional: true })).toBe('stopped');
    expect(businessState({ business: true })).not.toBe('stopped');
    expect(businessState({ professional: true })).not.toBe('stopped');
  });

  it('compiles from the answers, not the raw Form 16', async () => {
    const run = vi.fn(async () => committed());
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'savings',
      sectionIndex: 0,
      facts: { business: false, professional: false, salary: true, house: 0, shares: false, carriedLoss: false, stops: [] },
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
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: {
        skipped: [],
        documentsSkipped: [],
        documentsDeferred: [],
        factsAnswered: true,
        savedSections: ['details'],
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
    fireEvent.click(screen.getByRole('button', { name: /open details/i }));
    fireEvent.change(screen.getByDisplayValue('ABCPE1234F'), {
      target: { value: 'ABCPE1234G' },
    });
    await waitFor(() => expect(getSession().answerSources.pan).toBe('edited'));
    expect(getSession().confirmed.savedSections).toContain('details');
  });

  it('blocks Continue after a saved detail becomes invalid', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /open details/i }));
    fireEvent.change(screen.getByDisplayValue('ABCPE1234F'), { target: { value: 'BAD' } });
    await waitFor(() => expect(getSession().confirmed.savedSections).not.toContain('details'));
    fireEvent.click(screen.getByRole('button', { name: /back to about you/i }));

    await waitFor(() => expect(container.querySelector('.about-overview')).toBeTruthy());
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(true);
  });

  it('keeps the typed answer when the person keeps it', async () => {
    await saveSession({
      door: 'empty',
      screen: 'section',
      sectionId: 'details',
      sectionIndex: 0,
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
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
    fireEvent.click(await screen.findByRole('button', { name: /open details/i }));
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
    await finishDetails();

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
    await finishDetails();

    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.getByText('Form 16: the assessment year is not 2025-26.')).toBeTruthy();
  });

  it('keeps a refused build on the refusal screen when the rail opens Your tax', async () => {
    const reason =
      'ITR-2.TotalIncome: s.288A-rounded 209650000 paise does not tie to the engine total.';
    const run = vi.fn().mockResolvedValue({
      status: 'error',
      code: 'manual_review_needed',
      reasons: [reason],
      warnings: [],
    } satisfies FilingOutcome);
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );

    // The audit path: after a refusal the Your tax point still reads as active in the rail, and
    // opening it must return to the refusal, never paint a filing summary from a null result.
    fireEvent.click((await screen.findAllByRole('button', { name: /your tax/i }))[0]);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(container.querySelector('.verdict')).toBeNull();
    expect(container.querySelector('.review__kpi')).toBeNull();
    expect(screen.getByText(reason)).toBeTruthy();
  });

  it('keeps the normal review behind Your tax when a return exists', async () => {
    const run = vi.fn().mockResolvedValue(committed());
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('review'),
    );

    // The same rail path with a compiled return: the verdict and its reasons stay.
    fireEvent.click((await screen.findAllByRole('button', { name: /your tax/i }))[0]);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('review'),
    );
    expect(container.querySelector('.verdict__line')?.textContent).toContain(real.forms.new.form);
    expect(container.querySelector('.verdict__why')).toBeTruthy();
    expect(container.querySelector('.verdict__none')).toBeNull();
  });

  it('shows a plain sentence and Reload for a worker failure, never the raw URL', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const raw =
      'Failed to fetch dynamically imported module: http://localhost:4321/src/ui/session/runFiling.ts';
    const run = vi.fn().mockResolvedValue({
      status: 'error',
      code: 'runner_failed',
      reasons: [raw],
      warnings: [],
    } satisfies FilingOutcome);
    const { container } = render(<Runner run={run} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.queryByText(/localhost/)).toBeNull();
    expect(screen.getByText(/this part of the app failed to load/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /reload/i })).toBeTruthy();
    expect(error.mock.calls.flat().map(String).join(' ')).toContain(raw);
  });

  it('shows the same calm screen when the runner import itself throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const runtime = vi.fn().mockRejectedValue(
      new Error('Failed to fetch dynamically imported module: http://localhost:4321/xlsx.js'),
    );
    const { container } = render(<Runner run={runtime} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
    await walkTo(/tax already paid/i);
    await clickContinue();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.queryByText(/localhost/)).toBeNull();
    expect(screen.getByText(/this part of the app failed to load/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /reload/i })).toBeTruthy();
    expect(error).toHaveBeenCalled();
  });

  it('walks back to the screen before it, and to the facts at the start', async () => {
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();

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
    await finishDetails();
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    await clickContinue();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );

    const house = document.querySelector('[data-section="house"]');
    fireEvent.click(house!.querySelector('button')!);
    await waitFor(() =>
      expect(screen.getByLabelText(/what do you earn from/i)).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: /^save questions$/i }));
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
    await finishDetails();

    // Business now sits before Savings in the grouped order. Leave it empty: the section
    // refuses on its own screen, before the return is built.
    await walkTo(/^business$/i);
    await clickContinue();

    expect(screen.getByRole('heading', { name: /^business$/i })).toBeTruthy();
    expect(screen.getAllByRole('alert').map((node) => node.textContent).join(' '))
      .toContain(
        'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
      );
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
    await finishDetails();

    await walkTo(/tax already paid/i);
    await clickContinue();
    await waitFor(() => expect(screen.getByRole('heading', { name: /^losses$/i })).toBeTruthy());
    await clickContinue();

    expect(screen.getByRole('heading', { name: /^losses$/i })).toBeTruthy();
    expect(screen.getByText(/losses screen has no row/i)).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('keeps the side rail shut until About you is complete', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    for (const id of ['salary', 'house', 'other', 'shares', 'business', 'savings', 'paid', 'losses']) {
      expect(container.querySelector(`[data-ledger-section="${id}"]`)?.getAttribute('data-state'), id)
        .toBe('locked');
      expect(container.querySelector(`[data-ledger-section="${id}"] button`), id).toBeNull();
    }

    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();

    for (const id of ['other', 'savings', 'paid']) {
      expect(container.querySelector(`[data-ledger-section="${id}"] button`), id).toBeTruthy();
    }
  });

  it('refuses the build with no salary row, in the screen’s own words', async () => {
    const run = vi.fn();
    await aboutDone({ salary: true }, { salaryRows: [] });
    const { container } = render(<Runner run={run} />);

    await continueFromTaxPaid(container);

    await waitFor(() =>
      expect(
        screen.getByText(
          'You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact.',
        ),
      ).toBeTruthy(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses the build with no business answer for a professional, in the screen’s own words', async () => {
    const run = vi.fn();
    await aboutDone({ professional: true });
    const { container } = render(<Runner run={run} />);

    await continueFromTaxPaid(container);

    await waitFor(() =>
      expect(
        screen.getByText(
          'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
        ),
      ).toBeTruthy(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses the build with a missing property card, in the screen’s own words', async () => {
    const run = vi.fn();
    await aboutDone({ house: 1 });
    const { container } = render(<Runner run={run} />);

    await continueFromTaxPaid(container);

    await waitFor(() =>
      expect(
        screen.getByText('Fill all 1 property cards, or change the number in About you.'),
      ).toBeTruthy(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses the build with no share sale, in the screen’s own words', async () => {
    const run = vi.fn();
    await aboutDone({ shares: true });
    const { container } = render(<Runner run={run} />);

    await continueFromTaxPaid(container);

    await waitFor(() =>
      expect(
        screen.getByText(
          'You said you sold shares or mutual funds, but the shares screen has no sale. Add it, or go back and change that fact.',
        ),
      ).toBeTruthy(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('builds for Retired with no salary or business message', async () => {
    const run = vi.fn().mockResolvedValue(committed());
    await aboutDone();
    const { container } = render(<Runner run={run} />);

    await continueFromTaxPaid(container);

    await waitFor(() => expect(run).toHaveBeenCalled());
    expect(screen.queryByText(/salary screen has no employer/i)).toBeNull();
    expect(screen.queryByText(/business screen has no answer/i)).toBeNull();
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
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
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
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    fireEvent.click(await screen.findByLabelText(/crypto or virtual assets/i));
    await waitFor(() => expect(getSession().facts?.stops).toContain('crypto'));

    await pastFacts();

    // The tick no longer blocks the normal journey: details comes first.
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());

    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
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

  it('sends a saved download screen back to facts when both incomes are chosen (UI-20)', () => {
    const emptyFacts = { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] };
    const session = {
      ...emptySession(),
      facts: { ...emptyFacts, business: true, professional: true, salary: true },
      screen: 'downloadGuide' as const,
    };
    expect(openOn(session)).toBe('facts');
    expect(nextAfterRestore('downloadGuide', session)).toBe('facts');
    expect(nextAfterRestore('review', session)).toBe('facts');
  });

  it('stays on the facts and builds nothing when both incomes are chosen (UI-20)', async () => {
    const run = vi.fn();
    const { container } = render(<Runner run={run} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /about you/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));

    const income = within(document.querySelector('[data-fact="income"]') as HTMLElement);
    fireEvent.click(income.getByRole('radio', { name: /^business and professional$/i }));
    fireEvent.click(income.getByRole('button', { name: /^yes$/i }));
    await waitFor(() =>
      expect(getSession().facts).toMatchObject({ business: true, professional: true, salary: true }),
    );
    for (const [field, name] of [
      ['house', /^none$/i],
      ['shares', /^no$/i],
      ['carriedLoss', /^no$/i],
    ] as const) {
      fireEvent.click(
        within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }),
      );
    }
    await waitFor(() => {
      const save = document.querySelector('.about-group__actions .section__next') as HTMLButtonElement | null;
      expect(save?.disabled).toBe(true);
    });
    // The refusal is persistent, not a one-frame message: it stays on the saved facts too.
    await waitFor(() => expect(getSession().confirmed.factsAnswered).toBe(false));
    expect(screen.getByText(/nothing was built/i)).toBeTruthy();
    // Still on About you's questions group: the refusal never opened a section.
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section');
    expect(container.querySelector('.about-questions')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /business/i })).toBeNull();
    expect(
      screen.getByText(
        'You earn from business and from professional work, and you also receive a salary or pension.',
      ),
    ).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
    expect(container.querySelector('.guide__download')).toBeNull();
    expect(getSession().result).toBeNull();
  });

  it('keeps the About you Continue closed for a restored both-income record with a stale answered flag (UI-20)', async () => {
    // A reload between the facts save and the complete-flag save leaves factsAnswered true.
    // The refusal is derived from the facts, so the saved flag must not open the sections.
    await saveSession({
      door: 'empty',
      screen: 'facts',
      sectionId: null,
      facts: { ...EMPTY_FACTS, business: true, professional: true, salary: true },
      factAnswers: ['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss'],
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(document.querySelector('.about-overview__next')).toBeTruthy());
    expect((document.querySelector('.about-overview__next') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('heading', { name: /what you earned/i })).toBeNull();
  });

  it('shows the both-income refusal on the About you hub instead of the missing-groups hint (UI-22)', async () => {
    // A reloaded record where both groups are filled but the derived both-income stop is active:
    // the hub hint must point at the refusal, never ask to complete the already complete groups.
    await saveSession({
      door: 'empty',
      screen: 'facts',
      sectionId: null,
      facts: { ...EMPTY_FACTS, business: true, professional: true, salary: true },
      factAnswers: ['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss'],
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details'] },
      answers: { ...COMPLETE },
    });
    render(<Runner run={vi.fn()} />);

    await waitFor(() => expect(document.querySelector('.about-overview__hint')).toBeTruthy());
    const hint = document.querySelector('.about-overview__hint') as HTMLElement;
    expect(hint.textContent).toMatch(/cannot build a return with both 44AD and 44ADA/i);
    expect(hint.textContent).not.toMatch(/complete both groups/i);
    expect((document.querySelector('.about-overview__next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('sends a saved download screen back to facts when a stop is ticked', () => {
    const emptyFacts = { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] };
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
    fireEvent.click(
      document.querySelector('[data-field="salaryRows"] .collapsible-card__toggle') as HTMLElement,
    );
    const gross = await screen.findByLabelText(/gross salary/i);
    fireEvent.change(gross, { target: { value: '1200001' } });

    await waitFor(() => expect(getSession().result).toBeNull());
    expect(getSession().confirmed.reviewed).toBe(false);
    expect(getSession().confirmed.downloaded).toBe(false);
  });

  it('removes a paused section answers on Remove and clears its flags', async () => {
    await saveSession({
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      answers: {
        ...COMPLETE,
        salaryRows: [],
        house: [{ type: 'let_out' as const, rent: 1_000_000 }],
        houseProperties: 1,
      },
      confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details', 'house'] },
      screen: 'facts',
    });
    render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i })); // saved-work screen
    fireEvent.click(await screen.findByRole('button', { name: /open questions/i }));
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
    await finishDetails();

    fireEvent.click(screen.getByRole('button', { name: /continue/i })); // About you overview
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i })); // income menu
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /your salary/i })).toBeTruthy(),
    );
  });
});

describe('runner — the mobile step list (UI-21)', () => {
  it('closes the step list when a step is chosen, normal and locked alike', async () => {
    vi.stubGlobal('innerWidth', 390);
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();
    await act(async () => {
      await saveSession({ answers: { ...COMPLETE } });
    });
    await finishDetails();
    fireEvent.click(document.querySelector('.about-overview__next') as HTMLButtonElement);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /what you earned/i })).toBeTruthy(),
    );

    const steps = container.querySelector('.spine__steps') as HTMLDetailsElement;
    expect(steps).toBeTruthy();
    fireEvent.click(steps.querySelector('summary') as HTMLElement);
    expect(steps.open).toBe(true);

    // A normal step: the list closes and the chosen point opens (About you, not this page).
    fireEvent.click(within(steps).getByRole('button', { name: /about you/i }));
    await waitFor(() => expect(steps.open).toBe(false));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: /about you/i })).toBeTruthy(),
    );

    // A locked step: the list closes too, and the lock note shows instead.
    fireEvent.click(steps.querySelector('summary') as HTMLElement);
    expect(steps.open).toBe(true);
    fireEvent.click(within(steps).getByRole('button', { name: /your tax/i }));
    await waitFor(() => expect(steps.open).toBe(false));
    expect(container.querySelector('.spine__rail-note')).toBeTruthy();
  });
});

describe('runner — a refusal survives a reload (UI-13)', () => {
  const REFUSAL = [
    'Form 16: the assessment year is not 2025-26.',
    'Only one employer certificate was read.',
  ];

  /** A refused build as the app stores it: no result, the reasons on the record. */
  const refused = async (): Promise<void> => {
    await saveSession({
      door: 'empty',
      screen: 'manualReview',
      facts: EMPTY_FACTS,
      answers: { ...COMPLETE },
      stopReasons: REFUSAL,
    });
  };

  it('lists the saved reasons after Resume', async () => {
    await refused();
    const { container } = render(<Runner run={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    for (const reason of REFUSAL) expect(screen.getByText(reason)).toBeTruthy();
  });

  it('drops the saved reasons when the person goes back to the answers', async () => {
    await refused();
    render(<Runner run={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));
    fireEvent.click(await screen.findByRole('button', { name: /back to my answers/i }));

    await waitFor(() => expect(getSession().stopReasons).toEqual([]));
  });

  it('keeps the engine refusal reasons after a reload, not just on the first screen', async () => {
    // The real path: the build returns manual_review_needed, apply() saves it, then a reload
    // starts the screen state empty and only the record can supply the reasons.
    const reason = 'Section 80C: you claimed more than the cap.';
    const run = vi.fn().mockResolvedValue({
      status: 'error',
      code: 'manual_review_needed',
      reasons: [reason],
      warnings: [],
    } satisfies FilingOutcome);
    await aboutDone();
    const { container } = render(<Runner run={run} />);
    await continueFromTaxPaid(container);

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('manualReview'),
    );
    expect(screen.getByText(reason)).toBeTruthy();

    cleanup(); // a reload: the screen state is gone, only the saved record remains
    const reloaded = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(reloaded.container.querySelector('[data-view]')?.getAttribute('data-view')).toBe(
        'manualReview',
      ),
    );
    expect(screen.getByText(reason)).toBeTruthy();
  });
});

describe('runner — the bank code is checked again after a reload (UI-13)', () => {
  const detailsSaved = {
    door: 'empty' as const,
    screen: 'facts' as const,
    facts: EMPTY_FACTS,
    confirmed: { ...emptySession().confirmed, factsAnswered: true, savedSections: ['details' as const] },
  };

  it('recovers About you completion once the stored IFSC is found again', async () => {
    await saveSession({ ...detailsSaved, answers: { ...COMPLETE } });
    clearIfscCache(); // a reload: the page session's cache is gone
    const { container } = render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() => expect(screen.getByText('6 of 6 required details filled')).toBeTruthy());
    expect(container.querySelector('.about-overview__next')?.hasAttribute('disabled')).toBe(false);
  });

  it('keeps an unknown stored IFSC incomplete after the reload check', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 } as Response);
    vi.stubGlobal('fetch', fetchMock);
    await saveSession({
      ...detailsSaved,
      answers: { ...COMPLETE, bankRows: [{ ...COMPLETE.bankRows[0], ifsc: 'HDFC0000000' }] },
    });
    clearIfscCache(); // a reload: the page session's cache is gone
    render(<Runner run={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /resume filing/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        'https://ifsc.razorpay.com/HDFC0000000',
        expect.objectContaining({ signal: expect.anything() }),
      ),
    );
    await waitFor(() => expect(cachedIfsc('HDFC0000000')).toEqual({ status: 'notFound' }));
    expect(screen.getByText('5 of 6 required details filled')).toBeTruthy();
  });
});
