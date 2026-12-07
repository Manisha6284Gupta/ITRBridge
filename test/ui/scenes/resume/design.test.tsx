// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Resume, summarise } from '../../../../src/ui/scenes/resume';
import type { ResumeProps } from '../../../../src/ui/scenes/resume/contract';
import { emptySession } from '../../../../src/ui/session/store';

afterEach(cleanup);

const saved = summarise({
  ...emptySession(),
  answers: { firstName: 'Ravi', pan: 'ABCPE1234F' },
})!;

const props: ResumeProps = {
  saved,
  readiness: { done: 1, open: 4 },
  rows: [
    { labelKey: 'journey.point.start', state: 'done' },
    { labelKey: 'journey.point.about', state: 'active' },
    { labelKey: 'journey.point.income', state: 'locked' },
    { labelKey: 'journey.point.tax', state: 'todo' },
  ],
  onContinue: vi.fn(),
  onStartNew: vi.fn(),
};

describe('resume — the two-column return layout', () => {
  it('shows the bold hero title and the answer count line', () => {
    render(<Resume {...props} />);
    expect(screen.getByRole('heading', { level: 1, name: /continue where you left off/i })).toBeTruthy();
    expect(screen.getByText(/questions are answered/i)).toBeTruthy();
  });

  it('shows the progress label with the shared ready count and locked note', () => {
    render(<Resume {...props} />);
    expect(screen.getByText(/1 of 4 ready/i)).toBeTruthy();
    expect(screen.getByText('Locked steps are not counted.')).toBeTruthy();
  });

  it('renders a primary card, aContinue CTA and the new-return link', () => {
    render(<Resume {...props} />);
    expect(screen.getByRole('button', { name: /resume filing/i })).toBeTruthy();
    expect(screen.getByText(/start over/i)).toBeTruthy();
  });

  it('lists the saved return summary with per-step status', () => {
    const { container } = render(<Resume {...props} />);
    const rows = container.querySelectorAll('.resume__row');
    expect(rows[0]?.textContent).toMatch(/✓ complete/i);
    expect(screen.getByText(/in progress/i)).toBeTruthy();
    expect(screen.getAllByText(/locked/i).length).toBeGreaterThan(0);
  });

  it('shows the local-storage timestamp note', () => {
    render(<Resume {...props} />);
    expect(screen.getByText(/last saved: just now/i)).toBeTruthy();
  });

  it('falls back to a simpler card when the plan is not given', () => {
    render(<Resume saved={saved} onContinue={vi.fn()} onStartNew={vi.fn()} />);
    expect(screen.getByRole('button', { name: /resume filing/i })).toBeTruthy();
  });
});
