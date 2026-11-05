// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

describe('the paid section', () => {
  it('asks for the deductor and collector details, not bare amounts', () => {
    const { container } = render(
      <Section spec={loadSection('paid')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    expect(container.querySelector('[data-field="otherTds"]')).toBeNull();
    expect(container.querySelector('[data-field="tcs"]')).toBeNull();
    expect(container.querySelector('[data-field="tdsRows"]')).not.toBeNull();
    expect(container.querySelector('[data-field="tcsRows"]')).not.toBeNull();
  });

  it('adds a TDS row with every field the writer needs', () => {
    const { container } = render(
      <Section
        spec={loadSection('paid')}
        values={{ tdsRows: [{}] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    for (const id of ['deductorName', 'deductorTan', 'section', 'grossAmount', 'tdsAmount', 'year']) {
      expect(container.querySelector(`[data-field="${id}"]`), id).not.toBeNull();
    }

    const select = container.querySelector('[data-field="section"] select') as HTMLSelectElement;
    const labels = [...select.options].map((option) => option.textContent);
    expect(labels).toContain('Interest from a bank, post office or company');
    expect(labels).not.toContain('94A');
  });

  it('adds a TCS row with every field the writer needs', () => {
    const { container } = render(
      <Section
        spec={loadSection('paid')}
        values={{ tcsRows: [{}] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    for (const id of ['collectorName', 'collectorTan', 'grossAmount', 'tcsAmount', 'year']) {
      expect(container.querySelector(`[data-field="${id}"]`), id).not.toBeNull();
    }
  });

  it('blocks Continue until the added TDS row is complete', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('paid')}
        values={{ tdsRows: [{}] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/Please fill in these before you continue/i)).toBeTruthy();
  });

  it('blocks Continue until the added TCS row is complete', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('paid')}
        values={{ tcsRows: [{}] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/Please fill in these before you continue/i)).toBeTruthy();
  });
});
