// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DropHero } from '../../../../src/ui/scenes/dropHero';
import { runFiling, type FilingFile } from '../../../../src/ui/session/runFiling';
import { clearSession, getSession } from '../../../../src/ui/session/store';
import type { PipelineResult } from '../../../../src/core/orchestrator';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

const result = {
  forms: {},
  recommended: { regime: 'new', reasonCode: 'r' },
  warnings: [],
  alerts: [],
  prefill: { unknownKeys: [], errors: [] },
} as unknown as PipelineResult;

const file = (name: string, body = 'x'): File => new File([body], name);

async function choose(files: File[]): Promise<void> {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
  await waitFor(() => expect(getSession().door).toBe('papers'));
}

describe('dropHero — the two doors', () => {
  it('records the empty-handed door and advances', async () => {
    const onNext = vi.fn();
    render(<DropHero onNext={onNext} run={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /don't have them/i }));

    await waitFor(() => expect(getSession().door).toBe('empty'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('records the papers door when files arrive', async () => {
    const run = vi.fn(async () => ({ status: 'committed' as const, result, warnings: [] }));
    render(<DropHero onNext={vi.fn()} run={run} />);

    await choose([file('form16.pdf')]);

    expect(getSession().door).toBe('papers');
  });
});

describe('dropHero — the dropzone', () => {
  it('runs the filing with every file the user chose', async () => {
    const run = vi.fn(async (_files: FilingFile[]) => ({
      status: 'committed' as const,
      result,
      warnings: [],
    }));
    render(<DropHero onNext={vi.fn()} run={run} />);

    await choose([file('form16.pdf'), file('prefill.json')]);

    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(run.mock.calls[0][0].map((entry) => entry.name)).toEqual(['form16.pdf', 'prefill.json']);
    expect(run.mock.calls[0][0][0].bytes).toBeInstanceOf(ArrayBuffer);
  });

  it('shows the classification warning for a file it skipped', async () => {
    const run = (files: FilingFile[]) =>
      runFiling(files, {}, { compile: async (request) => ({ seq: request.seq, status: 'committed', result }) });
    render(<DropHero onNext={vi.fn()} run={run} />);

    await choose([file('form16.pdf'), file('notes.txt')]);

    const warned = await screen.findByText(/notes\.txt/);
    expect(warned.textContent).toContain('notes.txt');
  });

  it('refuses a file set with nothing usable, and stores no return', async () => {
    const run = (files: FilingFile[]) => runFiling(files);
    render(<DropHero onNext={vi.fn()} run={run} />);

    await choose([file('notes.txt')]);

    const refusal = await screen.findByText(/none of the given files could be read/i);
    expect(refusal).toBeTruthy();
    expect(getSession().result).toBeNull();
  });
});
