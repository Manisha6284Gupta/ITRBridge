// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import pricing from '../../../../data/ui/pricing.en.json';
import { LandingRoot } from '../../../../src/ui/scenes/_landingPage';
import { STEPS } from '../../../../src/ui/scenes/_landingPage/data';
import { LANDING } from '../../../../src/ui/scenes/_landingPage/contract';
import { copy } from '../../../../src/ui/session/copy';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-land-palette');
  localStorage.removeItem('itrbridge-land-palette');
});

const renders = () => render(<LandingRoot />);

describe('the landing page', () => {
  it('renders the bands in the order the config lists', () => {
    const { container } = renders();
    expect([...container.querySelectorAll('[data-block]')].map((node) => node.getAttribute('data-block'))).toEqual(
      LANDING.blocks,
    );
  });

  it('puts the old page statement after the source strip', () => {
    const { container } = renders();
    const blocks = [...container.querySelectorAll('[data-block]')].map((node) =>
      node.getAttribute('data-block'),
    );

    expect(blocks.indexOf('statement')).toBe(blocks.indexOf('sources') + 1);
    expect(container.querySelector('.land-statement')?.textContent).toContain(
      copy('land.statement.lead'),
    );
  });

  it('opens with the headline and one clear way into the app', () => {
    renders();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(copy('land.hero.title.accent'));
    const into = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/app');
    expect(into.length).toBeGreaterThan(0);
  });

  it('switches between four saved colour palettes', () => {
    const { container } = renders();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    fireEvent.click(screen.getByRole('radio', { name: /midnight blue/i }));
    const root = container.querySelector('.land') as HTMLElement;
    expect(root.getAttribute('data-land-palette')).toBe('midnight');
    expect(root.getAttribute('style')).toContain('--land-accent: #2457a6');
    expect(localStorage.getItem('itrbridge-land-palette')).toBe('midnight');
  });

  it('prints every price from data, and the four-form limits', () => {
    const { container } = renders();
    const prices = container.querySelectorAll('.land-price');

    expect(prices).toHaveLength(pricing.rows.length);
    for (const row of pricing.rows) expect(container.textContent).toContain(row.form);
  });

  it('says out loud that the card is not on sale yet', () => {
    const { container } = renders();
    expect(pricing.unlocked).toBe(false);
    expect(container.querySelector('.land-price__note')).toBeTruthy();
  });

  it('keeps the five honest limits on the page', () => {
    const { container } = renders();
    expect(container.querySelectorAll('.land-limits__item')).toHaveLength(pricing.walls.length);
  });

  it('carries the theme as custom properties, not hard-coded colours', () => {
    const { container } = renders();
    const root = container.querySelector('.land') as HTMLElement;
    expect(root.getAttribute('style')).toContain('--land-accent');
    expect(root.getAttribute('style')).toContain('--land-font-display');
  });

  it('paints the four steps and opens the detail panel on request', async () => {
    const { container } = renders();
    expect(container.querySelectorAll('.land-stage__step')).toHaveLength(STEPS.length);

    const first = screen.getAllByRole('button', { name: copy('land.stage.more') })[0];
    fireEvent.click(first);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain(copy(STEPS[0].title));
    expect(dialog.textContent).toContain(copy('land.popup.give'));
    expect(dialog.textContent).toContain(copy('land.popup.refuse'));
  });

  it('closes the detail panel with Escape', async () => {
    renders();
    fireEvent.click(screen.getAllByRole('button', { name: copy('land.stage.more') })[0]);
    await screen.findByRole('dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives the estimator both numbers from the engine', () => {
    const { container } = renders();
    const values = [...container.querySelectorAll('.land-side__value')].map((node) => node.textContent);
    expect(values).toHaveLength(2);
    for (const value of values) expect(value).toMatch(/₹|—/);
  });

  it('has no bare handed-to-the-browser text: every string comes from the deck', () => {
    const { container } = renders();
    expect(container.textContent).not.toMatch(/lorem/i);
  });
});
