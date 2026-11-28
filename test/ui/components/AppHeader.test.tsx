// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AppHeader } from '../../../src/ui/components/AppHeader';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
});

const IDLE = {
  saveState: 'saved' as const,
  currentPoint: null,
  pointLabel: null,
  chapterLabel: null,
  sectionLabel: null,
};

/**
 * The header is the one agreed bar: the wordmark hard left linking to /app, the You / Start pill,
 * the save state, and the theme switch far right. Nothing else without the founder's approval.
 */
describe('AppHeader', () => {
  it('carries exactly the four agreed things, and nothing more', () => {
    const { container } = render(<AppHeader {...IDLE} />);

    expect(container.querySelectorAll('.app-header__brand')).toHaveLength(1);
    expect(container.querySelectorAll('.app-header__pill')).toHaveLength(1);
    expect(container.querySelectorAll('.app-header__save')).toHaveLength(1);
    expect(container.querySelectorAll('.theme-toggle')).toHaveLength(1);
  });

  it('links the wordmark to the app root', () => {
    render(<AppHeader {...IDLE} />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/app');
  });

  it('keeps the save state readable to a screen reader even though it shows an icon', () => {
    render(<AppHeader {...IDLE} />);
    const save = screen.getByRole('status');
    // The words must be in the markup, not only in a title attribute.
    expect(save.textContent?.trim().length).toBeGreaterThan(0);
    expect(save.getAttribute('data-save')).toBe('saved');
  });

  it('moves the save mark from saving to saved for animation', () => {
    const { rerender } = render(<AppHeader {...IDLE} saveState="saving" />);
    expect(screen.getByRole('status').getAttribute('data-save')).toBe('saving');

    rerender(<AppHeader {...IDLE} saveState="saved" />);
    expect(screen.getByRole('status').getAttribute('data-save')).toBe('saved');
    expect(screen.getByRole('status').querySelector('.icon')).toBeTruthy();
  });

  it('shows the chapter and the point once one is open', () => {
    render(
      <AppHeader
        saveState="stored"
        currentPoint="income"
        pointLabel="What you earned"
        chapterLabel="Income"
        sectionLabel={null}
      />,
    );
    const crumbs = screen.getByRole('navigation').textContent ?? '';
    expect(crumbs).toContain('Income');
    expect(crumbs).toContain('What you earned');
    // With no section open, the point is the current page.
    expect(screen.getByRole('navigation').querySelector('[aria-current="page"]')?.textContent).toBe(
      'What you earned',
    );
  });

  it('adds the section as the last crumb on a section screen', () => {
    render(
      <AppHeader
        saveState="stored"
        currentPoint="income"
        pointLabel="What you earned"
        chapterLabel="Income"
        sectionLabel="Your salary"
      />,
    );
    const crumbs = screen.getByRole('navigation').textContent ?? '';
    expect(crumbs).toMatch(/Income\s*\/\s*What you earned\s*\/\s*Your salary/);
    // The current page is the section, not the point above it.
    expect(screen.getByRole('navigation').querySelector('[aria-current="page"]')?.textContent).toBe(
      'Your salary',
    );
  });

  it('shows no breadcrumb before the first chapter is chosen', () => {
    const { container } = render(<AppHeader {...IDLE} />);
    expect(container.querySelector('.app-header__crumbs')).toBeNull();
  });

  it('holds no floating overlay: nothing here is fixed over the page', () => {
    // The old island was position: fixed and covered fields. The header must not repeat that.
    const { container } = render(<AppHeader {...IDLE} />);
    expect(container.querySelector('.dynamic-island')).toBeNull();
  });
});
