// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/ui/scenes/_runner';
import { clearSession, saveSession } from '../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await clearSession();
});

/** The facts screen sits after either door; it has its own tests and is only a step here. */
const pastFacts = async (): Promise<void> => {
  await waitFor(() => expect(screen.getByLabelText(/business, freelance or professional/i)).toBeTruthy());
  fireEvent.change(screen.getByLabelText(/business, freelance or professional/i), {
    target: { value: 'no' },
  });
  fireEvent.change(screen.getByLabelText(/how many houses or flats/i), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText(/sell any shares or mutual funds/i), {
    target: { value: 'no' },
  });
  fireEvent.change(screen.getByLabelText(/loss carried forward/i), { target: { value: 'no' } });
  await waitFor(() => expect(screen.getByRole('button', { name: /continue/i })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
};

describe('where the empty-handed answer lands', () => {
  it('from the start screen with no record', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));
    await pastFacts();

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
    expect(container.querySelector('.section')).toBeTruthy();
  });

  it('from the dropzone with a record already present', async () => {
    await saveSession({ door: 'papers' });
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('dropHero'),
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('section'),
    );
  });

  it('the facts answer reaches the count the engine reads', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));
    await waitFor(() => expect(screen.getByLabelText(/how many houses/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/how many houses/i), { target: { value: 'more' } });
    fireEvent.change(screen.getByLabelText(/business, freelance or professional/i), {
      target: { value: 'no' },
    });
    fireEvent.change(screen.getByLabelText(/sell any shares or mutual funds/i), {
      target: { value: 'no' },
    });
    fireEvent.change(screen.getByLabelText(/loss carried forward/i), { target: { value: 'no' } });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /continue/i })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // `hpCount` is read from `answers.houseProperties`; the facts count must land there, or the
    // question on the facts screen is decoration and two numbers could disagree.
    await waitFor(async () => {
      const { getSession } = await import('../../../src/ui/session/store');
      expect(getSession().answers.houseProperties).toBe(3);
    });
  });
});
