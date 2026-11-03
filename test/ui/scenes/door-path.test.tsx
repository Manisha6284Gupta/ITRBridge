// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../../../src/ui/scenes/_runner';
import { clearSession, emptySession, saveSession } from '../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await clearSession();
});

describe('where the empty-handed answer lands', () => {
  it('from the start screen with no record', async () => {
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('start'),
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('questions'),
    );
    expect(emptySession().door).toBeNull();
  });

  it('from the dropzone with a record already present', async () => {
    await saveSession({ door: 'papers' });
    const { container } = render(<Runner run={vi.fn()} />);
    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('dropHero'),
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    await waitFor(() =>
      expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('questions'),
    );
  });
});
