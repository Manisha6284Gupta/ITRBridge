// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JourneyLine } from '../../../src/ui/components/JourneyLine';

afterEach(cleanup);

const points = [
  { id: 'start', labelKey: 'journey.point.start', state: 'done', chapter: 'you' },
  { id: 'about', labelKey: 'journey.point.about', state: 'active', chapter: 'you' },
  { id: 'income', labelKey: 'journey.point.income', state: 'todo', chapter: 'income' },
  { id: 'deductions', labelKey: 'journey.point.deductions', state: 'todo', chapter: 'deductions' },
  { id: 'tax', labelKey: 'journey.point.tax', state: 'locked', chapter: 'summary', reasonKey: 'journey.locked.result' },
  { id: 'regime', labelKey: 'journey.point.regime', state: 'locked', chapter: 'summary', reasonKey: 'journey.locked.result' },
  { id: 'fix', labelKey: 'journey.point.fix', state: 'locked', chapter: 'summary', reasonKey: 'journey.locked.result' },
  { id: 'file', labelKey: 'journey.point.file', state: 'locked', chapter: 'summary', reasonKey: 'journey.locked.result' },
] as const;

describe('JourneyLine — the portal rail', () => {
  it('shows the chapters and 8 points with states', () => {
    render(
      <JourneyLine
        chapters={[{ id: 'you', labelKey: 'journey.chapter.you' }]}
        points={[...points]}
        current="about"
        readiness={{ done: 1, open: 2 }}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText(/1 of 2/i)).toBeTruthy();
    expect(screen.getByText(/^you$/i)).toBeTruthy();
  });

  it('ticks a finished point and counts only the part being worked on', () => {
    const withProgress = points.map((point) =>
      point.id === 'start'
        ? { ...point, progress: { done: 1, open: 1 } }
        : point.id === 'about'
          ? { ...point, progress: { done: 1, open: 3 } }
          : point.id === 'income'
            ? { ...point, progress: { done: 0, open: 2 } }
            : point,
    );
    const { container } = render(
      <JourneyLine points={withProgress} current="about" onSelect={vi.fn()} />,
    );

    expect(container.querySelector('.journey-rail__tick')).toBeTruthy();
    expect(screen.getByText('1/3')).toBeTruthy();
    // A part nobody has started does not shout a zero count.
    expect(screen.queryByText('0/2')).toBeNull();
    expect(
      container.querySelector('.journey-rail__point[aria-current="step"]')?.textContent,
    ).toContain('About you');
  });

  it('lets a visited point be selected and explains a locked one', () => {
    const onSelect = vi.fn();
    const onLocked = vi.fn();
    render(
      <JourneyLine
        chapters={[{ id: 'you', labelKey: 'journey.chapter.you' }]}
        points={[...points]}
        current="about"
        readiness={{ done: 1, open: 2 }}
        onSelect={onSelect}
        onLocked={onLocked}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /start/i }));
    expect(onSelect).toHaveBeenCalledWith('start');
    fireEvent.click(screen.getByRole('button', { name: /your tax/i }));
    expect(onLocked).toHaveBeenCalledWith('tax');
  });
});
