// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DocGuides } from '../../../../src/ui/scenes/docGuides';
import { guideFor, listGuides, parseGuide } from '../../../../src/ui/scenes/docGuides/contract';

afterEach(cleanup);

describe('guide data', () => {
  it('declares exactly the three documents the dropzone accepts', () => {
    expect(listGuides().map((guide) => guide.id)).toEqual(['prefill', 'form16', 'broker']);
  });

  it('parses each guide to the declared shape', () => {
    for (const guide of listGuides()) {
      expect(guide.title.trim().length, guide.id).toBeGreaterThan(0);
      expect(guide.intro.trim().length, guide.id).toBeGreaterThan(0);
      expect(guide.steps.length, guide.id).toBeGreaterThan(0);
      for (const step of guide.steps) expect(step.trim().length, guide.id).toBeGreaterThan(0);
    }
  });

  it('refuses data that does not match the shape instead of rendering a blank guide', () => {
    expect(() => parseGuide({ id: 'prefill', title: '', intro: 'x', steps: ['y'] }, 'prefill')).toThrow(
      /title/,
    );
    expect(() =>
      parseGuide({ id: 'form16', title: 't', intro: 'x', steps: [] }, 'form16'),
    ).toThrow(/steps/);
    expect(() => parseGuide({ id: 'broker', title: 't', intro: 'x', steps: ['y'] }, 'prefill')).toThrow(
      /id/,
    );
    expect(() => parseGuide(null, 'prefill')).toThrow(/guide/);
  });
});

describe('DocGuides', () => {
  it('renders the steps in order', () => {
    const guide = guideFor('prefill');
    const { container } = render(<DocGuides guide="prefill" onBack={vi.fn()} />);

    const rendered = [...container.querySelectorAll('li')].map((node) => node.textContent);
    expect(rendered).toEqual(guide.steps);
  });

  it('shows the guide it was asked for', () => {
    render(<DocGuides guide="broker" onBack={vi.fn()} />);

    expect(screen.getByText(guideFor('broker').title)).toBeTruthy();
    expect(screen.queryByText(guideFor('prefill').title)).toBeNull();
  });

  it('sends the user back to the dropzone', () => {
    const onBack = vi.fn();
    render(<DocGuides guide="form16" onBack={onBack} />);

    fireEvent.click(screen.getByRole('button', { name: /back/i }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
