// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ExplanationRef } from '../../../src/modules/types';
import { WhyReceipt } from '../../../src/ui/components/WhyReceipt';

afterEach(cleanup);

const short = (): ExplanationRef => ({
  ruleId: 'refundOrPayable',
  inputs: [
    { key: 'totalPaid', valuePaise: 5_000_000, source: 'summary' },
    { key: 'taxAndInterest', valuePaise: 4_000_000, source: 'summary' },
    { key: 'advance', valuePaise: 0, source: 'summary' },
  ],
});

const long = (): ExplanationRef => ({
  ruleId: 'totalTax',
  inputs: [
    { key: 'slabTax', valuePaise: 10_000_000, source: 'engine' },
    { key: 'specialTaxTotal', valuePaise: 5_000_000, source: 'engine' },
    { key: 'surcharge', valuePaise: 0, source: 'engine' },
    { key: 'cess', valuePaise: 600_000, source: 'engine' },
    { key: 'rebate87a', valuePaise: 1_250_000, source: 'engine' },
    { key: 'relief89', valuePaise: 0, source: 'engine' },
  ],
});

describe('WhyReceipt', () => {
  it('renders a short chain inline, with no escalation link', () => {
    render(<WhyReceipt explanation={short()} />);

    expect(screen.getByText(/Refund or payable/i)).toBeTruthy();
    expect(screen.getByText(/₹50,000/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('escalates a long chain to the drawer instead of dumping it inline', () => {
    render(<WhyReceipt explanation={long()} />);

    const link = screen.getByRole('button');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(link);

    const drawer = screen.getByRole('dialog');
    expect(drawer.textContent).toContain('₹1,00,000');
    expect(drawer.textContent).toContain('₹12,500');
  });

  it('interpolates each {key} slot with that input formatted in rupees', () => {
    render(<WhyReceipt explanation={short()} />);

    expect(screen.getByText(/₹50,000/)).toBeTruthy();
    expect(screen.queryByText(/\{totalPaid\}/)).toBeNull();
  });

  it('falls back to the curious-only note for a rule it has no write-up for', () => {
    const unknown: ExplanationRef = {
      ruleId: 'somethingNew',
      inputs: [{ key: 'mystery', valuePaise: 1_000, source: 'engine' }],
    };

    render(<WhyReceipt explanation={unknown} />);

    expect(screen.getByText(/can.t explain this one yet/i)).toBeTruthy();
  });

  it('always shows the unaudited 234-I caveat when the ref carries the flag', () => {
    const flagged: ExplanationRef = { ...short(), flags: ['fee234i_unaudited'] };
    render(<WhyReceipt explanation={flagged} />);

    expect(screen.getByText(/unaudited/i)).toBeTruthy();
  });

  it('keeps the caveat visible inside the drawer too', () => {
    const flagged: ExplanationRef = { ...long(), flags: ['fee234i_unaudited'] };
    render(<WhyReceipt explanation={flagged} />);

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByRole('dialog').textContent).toMatch(/unaudited/i);
  });

  it('shows every input with its source in the drawer, and closes on demand', () => {
    render(<WhyReceipt explanation={long()} />);
    fireEvent.click(screen.getByRole('button'));

    const drawer = screen.getByRole('dialog');
    expect(drawer.textContent).toMatch(/Total tax/i);
    expect(drawer.textContent).toMatch(/computed by the app/i);

    fireEvent.click(screen.getByLabelText(/close/i));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not claim an employer paid a credit that also carries other TDS', () => {
    render(
      <WhyReceipt
        explanation={{
          ruleId: 'tdsCredit',
          inputs: [{ key: 'tds', valuePaise: 1_000_000, source: 'prefill' }],
        }}
      />,
    );

    expect(document.body.textContent).not.toMatch(/employer/i);
    expect(screen.getByText(/credited against what you owe/i)).toBeTruthy();
  });
});
