// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import raw from '../../../data/ui/pricing.en.json';
import { LandingRoot } from '../../../src/ui/scenes/_landing';
import { copy } from '../../../src/ui/session/copy';
import type { CopyKey } from '../../../src/ui/session/copy.types';
import { formatRupees } from '../../../src/ui/components/MoneyFig/format';

const PRICING = raw as unknown as {
  unlocked: boolean;
  rows: Array<{ form: string; pricePaise: number; whyKey: CopyKey }>;
  rules: CopyKey[];
  walls: CopyKey[];
};

afterEach(cleanup);

const renders = () => render(<LandingRoot />);

describe('landing — the hero', () => {
  it('carries the one-liner and the zero-bytes badge', () => {
    const { container } = renders();

    expect(screen.getByText(copy('landing.oneliner'))).toBeTruthy();
    expect(container.querySelector('[data-badge="zero-bytes"]')?.textContent).toBe(
      copy('landing.badge'),
    );
  });

  it('points its door at the app', () => {
    const { getAllByRole } = renders();
    const doors = getAllByRole('link').filter((link) => link.getAttribute('href') === '/app');

    expect(doors.length).toBeGreaterThan(0);
    expect(doors[0].textContent).toBe(copy('landing.cta'));
  });
});

describe('landing — the price card', () => {
  it('prints all four prices from the data, not from prose', () => {
    const { container } = renders();
    const card = container.querySelector('[data-price-card]') as HTMLElement;

    expect(PRICING.rows).toHaveLength(4);
    for (const row of PRICING.rows) {
      expect(card.textContent).toContain(row.form);
      expect(card.textContent).toContain(formatRupees(row.pricePaise));
    }
  });

  it('prints all six card rules', () => {
    const { container } = renders();
    const card = container.querySelector('[data-price-card]') as HTMLElement;

    expect(PRICING.rules).toHaveLength(6);
    for (const rule of PRICING.rules) expect(card.textContent).toContain(copy(rule));
  });

  it('says out loud that the card is not for sale yet', () => {
    const { container } = renders();

    expect(raw.unlocked).toBe(false);
    expect(container.querySelector('[data-price-card]')?.getAttribute('data-for-sale')).toBe('no');
    expect(screen.getByText(copy('landing.price.notForSale'))).toBeTruthy();
  });

  it('drops the notice only when the founder unlocks the card', () => {
    const { container } = render(<LandingRoot pricing={{ ...PRICING, unlocked: true }} />);

    expect(container.querySelector('[data-price-card]')?.getAttribute('data-for-sale')).toBe('yes');
    expect(screen.queryByText(copy('landing.price.notForSale'))).toBeNull();
  });
});

describe('landing — the honest walls', () => {
  it('prints every wall, unclickable and unqualified', () => {
    const { container } = renders();
    const walls = container.querySelector('[data-walls]') as HTMLElement;

    expect(PRICING.walls).toHaveLength(5);
    for (const wall of PRICING.walls) expect(walls.textContent).toContain(copy(wall));
  });

  it('shows no rupee figure outside the price card — the trailer invents nothing', () => {
    const { container } = renders();
    const figures = PRICING.rows.map((row) => formatRupees(row.pricePaise));
    const card = container.querySelector('[data-price-card]') as HTMLElement;
    const body = container.textContent ?? '';

    for (const figure of figures) {
      expect(body.split(figure).length - 1).toBe((card.textContent ?? '').split(figure).length - 1);
    }

    const walls = container.querySelector('[data-walls]')?.textContent ?? '';
    const trailer = container.querySelector('main')?.textContent ?? '';
    expect(`${trailer} ${walls}`).not.toMatch(/₹\s?\d/);
  });
});

describe('landing — the trailer', () => {
  it('runs the six scenes in order, starting at the hero and ending at the door', () => {
    const { container } = renders();

    expect(
      [...container.querySelectorAll('[data-trailer-scene]')].map((node) =>
        node.getAttribute('data-trailer-scene'),
      ),
    ).toEqual(['hero', 'drop', 'assembly', 'fight', 'file', 'door']);
  });

  it('lets the regime fight claim no number', () => {
    const fight = renders().container.querySelector('[data-trailer-scene="fight"]');
    expect(fight?.textContent ?? '').not.toMatch(/[0-9]/);
  });

  it('keeps the trailer pinned for a device that allows motion', () => {
    const { container } = renders();
    expect(container.querySelector('.landing__trailer')?.getAttribute('data-pinned')).toBe('yes');
  });
});

describe('landing — the way into the app', () => {
  it('offers the theme toggle on the landing too', () => {
    renders();
    expect(screen.getByRole('button', { name: /switch to .* theme/i })).toBeTruthy();
  });

  it('points the hero at the price card instead of reprinting the prices', () => {
    const { container } = renders();
    const link = container.querySelector('a[href="#price"]');

    expect(link?.textContent).toBe(copy('landing.price.jump'));
    expect(container.querySelector('[data-price-card]')?.getAttribute('id')).toBe('price');
  });});

describe('landing — motion', () => {
  it('keeps no ambient node alive when the device asks for less motion', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;

    try {
      const { container } = render(<LandingRoot />);
      expect(container.querySelectorAll('[data-ambient]')).toHaveLength(0);
    } finally {
      window.matchMedia = original;
    }
  });

  it('paints ambient motion when the device allows it', () => {
    const { container } = render(<LandingRoot />);

    expect(container.querySelectorAll('[data-ambient]').length).toBeGreaterThan(0);
  });
});
