// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { format } from 'node:util';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingRoot } from '../../../../src/ui/scenes/_landingPage';

/**
 * `/` (and `/classic`) server-render `LandingRoot`, then hydrate it in the
 * visitor's browser. The server cannot know the visitor's theme, motion
 * preference or saved palette, so the first client render must draw the
 * server's defaults and only then adopt the visitor's settings — otherwise
 * React throws hydration errors (#418/#423) in the console.
 * Each test renders the server HTML with neutral settings, then hydrates
 * it with one visitor setting switched on.
 */
function setVisitor(dark: boolean, reduced: boolean, palette: string | null): void {
  const root = document.documentElement;
  if (dark) root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');
  if (palette) {
    root.setAttribute('data-land-palette', palette);
    localStorage.setItem('itrbridge-land-palette', palette);
  } else {
    root.removeAttribute('data-land-palette');
    localStorage.removeItem('itrbridge-land-palette');
  }
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('dark') ? dark : reduced,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function serverHtml(): string {
  setVisitor(false, false, null);
  return renderToString(<LandingRoot />);
}

async function hydrateInVisitor(
  dark: boolean,
  reduced: boolean,
  palette: string | null,
): Promise<{ container: HTMLDivElement; root: Root; consoleErrors: string[]; recoverable: string[] }> {
  const html = serverHtml();
  setVisitor(dark, reduced, palette);
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  const consoleErrors: string[] = [];
  const recoverable: string[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    consoleErrors.push(format(...(args as [unknown, ...unknown[]])));
  });
  let root!: Root;
  try {
    await act(async () => {
      root = hydrateRoot(container, <LandingRoot />, {
        onRecoverableError: (error) => recoverable.push(String(error)),
      });
    });
  } finally {
    spy.mockRestore();
  }
  return { container, root, consoleErrors, recoverable };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-land-palette');
  localStorage.removeItem('itrbridge-land-palette');
  document.body.innerHTML = '';
});

describe('landing hydration', () => {
  // Palette first: its mismatch is attribute-only, which React warns about once per
  // module-load — running it after a structural mismatch would mask that warning.
  it('hydrates cleanly for a visitor with a saved colour palette, then adopts it', async () => {
    const { container, root, consoleErrors, recoverable } = await hydrateInVisitor(false, false, 'midnight');

    expect(recoverable).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(container.querySelector('.land')?.getAttribute('data-land-palette')).toBe('midnight');
    expect(localStorage.getItem('itrbridge-land-palette')).toBe('midnight');

    await act(async () => root.unmount());
  });

  it('hydrates cleanly for a visitor whose stored theme is dark, then adopts it', async () => {
    const { container, root, consoleErrors, recoverable } = await hydrateInVisitor(true, false, null);

    expect(recoverable).toEqual([]);
    expect(consoleErrors).toEqual([]);
    // The settings are adopted after hydration, not lost with the server defaults.
    expect(container.querySelector('.theme-toggle')?.getAttribute('aria-label')).toMatch(/switch to light/i);

    await act(async () => root.unmount());
  });

  it('hydrates cleanly for a visitor who prefers reduced motion, then adopts it', async () => {
    const { container, root, consoleErrors, recoverable } = await hydrateInVisitor(false, true, null);

    expect(recoverable).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(container.querySelector('.land')?.getAttribute('data-motion')).toBe('reduced');
    expect(container.querySelector('.land-scroll-progress')).toBeNull();
    expect(container.querySelector('.land')?.getAttribute('data-reveal')).toBe('no');

    await act(async () => root.unmount());
  });

  it('hydrates cleanly when dark, reduced motion and a saved palette all apply', async () => {
    const { container, root, consoleErrors, recoverable } = await hydrateInVisitor(true, true, 'midnight');

    expect(recoverable).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(container.querySelector('.theme-toggle')?.getAttribute('aria-label')).toMatch(/switch to light/i);
    expect(container.querySelector('.land')?.getAttribute('data-motion')).toBe('reduced');
    expect(container.querySelector('.land')?.getAttribute('data-reveal')).toBe('no');
    expect(container.querySelector('.land')?.getAttribute('data-land-palette')).toBe('midnight');

    await act(async () => root.unmount());
  });
});
