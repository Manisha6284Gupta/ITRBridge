// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/ui/scenes/_runner';
import { clearSession } from '../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await clearSession();
});

/** The facts screen sits after either door; it has its own tests and is only a step here. */
const pastFacts = async (): Promise<void> => {
  await waitFor(() => expect(document.querySelector('[data-fact="business"]')).toBeTruthy());
  const card = (field: string): HTMLElement =>
    document.querySelector(`[data-fact="${field}"]`) as HTMLElement;
  fireEvent.click(within(card('business')).getByRole('button', { name: /^no$/i }));
  fireEvent.click(within(card('professional')).getByRole('button', { name: /^no$/i }));
  fireEvent.click(within(card('house')).getByRole('button', { name: /^none$/i }));
  fireEvent.click(within(card('shares')).getByRole('button', { name: /^no$/i }));
  fireEvent.click(within(card('carriedLoss')).getByRole('button', { name: /^no$/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^continue$/i })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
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
    expect(container.querySelector('.section')).toBeTruthy();
  });

  it('the facts answer reaches the count the engine reads', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /fill step by step/i }));
    await waitFor(() => expect(document.querySelector('[data-fact="house"]')).toBeTruthy());
    const card = (field: string): HTMLElement =>
      document.querySelector(`[data-fact="${field}"]`) as HTMLElement;

    fireEvent.click(within(card('house')).getByRole('button', { name: /more than two/i }));
    fireEvent.click(within(card('business')).getByRole('button', { name: /^no$/i }));
    fireEvent.click(within(card('professional')).getByRole('button', { name: /^no$/i }));
    fireEvent.click(within(card('shares')).getByRole('button', { name: /^no$/i }));
    fireEvent.click(within(card('carriedLoss')).getByRole('button', { name: /^no$/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^continue$/i })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));

    // `hpCount` is read from `answers.houseProperties`; the facts count must land there, or the
    // question on the facts screen is decoration and two numbers could disagree.
    await waitFor(async () => {
      const { getSession } = await import('../../../src/ui/session/store');
      expect(getSession().answers.houseProperties).toBe(3);
    });
  });
});
