// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Verdict, verdictLine } from '../../../src/ui/components/Verdict';

afterEach(cleanup);

describe('verdictLine', () => {
  it('names the form the engine chose, in one sentence', () => {
    expect(verdictLine('ITR-1')).toMatch(/ITR-1/);
    expect(verdictLine('ITR-3')).toMatch(/ITR-3/);
  });
});

describe('verdict', () => {
  it('shows the sentence and offers the reasons', () => {
    render(<Verdict form="ITR-2" reasons={['salary above 50 lakh']} />);
    expect(screen.getByText(/ITR-2/)).toBeTruthy();
    expect(screen.getByText(/why this form/i)).toBeTruthy();
  });

  it('keeps the reasons closed until they are asked for', () => {
    render(<Verdict form="ITR-2" reasons={['salary above 50 lakh']} />);
    expect(screen.queryByText('salary above 50 lakh')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /why this form/i }));
    expect(screen.getByText('salary above 50 lakh')).toBeTruthy();
  });

  it('says nothing it cannot back with a reason', () => {
    render(<Verdict form="ITR-2" reasons={[]} />);
    expect(screen.queryByText(/why this form/i)).toBeNull();
  });

  it('shows the engine sentence exactly as the engine wrote it', () => {
    // Rewriting it in the copy deck would let the screen and the engine disagree.
    render(<Verdict form="ITR-2" reasons={['any 111A STCG']} />);
    fireEvent.click(screen.getByRole('button', { name: /why this form/i }));
    expect(screen.getByText('any 111A STCG')).toBeTruthy();
  });
});
