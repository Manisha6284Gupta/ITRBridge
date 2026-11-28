// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/ui/scenes/_runner';
import { clearSession } from '../../../src/ui/session/store';

// The full runner writes several IndexedDB records; five seconds is too short under parallel load.
vi.setConfig({ testTimeout: 15000 });

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await clearSession();
});

/** The facts screen sits after either door; it has its own tests and is only a step here. */
const pastFacts = async (): Promise<void> => {
  await waitFor(() =>
    expect(document.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
  );
  await waitFor(() => expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy(), { timeout: 10000 });
  fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
  await waitFor(() => expect(document.querySelector('[data-fact="business"]')).toBeTruthy());
  const answer = (field: string, name: RegExp): void => {
    fireEvent.click(within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }));
  };
  answer('business', /^no$/i);
  answer('professional', /^no$/i);
  answer('house', /^none$/i);
  answer('shares', /^no$/i);
  answer('carriedLoss', /^no$/i);
  await waitFor(() => {
    const save = document.querySelector('.about-group__actions .section__next') as HTMLButtonElement | null;
    expect(save?.disabled).toBe(false);
  });
  fireEvent.click(document.querySelector('.about-group__actions .section__next') as HTMLButtonElement);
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
    await waitFor(() =>
      expect(document.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /open questions/i })).toBeTruthy(), { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: /open questions/i }));
    await waitFor(() => expect(document.querySelector('[data-fact="house"]')).toBeTruthy());
    const answer = (field: string, name: RegExp): void => {
      fireEvent.click(within(document.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', { name }));
    };
    answer('house', /more than two/i);
    answer('business', /^no$/i);
    answer('professional', /^no$/i);
    answer('shares', /^no$/i);
    answer('carriedLoss', /^no$/i);
    await waitFor(() => {
      const save = document.querySelector('.about-group__actions .section__next') as HTMLButtonElement | null;
      expect(save?.disabled).toBe(false);
    });
    fireEvent.click(document.querySelector('.about-group__actions .section__next') as HTMLButtonElement);

    // `hpCount` is read from `answers.houseProperties`; the facts count must land there, or the
    // question on the facts screen is decoration and two numbers could disagree.
    await waitFor(async () => {
      const { getSession } = await import('../../../src/ui/session/store');
      expect(getSession().answers.houseProperties).toBe(3);
    });
  });
});
