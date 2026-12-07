// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const openRow = (container: HTMLElement, fieldId: string, index = 0): void => {
  const header = container.querySelectorAll(
    `[data-field="${fieldId}"] .collapsible-card__toggle`,
  )[index] as HTMLElement;
  if (header.getAttribute('aria-expanded') === 'false') fireEvent.click(header);
};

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

  it('opens empty with Add buttons instead of placeholder rows', () => {
    const { container } = render(
      <Section spec={loadSection('paid')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    const groups: Array<[string, RegExp]> = [
      ['tdsRows', /add deductor/i],
      ['tcsRows', /add collector/i],
      ['advanceRows', /add advance tax payment/i],
      ['selfAssessmentRows', /add self-assessment payment/i],
    ];
    for (const [fieldId, addName] of groups) {
      const fieldset = container.querySelector(`[data-field="${fieldId}"]`);
      expect(fieldset, fieldId).not.toBeNull();
      expect(fieldset?.querySelector('.collapsible-card'), fieldId).toBeNull();
      expect(within(fieldset as HTMLElement).getByRole('button', { name: addName }), fieldId).toBeTruthy();
    }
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

    openRow(container, 'tdsRows');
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

    openRow(container, 'tcsRows');
    for (const id of ['collectorName', 'collectorTan', 'grossAmount', 'tcsAmount', 'year']) {
      expect(container.querySelector(`[data-field="${id}"]`), id).not.toBeNull();
    }
  });

  it('adds advance and self-assessment rows with the challan fields', () => {
    const { container } = render(
      <Section
        spec={loadSection('paid')}
        values={{ advanceRows: [{}], selfAssessmentRows: [{}] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    openRow(container, 'advanceRows');
    openRow(container, 'selfAssessmentRows');
    for (const id of ['amount', 'bsrCode', 'serial', 'date']) {
      expect(container.querySelectorAll(`[data-field="${id}"]`).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('blocks Continue until an added challan row is complete', () => {
    const onNext = vi.fn();
    render(
      <Section
        spec={loadSection('paid')}
        values={{ advanceRows: [{ amount: 100 }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByText(/please fill in/i).textContent).toContain(copy('q.bsrCode'));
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
