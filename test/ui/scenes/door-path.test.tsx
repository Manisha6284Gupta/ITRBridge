// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/ui/scenes/_runner';
import { clearSession } from '../../../src/ui/session/store';

// The full runner writes several IndexedDB records; five seconds is too short under parallel load.
vi.setConfig({ testTimeout: 30000 });

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await clearSession();
});

/** The facts screen sits after either door; it has its own tests and is only a step here. */
const saveQuestions = async (): Promise<void> => {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const save = document.querySelector('.about-group__actions .section__next') as HTMLButtonElement | null;
    if (save !== null) {
      await waitFor(() => expect(save.disabled).toBe(false));
      fireEvent.click(save);
      return;
    }
    const reopen = screen.queryByRole('button', { name: /open questions/i });
    if (reopen === null) throw new Error('the questions group was not open');
    fireEvent.click(reopen);
    await waitFor(
      () => expect(document.querySelector('.about-group__actions .section__next')).toBeTruthy(),
      { timeout: 10000 },
    );
  }
  throw new Error('the questions group closed twice');
};

const openQuestions = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const open = screen.queryByRole('button', { name: /open questions/i });
    if (open !== null) fireEvent.click(open);
    await waitFor(
      () => expect(document.querySelector('[data-fact="income"]')).toBeTruthy(),
      { timeout: 2000 },
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    if (document.querySelector('[data-fact="income"]') !== null) return;
  }
  throw new Error('the questions group closed repeatedly');
};

const pastFacts = async (): Promise<void> => {
  await openQuestions();
  const answer = (field: string, name: RegExp): void => {
    fireEvent.click(within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }));
  };
  fireEvent.click(
    within(document.querySelector('[data-fact="income"]') as HTMLElement).getByRole('radio', {
      name: /no source of income/i,
    }),
  );
  answer('house', /^none$/i);
  answer('shares', /^no$/i);
  answer('carriedLoss', /^no$/i);
  await saveQuestions();
  await waitFor(() => expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy(), { timeout: 10000 });
};

describe('where the empty-handed answer lands', () => {
  it('from the start screen with no record', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(container.querySelector('.about-overview')).toBeTruthy();
  });

  it('the facts answer reaches the count the engine reads', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await openQuestions();
    const answer = (field: string, name: RegExp): void => {
      fireEvent.click(within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }));
    };
    answer('house', /more than two/i);
    fireEvent.click(
      within(document.querySelector('[data-fact="house"]') as HTMLElement).getByRole('button', {
        name: /use this number/i,
      }),
    );
    fireEvent.click(
      within(document.querySelector('[data-fact="income"]') as HTMLElement).getByRole('radio', {
        name: /no source of income/i,
      }),
    );
    answer('shares', /^no$/i);
    answer('carriedLoss', /^no$/i);
    await saveQuestions();

    // `hpCount` is read from `answers.houseProperties`; the facts count must land there, or the
    // question on the facts screen is decoration and two numbers could disagree.
    await waitFor(async () => {
      const { getSession } = await import('../../../src/ui/session/store');
      expect(getSession().answers.houseProperties).toBe(3);
    });
  });
});
