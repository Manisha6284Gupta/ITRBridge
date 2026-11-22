// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PipelineResult, RegimeSide } from '../../../../src/core/orchestrator';
import { RegimeCompare } from '../../../../src/ui/scenes/regimeCompare';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const side = (taxPaise: number, totalIncomePaise: number): RegimeSide =>
  ({
    regime: 'new',
    form: 'ITR-1',
    json: {},
    reasons: [],
    totals: { total: taxPaise, taxableTotal: totalIncomePaise },
    runs: {},
    warnings: [],
  }) as unknown as RegimeSide;

const result = (oldTax: number, newTax: number, reasonCode = 'lower_total'): PipelineResult =>
  ({
    forms: { old: side(oldTax, 100000000), new: side(newTax, 110000000) },
    recommended: { regime: newTax <= oldTax ? 'new' : 'old', reasonCode },
    warnings: [],
    alerts: [],
    prefill: { unknownKeys: [], errors: [] },
  }) as unknown as PipelineResult;

const heights = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('[data-bar]')].map((node) => node.getAttribute('data-height') ?? '');

describe('regimeCompare — the bars', () => {
  it('scales each side against the larger tax, not against the income', async () => {
    await saveSession({ result: result(10000000, 4000000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(heights(container)).toEqual(['100', '40']);
  });

  it('guards the zero case instead of producing NaN', async () => {
    await saveSession({ result: result(0, 0) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(heights(container)).toEqual(['0', '0']);
    expect(container.textContent).not.toContain('NaN');
  });

  it('gives each bar its own height inside a fixed track', async () => {
    await saveSession({ result: result(10000000, 4000000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    const bars = [...container.querySelectorAll('[data-bar]')] as HTMLElement[];
    expect(bars.map((bar) => bar.style.height)).toEqual(['100%', '40%']);
    expect(container.querySelectorAll('.regime__track')).toHaveLength(2);
  });
});

describe('regimeCompare — the advice', () => {
  it('shows the reason on the recommended side only', async () => {
    await saveSession({ result: result(10000000, 4000000) });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    const reason = container.querySelector('[data-reason]');
    expect(reason?.textContent).toMatch(/costs less tax/i);
    expect(container.querySelectorAll('[data-reason]')).toHaveLength(1);
  });

  it('names a lock-out reason in the user’s words', async () => {
    await saveSession({ result: result(10000000, 4000000, 'belated_locked') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('[data-reason]')?.textContent).toMatch(/filed late/i);
  });

  it('shows an unknown reason code as-is rather than hiding it', async () => {
    await saveSession({ result: result(10000000, 4000000, 'something_new') });
    const { container } = render(<RegimeCompare onNext={vi.fn()} />);

    expect(container.querySelector('[data-reason]')?.textContent).toContain('something_new');
  });
});

describe('regimeCompare — the user confirms', () => {
  it('starts with the saved regime and keeps it when going back', async () => {
    await saveSession({ result: result(10000000, 4000000), chosenRegime: 'new' });
    const onBack = vi.fn();
    render(<RegimeCompare onNext={vi.fn()} onBack={onBack} />);

    expect((screen.getByRole('radio', { name: /new regime/i }) as HTMLInputElement).checked).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(onBack).toHaveBeenCalled();
  });

  it('pre-selects nothing, not even the recommendation', async () => {
    await saveSession({ result: result(10000000, 4000000) });
    render(<RegimeCompare onNext={vi.fn()} />);

    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    expect(radios.every((radio) => radio.checked)).toBe(false);
    expect((screen.getByRole('button', { name: /use this regime/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('writes the chosen regime to the store and moves on', async () => {
    const onNext = vi.fn();
    await saveSession({ result: result(10000000, 4000000) });
    render(<RegimeCompare onNext={onNext} />);

    fireEvent.click(screen.getByRole('radio', { name: /old regime/i }));
    const confirm = screen.getByRole('button', { name: /use this regime/i }) as HTMLButtonElement;
    await waitFor(() => expect(confirm.disabled).toBe(false));
    fireEvent.click(confirm);

    await waitFor(() => expect(getSession().chosenRegime).toBe('old'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
