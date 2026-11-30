// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CollapsibleCard } from '../../../src/ui/components/CollapsibleCard';

afterEach(() => cleanup());

describe('CollapsibleCard', () => {
  it('shows its title, summary, count and right-aligned rupee subtotal', () => {
    const { container } = render(
      <CollapsibleCard
        title="Gross salary"
        summary="One employer"
        count={1}
        subtotalPaise={123456700}
      >
        <p>Salary details</p>
      </CollapsibleCard>,
    );

    expect(screen.getByText('Gross salary')).toBeTruthy();
    expect(screen.getByText('One employer')).toBeTruthy();
    expect(screen.getByText('1 item')).toBeTruthy();
    expect(container.querySelector('.collapsible-card__subtotal')?.textContent).toBe('₹12,34,567');
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.collapsible-card')?.getAttribute('data-open')).toBe('true');
  });

  it('opens and closes from its accessible header button', () => {
    const { container } = render(
      <CollapsibleCard title="Employer" defaultOpen={false}>
        <p>Employer details</p>
      </CollapsibleCard>,
    );
    const toggle = screen.getByRole('button', { name: /Show Employer/ });

    expect(screen.queryByText('Employer details')).toBeNull();
    fireEvent.click(toggle);

    expect(screen.getByText('Employer details')).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.collapsible-card')?.getAttribute('data-open')).toBe('true');

    fireEvent.click(toggle);
    expect(screen.queryByText('Employer details')).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('uses the plural count copy and hides a missing subtotal', () => {
    const { container } = render(
      <CollapsibleCard title="Employers" count={2} defaultOpen={false}>
        <p>Details</p>
      </CollapsibleCard>,
    );

    expect(screen.getByText('2 items')).toBeTruthy();
    expect(container.querySelector('.collapsible-card__subtotal')).toBeNull();
  });

  it('puts an optional delete icon in the header without toggling the card', () => {
    const onRemove = vi.fn();
    const { container } = render(
      <CollapsibleCard title="Another income" onRemove={onRemove}>
        <p>Income details</p>
      </CollapsibleCard>,
    );
    const remove = screen.getByRole('button', { name: /remove this one/i });

    expect(container.querySelector('.collapsible-card__header .collapsible-card__remove')).toBe(
      remove,
    );
    fireEvent.click(remove);

    expect(onRemove).toHaveBeenCalled();
    expect(screen.getByText('Income details')).toBeTruthy();
    expect(container.querySelector('.collapsible-card')?.getAttribute('data-open')).toBe('true');
  });
});
