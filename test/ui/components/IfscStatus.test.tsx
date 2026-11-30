// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IfscStatus } from '../../../src/ui/components/IfscStatus';

afterEach(cleanup);

describe('IfscStatus', () => {
  it('shows a spinner while checking', () => {
    const { container } = render(<IfscStatus id="ifsc" state={{ status: 'checking' }} />);

    expect(screen.getByRole('status').textContent).toContain('Checking IFSC');
    expect(container.querySelector('.section__ifsc-spinner')).toBeTruthy();
  });

  it('shows the bank and branch with a check when found', () => {
    const { container } = render(
      <IfscStatus
        id="ifsc"
        state={{ status: 'found', bank: 'HDFC Bank', branch: 'Koramangala', city: 'Bangalore' }}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe('HDFC Bank · Koramangala, Bangalore');
    expect(container.querySelector('[data-state="found"] .icon')).toBeTruthy();
  });

  it('announces a missing branch as an alert', () => {
    render(<IfscStatus id="ifsc" state={{ status: 'notFound' }} />);

    expect(screen.getByRole('alert').textContent).toContain('IFSC not found');
  });

  it('shows the unavailable line without an alert', () => {
    render(<IfscStatus id="ifsc" state={{ status: 'unavailable' }} />);

    expect(screen.getByRole('status').textContent).toContain('Could not check the IFSC now');
  });

  it('renders nothing before a check', () => {
    const { container } = render(<IfscStatus id="ifsc" state={null} />);

    expect(container.textContent).toBe('');
  });
});
