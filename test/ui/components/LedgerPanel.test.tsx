// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LedgerPanel } from '../../../src/ui/components/LedgerPanel';
import { journeyData, journeyPlan, partProgress } from '../../../src/ui/session/journey';
import { emptySession } from '../../../src/ui/session/store';

afterEach(cleanup);

const plan = journeyPlan(emptySession(), 'start', null);
const points = plan.points.map((point, index) => ({
  ...point,
  state: index === 0 ? ('done' as const) : point.state,
  ...(partProgress(point) === undefined ? {} : { progress: partProgress(point) }),
}));

describe('the ledger panel', () => {
  it('shows every point, the chapter captions and the current point’s sections', () => {
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={{ done: 2, open: 4 }}
        current="income"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('.ledger-panel__point')).toHaveLength(8);
    expect(screen.getAllByText('2 of 4 ready')).toHaveLength(1);
    expect(container.querySelector('.ledger-panel__ring-cap')?.textContent).toBe('2 of 4 ready');
    expect(screen.getByText('Locked steps are not counted.')).toBeTruthy();
    expect(container.querySelector('.ledger-panel__ready')).toBeNull();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('Chapter 2 of 4')).toBeTruthy();
    expect(screen.getByText('Your salary')).toBeTruthy();
    expect(container.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(container.querySelector('.ledger-panel__tick')).toBeTruthy();
    expect(screen.getByRole('navigation').getAttribute('aria-label')).toMatch(
      /Chapter \d of 4, step 3 of 8/,
    );
  });

  it('shows Questions and Personal details under About you', () => {
    const onAboutView = vi.fn();
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="about"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
        aboutView="questions"
        onAboutView={onAboutView}
        questionsComplete
        detailsComplete={false}
      />,
    );

    const current = container.querySelector('[aria-current="step"]') as HTMLElement;
    expect(current.textContent).toContain('About you');
    expect(current.textContent).toContain('Questions');
    expect(current.textContent).toContain('Personal details');
    expect(current.querySelectorAll('.ledger-panel__about-group')).toHaveLength(2);
    fireEvent.click(current.querySelector('[data-about-group="details"] button') as HTMLButtonElement);
    expect(onAboutView).toHaveBeenCalledWith('details');
  });

  it('keeps the summary fixed and puts only the step list in a scrollable region', () => {
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={{ done: 2, open: 4 }}
        current="income"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
      />,
    );

    const summary = container.querySelector('.ledger-panel__summary') as HTMLElement;
    const scroll = container.querySelector('.ledger-panel__scroll') as HTMLElement;
    expect(summary.querySelector('.ledger-panel__ring')).toBeTruthy();
    expect(scroll.querySelector('.ledger-panel__list')).toBeTruthy();
    expect(scroll.tabIndex).toBe(0);
    expect(screen.getByText('Scroll steps')).toBeTruthy();
  });

  it('uses one status marker per main step and distinct subsection markers', () => {
    // Professional opens Business and locks Salary, so the income card naturally has one section
    // of each marker once the first three are set here.
    const professional = journeyPlan(
      {
        ...emptySession(),
        facts: {
          business: false,
          professional: true,
          salary: false,
          house: 1,
          shares: true,
          carriedLoss: true,
          stops: [],
        },
      },
      'start',
      null,
    );
    const sectionPoints = professional.points.map((point) =>
      point.id === 'income'
        ? {
            ...point,
            sections: point.sections.map((section, index) => ({
              ...section,
              state: (['done', 'open', 'locked'] as const)[index] ?? ('open' as const),
            })),
          }
        : point,
    );
    const { container } = render(
      <LedgerPanel
        points={sectionPoints}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="income"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('.ledger-panel__status')).toHaveLength(8);
    expect(container.querySelectorAll('.ledger-panel__icon')).toHaveLength(0);
    expect(container.querySelectorAll('.ledger-panel__section-icon')).toHaveLength(0);
    const incomeCard = container.querySelector('[data-point="income"]') as HTMLElement;
    expect(incomeCard.querySelectorAll('.ledger-panel__section-tick')).toHaveLength(1);
    expect(incomeCard.querySelectorAll('.ledger-panel__section-open').length).toBeGreaterThan(0);
    expect(incomeCard.querySelectorAll('.ledger-panel__section-lock')).toHaveLength(1);
  });

  it('keeps unlocked subsections available behind the section arrow', () => {
    const onSelectSection = vi.fn();
    const sectionPoints = points.map((point) =>
      point.id === 'income'
        ? {
            ...point,
            sections: point.sections.map((section, index) => ({
              ...section,
              state: (['done', 'open', 'locked'] as const)[index] ?? section.state,
            })),
          }
        : point,
    );
    const { container } = render(
      <LedgerPanel
        points={sectionPoints}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="start"
        currentSectionId={null}
        onSelect={vi.fn()}
        onLocked={vi.fn()}
        onSelectSection={onSelectSection}
      />,
    );

    const income = container.querySelector('[data-point="income"]') as HTMLElement;
    const salary = income.querySelector('[data-ledger-section="salary"]') as HTMLElement;
    const sections = income.querySelector('.ledger-panel__sections') as HTMLElement;
    expect(sections.hasAttribute('hidden')).toBe(true);
    fireEvent.click(income.querySelector('.ledger-panel__fold') as HTMLButtonElement);
    expect(sections.hasAttribute('hidden')).toBe(false);
    fireEvent.click(salary.querySelector('button') as HTMLButtonElement);
    expect(onSelectSection).toHaveBeenCalledWith('salary');
    expect(income.querySelector('.ledger-panel__section[data-state="locked"] button')).toBeNull();
    expect(container.querySelector('[data-point="deductions"] .ledger-panel__sections')).toBeTruthy();
  });

  it('opens the section list on a section page so the current link is visible', () => {
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="income"
        currentSectionId="salary"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
        onSelectSection={vi.fn()}
      />,
    );

    const income = container.querySelector('[data-point="income"]') as HTMLElement;
    expect(income.querySelector('.ledger-panel__sections')?.hasAttribute('hidden')).toBe(false);
    expect(
      income.querySelector('[data-ledger-section="salary"]')?.getAttribute('data-current'),
    ).toBe('yes');
  });

  it('marks the current step with a dot and keeps locked steps quiet', () => {
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="about"
        onSelect={vi.fn()}
        onLocked={vi.fn()}
      />,
    );

    const current = container.querySelector('[aria-current="step"]') as HTMLElement;
    expect(current.querySelector('.ledger-panel__dot')).toBeTruthy();

    const locked = container.querySelector(
      '.ledger-panel__point[data-state="locked"]',
    ) as HTMLElement;
    expect(locked.querySelector('.ledger-panel__lock')).toBeTruthy();
    expect(locked.querySelector('.ledger-panel__why')).toBeNull();
  });

  it('selects a visited point and explains a locked one', () => {
    const onSelect = vi.fn();
    const onLocked = vi.fn();
    const { container } = render(
      <LedgerPanel
        points={points}
        chapters={journeyData.chapters}
        readiness={plan.readiness}
        current="income"
        onSelect={onSelect}
        onLocked={onLocked}
      />,
    );

    const first = container.querySelector('.ledger-panel__point') as HTMLElement;
    fireEvent.click(first.querySelector('button') as HTMLButtonElement);
    expect(onSelect).toHaveBeenCalledWith('start');

    const locked = container.querySelector(
      '.ledger-panel__point[data-state="locked"]',
    ) as HTMLElement;
    fireEvent.click(locked.querySelector('button') as HTMLButtonElement);
    expect(onLocked).toHaveBeenCalledWith(locked.getAttribute('data-point'));
  });
});
