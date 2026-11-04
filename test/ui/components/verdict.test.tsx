// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Verdict, verdictLine } from '../../../src/ui/components/Verdict';
import { reasonKey } from '../../../src/ui/components/Verdict/contract';

afterEach(cleanup);

describe('verdictLine', () => {
  it('names the form the engine chose, in one sentence', () => {
    expect(verdictLine('ITR-1')).toMatch(/ITR-1/);
    expect(verdictLine('ITR-3')).toMatch(/ITR-3/);
  });
});

describe('verdict', () => {
  it('shows the sentence and offers the reasons', () => {
    render(<Verdict form="ITR-2" reasons={['stcg111a']} />);
    expect(screen.getByText(/ITR-2/)).toBeTruthy();
    expect(screen.getByText(/why this form/i)).toBeTruthy();
  });

  it('keeps the reasons closed until they are asked for', () => {
    render(<Verdict form="ITR-2" reasons={['stcg111a']} />);
    expect(screen.queryByText(/short-term gain/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /why this form/i }));
    expect(screen.getByText(/short-term gain/i)).toBeTruthy();
  });

  it('says nothing it cannot back with a reason', () => {
    render(<Verdict form="ITR-2" reasons={[]} />);
    expect(screen.queryByText(/why this form/i)).toBeNull();
  });

  it('gives a sentence for a reason, never the engine’s own name', () => {
    // §1 principle 4: no code and no section number reaches a person.
    render(<Verdict form="ITR-2" reasons={['ltcg112']} />);
    fireEvent.click(screen.getByRole('button', { name: /why this form/i }));

    const shown = screen.getByText(/special rate/i).textContent ?? '';
    expect(shown).not.toMatch(/s\.112|111A|STCG|VDA/);
  });
});

describe('reasonKey', () => {
  it('has a sentence for every reason the form rule can give', () => {
    const codes = [
      'stcg111a',
      'ltcg112',
      'slabRateGain',
      'ltcg112aAboveExempt',
      'capitalLossThisYear',
      'capitalLossBroughtForward',
      'businessLossBroughtForward',
      'lossCarriedForward',
      'vda',
      'winnings',
      'housesAboveTwo',
      'intraday',
      'incomeAbove50L',
      'manualDisqualifier',
      'presumptiveWithinItr4',
      'presumptiveBlocked',
      'businessHead',
      'noDisqualifiers',
    ] as const;
    for (const code of codes) expect(reasonKey(code)).toMatch(/^form\.reason\./);
  });

  it('throws rather than printing an unknown code', () => {
    expect(() => reasonKey('nonsense' as never)).toThrow(/no sentence/i);
  });
});
