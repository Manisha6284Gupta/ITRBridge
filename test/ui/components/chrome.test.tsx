// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DynamicIsland } from '../../../src/ui/components/DynamicIsland';
import { JourneyLine } from '../../../src/ui/components/JourneyLine';
import { LedgerRow } from '../../../src/ui/components/LedgerRow';
import { SealButton } from '../../../src/ui/components/SealButton';
import { ThemeToggle } from '../../../src/ui/components/ThemeToggle';
import type { CopyKey } from '../../../src/ui/session/copy.types';
import type { ReviewRow } from '../../../src/ui/session/vm';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
});

const stops: { id: string; labelKey: CopyKey }[] = [
  { id: 'dropHero', labelKey: 'app.name' },
  { id: 'docGuides', labelKey: 'action.back' },
  { id: 'extraction', labelKey: 'action.continue' },
];

describe('JourneyLine', () => {
  it('marks the current stop and only the current stop', () => {
    render(<JourneyLine stops={stops} current="docGuides" />);

    const current = document.querySelectorAll('[aria-current="step"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain('Back');

    const states = [...document.querySelectorAll('[data-state]')].map((node) =>
      node.getAttribute('data-state'),
    );
    expect(states).toEqual(['done', 'current', 'todo']);
  });

  it('renders every stop label', () => {
    render(<JourneyLine stops={stops} current="dropHero" />);

    expect(screen.getByText('ITRBridge')).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expect(screen.getByText('Continue')).toBeTruthy();
  });

  it('gives the journey a text equivalent with its position', () => {
    render(<JourneyLine stops={stops} current="docGuides" />);

    const label = screen.getByRole('list').getAttribute('aria-label');
    expect(label).toContain('Steps');
    expect(label).toContain('2 / 3');
  });
});

describe('DynamicIsland', () => {
  it("shows the chosen side's figure, labelled as an estimate", () => {
    render(<DynamicIsland regime="new" taxPaise={12345600} />);

    expect(screen.getByText('₹1,23,456')).toBeTruthy();
    expect(screen.getAllByText(/estimate/i).length).toBeGreaterThan(0);
    expect(document.querySelector('[data-regime="new"]')).toBeTruthy();
  });

  it('never presents the figure as final', () => {
    render(<DynamicIsland regime="old" taxPaise={100} />);

    expect(document.body.textContent).not.toMatch(/final/i);
  });

  it('names the assessment year it belongs to', () => {
    render(<DynamicIsland regime="new" taxPaise={12345600} />);

    expect(screen.getByText('AY 2026-27')).toBeTruthy();
  });

  it('rolls the figure when the tax changes, and not before', () => {
    const { container, rerender } = render(<DynamicIsland regime="new" taxPaise={100} />);
    const first = container.querySelector('.dynamic-island__figure');

    rerender(<DynamicIsland regime="new" taxPaise={100} />);
    expect(container.querySelector('.dynamic-island__figure')).toBe(first);

    rerender(<DynamicIsland regime="new" taxPaise={200} />);
    expect(container.querySelector('.dynamic-island__figure')).not.toBe(first);
  });
});

describe('SealButton', () => {
  it('seals once per press', () => {
    const seal = vi.fn();
    render(<SealButton sealed={false} onSeal={seal} />);

    fireEvent.click(screen.getByRole('button'));

    expect(seal).toHaveBeenCalledTimes(1);
  });

  it('does not double-fire from a pointer press alone', () => {
    const seal = vi.fn();
    render(<SealButton sealed={false} onSeal={seal} />);

    fireEvent.pointerDown(screen.getByRole('button'));
    fireEvent.pointerUp(screen.getByRole('button'));

    expect(seal).not.toHaveBeenCalled();
  });

  it('cannot seal a row twice', () => {
    const seal = vi.fn();
    render(<SealButton sealed onSeal={seal} />);
    const button = screen.getByRole('button') as HTMLButtonElement;

    fireEvent.click(button);

    expect(button.disabled).toBe(true);
    expect(seal).not.toHaveBeenCalled();
  });

  it('exposes whether it is pressed', () => {
    const { rerender } = render(<SealButton sealed={false} onSeal={vi.fn()} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');

    rerender(<SealButton sealed onSeal={vi.fn()} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  it('carries a ring that can expand from the press', () => {
    const { container } = render(<SealButton sealed={false} onSeal={vi.fn()} />);
    const ring = container.querySelector('[data-seal-ring]');

    expect(ring?.getAttribute('aria-hidden')).toBe('true');
  });

  it('drops the ring when the device asks for less motion', () => {
    const { container } = render(<SealButton sealed={false} onSeal={vi.fn()} reduced />);

    expect(container.querySelector('[data-seal-ring]')).toBeNull();
  });

  it('still seals exactly once with motion attached', () => {
    const seal = vi.fn();
    render(<SealButton sealed={false} onSeal={seal} />);

    fireEvent.click(screen.getByRole('button'));

    expect(seal).toHaveBeenCalledTimes(1);
  });
});

describe('LedgerRow', () => {
  const row = (state: ReviewRow['state']): ReviewRow => ({
    id: 'salary.basic',
    labelKey: 'action.seal',
    paise: 12345600,
    source: 'form16',
    state,
  });

  it('renders a row in each of the three states', () => {
    const { container } = render(
      <>
        <LedgerRow row={row('sealed')} />
        <LedgerRow row={row('unsealed')} />
        <LedgerRow row={row('ask')} />
      </>,
    );

    expect(container.querySelector('[data-state="sealed"]')).toBeTruthy();
    expect(container.querySelector('[data-state="unsealed"]')).toBeTruthy();
    expect(container.querySelector('[data-state="ask"]')).toBeTruthy();
  });

  it('shows the amount and its source tag', () => {
    const { container } = render(<LedgerRow row={row('sealed')} />);

    expect(screen.getByText('₹1,23,456')).toBeTruthy();
    expect(container.textContent).toContain('Form 16');
  });

  it('shows both dates on a row that is a pair of dates', () => {
    const { container } = render(
      <LedgerRow
        row={{ ...row('sealed'), dates: { acquired: '2023-05-01', transferred: '2025-11-20' } }}
      />,
    );

    expect([...container.querySelectorAll('time')].map((node) => node.getAttribute('datetime'))).toEqual(
      ['2023-05-01', '2025-11-20'],
    );
  });

  it('renders free text instead of an amount when the row has no paise', () => {
    const textRow: ReviewRow = {
      id: 'address',
      labelKey: 'app.tagline',
      text: '12 Kothrud, Pune',
      state: 'ask',
    };

    render(<LedgerRow row={textRow} />);

    expect(screen.getByText('12 Kothrud, Pune')).toBeTruthy();
  });

  it('renders the why-receipt only when the row carries a ref', () => {
    const withWhy: ReviewRow = {
      ...row('unsealed'),
      explanation: {
        ruleId: 'tdsCredit',
        inputs: [{ key: 'tds', valuePaise: 12345600, source: 'form16' }],
      },
    };
    const { container } = render(
      <>
        <LedgerRow row={withWhy} />
        <LedgerRow row={row('unsealed')} />
      </>,
    );

    expect(container.querySelectorAll('.why-receipt')).toHaveLength(1);
  });

  it('shows the D1 caveat on a row that carries only a flag', () => {
    const { container } = render(
      <LedgerRow row={{ ...row('unsealed'), flags: ['fee234i_unaudited'] }} />,
    );

    expect(container.querySelectorAll('.why-flags__line')).toHaveLength(1);
    expect(container.textContent).toMatch(/234-I/);
  });

  it('rewrites the figure only when its own value moves', () => {
    const amount = row('sealed');
    const { container, rerender } = render(<LedgerRow row={amount} />);
    const first = container.querySelector('.ledger-row__value');

    rerender(<LedgerRow row={{ ...amount, state: 'unsealed' }} />);
    expect(container.querySelector('.ledger-row__value')).toBe(first);

    rerender(<LedgerRow row={{ ...amount, paise: 250 }} />);
    expect(container.querySelector('.ledger-row__value')).not.toBe(first);
  });

  it('leaves the figure unbound when the device asks for less motion', () => {
    const { container } = render(<LedgerRow row={row('sealed')} reduced />);

    expect(container.querySelector('.ledger-row__value')?.hasAttribute('style')).toBe(false);
  });
});

describe('ThemeToggle', () => {
  // A two-state setting is a switch, not a button: screen readers announce on/off with it.
  it('flips the document theme and remembers the choice', () => {
    document.documentElement.dataset.theme = 'light';
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole('switch'));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('itrbridge.theme')).toBe('dark');

    fireEvent.click(screen.getByRole('switch'));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('itrbridge.theme')).toBe('light');
  });

  it('names the theme it will switch to', () => {
    document.documentElement.dataset.theme = 'light';
    render(<ThemeToggle />);

    expect(screen.getByRole('switch').getAttribute('aria-label')).toMatch(/dark/i);
  });

  it('shows a sun or moon icon instead of a loose text glyph', () => {
    document.documentElement.dataset.theme = 'light';
    const { container } = render(<ThemeToggle />);
    const toggle = screen.getByRole('switch');

    expect(toggle.textContent).toBe('');
    expect(container.querySelector('.theme-toggle__icon svg')).toBeTruthy();
    expect(toggle.getAttribute('title')).toMatch(/dark/i);

    fireEvent.click(toggle);

    expect(toggle.getAttribute('title')).toMatch(/light/i);
  });

  it('reports its state, not only its label', () => {
    document.documentElement.dataset.theme = 'light';
    render(<ThemeToggle />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });

  it('starts from the document theme when one is already set', () => {
    document.documentElement.dataset.theme = 'dark';
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole('switch'));

    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('renders without a document, so the server can render the landing', async () => {
    const { renderToString } = await import('react-dom/server');
    expect(() => renderToString(<ThemeToggle />)).not.toThrow();
  });

  it('renders the light side for the server, so hydration can match it', async () => {
    // `/` is server-rendered without a document, so its toggle is always the light side.
    // Reading the document theme during the first client render made that render disagree
    // with the server markup and React threw hydration errors; the client adopts the
    // document theme once mounted instead (covered by the click tests above).
    document.documentElement.dataset.theme = 'dark';
    const { renderToString } = await import('react-dom/server');

    expect(renderToString(<ThemeToggle />)).toMatch(/switch to dark/i);
  });
});
