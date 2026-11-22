// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Resume, summarise } from '../../../../src/ui/scenes/resume';
import { emptySession, type SessionState } from '../../../../src/ui/session/store';

afterEach(cleanup);

const withAnswers = (): SessionState => ({
  ...emptySession(),
  door: 'empty',
  screen: 'questions',
  answers: { pan: 'ABCPE1234F', firstName: 'Ravi' },
});

describe('summarise', () => {
  it('reports nothing to resume when the record is empty', () => {
    expect(summarise(emptySession())).toBeNull();
  });

  it('reports nothing to resume when only the door was chosen', () => {
    expect(summarise({ ...emptySession(), door: 'papers' })).toBeNull();
  });

  it('counts the answers and the screen worth resuming', () => {
    expect(summarise(withAnswers())).toMatchObject({ answered: 2, screen: 'questions' });
  });

  it('counts a stored document as work worth resuming', () => {
    const saved: SessionState = {
      ...emptySession(),
      screen: 'documents',
      documents: { form16: [{ name: 'form16.pdf', figures: 40, summary: {} }] },
    };
    expect(summarise(saved)?.documents).toBe(1);
  });

  it('resumes when documents exist and no question was answered', () => {
    const saved: SessionState = {
      ...emptySession(),
      screen: 'documents',
      documents: {
        prefill: { name: 'prefill.json', raw: {}, mapped: {}, fragments: {}, warnings: [] },
      },
    };
    expect(summarise(saved)).not.toBeNull();
  });

  it('counts a papers filing, which stores a return and no typed answers', () => {
    // The papers route writes a result and nothing else. Without this the most complete work in the
    // record is the one thing the resume screen refuses to offer.
    const saved: SessionState = { ...emptySession(), screen: 'review', result: {} as never };
    expect(summarise(saved)).not.toBeNull();
  });

  it('counts answered facts as work worth resuming', () => {
    const saved: SessionState = {
      ...emptySession(),
      facts: { business: false, house: 0, shares: false, carriedLoss: false, stops: [] },
      confirmed: { ...emptySession().confirmed, factsAnswered: true },
      screen: 'facts',
    };
    expect(summarise(saved)).not.toBeNull();
  });

  it('does not count an answer that was cleared', () => {
    const saved: SessionState = {
      ...emptySession(),
      screen: 'questions',
      answers: { pan: undefined, firstName: 'Ravi' },
    };
    expect(summarise(saved)?.answered).toBe(1);
  });
});

describe('resume — the two choices', () => {
  it('offers both choices and picks neither', () => {
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /continue/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /start a new return/i })).toBeTruthy();
  });

  it('continues without asking anything', () => {
    const onContinue = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={onContinue} onStartNew={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('asks once before deleting, and does nothing until it is confirmed', () => {
    const onStartNew = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={onStartNew} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /start a new return/i }));
    expect(onStartNew).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));
    expect(onStartNew).toHaveBeenCalledTimes(1);
  });

  it('lets the person back out of the deletion', () => {
    const onStartNew = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={onStartNew} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /start a new return/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep my work/i }));

    expect(onStartNew).not.toHaveBeenCalled();
    expect(screen.queryByText(/cannot be undone/i)).toBeNull();
  });

  it('does not delete on a second press of the same spot', () => {
    const onStartNew = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={onStartNew} />,
    );

    // A double press lands twice on one node. If the confirmation reuses that node, the second
    // press confirms a deletion the person never read.
    const startNew = screen.getByRole('button', { name: /start a new return/i });
    fireEvent.click(startNew);
    fireEvent.click(startNew);

    expect(onStartNew).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone/i)).toBeTruthy();
  });

  it('moves the keyboard to the safe choice once it asks', () => {
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /start a new return/i }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /keep my work/i }));
  });

  it('says one question, not one questions', () => {
    const one: SessionState = {
      ...emptySession(),
      screen: 'questions',
      answers: { pan: 'ABCPE1234F' },
    };
    render(<Resume saved={summarise(one)!} onContinue={vi.fn()} onStartNew={vi.fn()} />);

    expect(screen.getByText(/^one question is answered/i)).toBeTruthy();
    expect(screen.queryByText(/1 questions/i)).toBeNull();
  });

  it('says one document, not one documents', () => {
    const one: SessionState = {
      ...emptySession(),
      screen: 'documents',
      documents: { form16: [{ name: 'form16.pdf', figures: 40, summary: {} }] },
    };
    render(<Resume saved={summarise(one)!} onContinue={vi.fn()} onStartNew={vi.fn()} />);

    expect(screen.getByText(/^one document is read/i)).toBeTruthy();
    expect(screen.queryByText(/1 documents/i)).toBeNull();
  });
});
