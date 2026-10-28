// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PipelineResult, RegimeSide } from '../../../../src/core/orchestrator';
import { Extraction } from '../../../../src/ui/scenes/extraction';
import { clearSession, saveSession } from '../../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const side = (warnings: string[] = []): RegimeSide =>
  ({ warnings, runs: {}, totals: {} }) as unknown as RegimeSide;

const result = (over: Record<string, unknown> = {}): PipelineResult =>
  ({
    forms: { old: side(), new: side() },
    recommended: { regime: 'new', reasonCode: 'r' },
    warnings: [],
    alerts: [],
    prefill: { unknownKeys: [], errors: [] },
    ...over,
  }) as unknown as PipelineResult;

const countOf = (container: HTMLElement, group: string): string | null =>
  container.querySelector(`[data-group="${group}"]`)?.getAttribute('data-count') ?? null;

describe('Extraction — live receipt', () => {
  it('renders a row per disagreement with both source tags', async () => {
    await saveSession({
      result: result({
        alerts: [
          {
            path: 'salary.gross',
            used: { source: 'form16', value: 900000 },
            other: { source: 'prefill', value: 850000 },
          },
        ],
      }),
    });

    const { container } = render(<Extraction onGuides={vi.fn()} />);

    expect(screen.getByText(/salary\.gross/)).toBeTruthy();
    expect(screen.getByText('Form 16')).toBeTruthy();
    expect(screen.getByText('Portal download')).toBeTruthy();
    expect(screen.getByText('900000')).toBeTruthy();
    expect(screen.getByText('850000')).toBeTruthy();
    expect(countOf(container, 'conflicts')).toBe('1');
  });

  it('keeps what the portal file refused and what it did not recognise as rows', async () => {
    await saveSession({
      result: result({
        prefill: { unknownKeys: ['SomeUnknownKey'], errors: ['ScheduleOS row 3: refused'] },
      }),
    });

    const { container } = render(<Extraction onGuides={vi.fn()} />);

    expect(screen.getByText(/SomeUnknownKey/)).toBeTruthy();
    expect(screen.getByText(/ScheduleOS row 3/)).toBeTruthy();
    expect(countOf(container, 'prefill')).toBe('2');
  });

  it('says so when nothing disagreed, instead of showing an empty chapter', async () => {
    await saveSession({ result: result() });

    const { container } = render(<Extraction onGuides={vi.fn()} />);

    expect(screen.getByText(/nothing disagreed/i)).toBeTruthy();
    expect(container.querySelector('[data-group="conflicts"]')).toBeNull();
  });

  it('lists warnings once even when both sides carry the same one', async () => {
    await saveSession({
      result: result({
        forms: { old: side(['Recheck 80G']), new: side(['Recheck 80G']) },
        warnings: ['One employer only'],
      }),
    });

    const { container } = render(<Extraction onGuides={vi.fn()} />);

    expect(screen.getAllByText('Recheck 80G')).toHaveLength(1);
    expect(screen.getByText('One employer only')).toBeTruthy();
    expect(countOf(container, 'warnings')).toBe('2');
  });
});

describe('Extraction — before any papers', () => {
  it('shows the empty state and offers the pull guides', async () => {
    const onGuides = vi.fn();
    render(<Extraction onGuides={onGuides} />);

    expect(screen.getByText(/no papers read yet/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /how to get each document/i }));

    expect(onGuides).toHaveBeenCalledTimes(1);
  });
});
