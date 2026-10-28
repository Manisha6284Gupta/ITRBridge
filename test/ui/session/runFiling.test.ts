import { describe, expect, it, vi } from 'vitest';
import type { PipelineResult } from '../../../src/core/orchestrator';
import type { WorkBook } from 'xlsx';
import {
  classifyFiles,
  runFiling,
  type FilingReply,
  type FilingRequest,
} from '../../../src/ui/session/runFiling';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

const result = {
  forms: {},
  recommended: { regime: 'new', reasonCode: 'r' },
  warnings: [],
  alerts: [],
  prefill: { unknownKeys: [], errors: [] },
} as unknown as PipelineResult;

describe('classifyFiles', () => {
  const sheet = (tag: string) => ({ Sheets: { [tag]: {} }, SheetNames: [tag] }) as unknown as WorkBook;
  const readWorkbook = vi.fn(() => sheet('first'));

  it('reads one Form 16 PDF, a prefill JSON and warns about the rest', () => {
    const pdf = bytes('%PDF-1.4');
    const classified = classifyFiles(
      [
        { name: 'form16.pdf', bytes: pdf },
        { name: 'prefill.json', bytes: bytes('{"pan":"ABCPE1234F"}') },
        { name: 'notes.txt', bytes: bytes('hello') },
      ],
      readWorkbook,
    );

    expect(classified.refusal).toBeUndefined();
    expect(classified.inputs.form16).toBe(pdf);
    expect(classified.inputs.prefill).toEqual({ pan: 'ABCPE1234F' });
    expect(classified.warnings.join(' ')).toContain('notes.txt');
  });

  it('reads only the first workbook and names the one it dropped', () => {
    const read = vi.fn(() => sheet('first'));
    const classified = classifyFiles(
      [
        { name: 'zerodha.xlsx', bytes: bytes('first') },
        { name: 'upstox.xlsx', bytes: bytes('second') },
      ],
      read,
    );

    expect(classified.inputs.broker).toEqual(sheet('first'));
    expect(read).toHaveBeenCalledTimes(1);
    expect(classified.warnings.join(' ')).toContain('upstox.xlsx');
  });

  it('refuses a set with nothing usable instead of compiling a zero return', () => {
    const classified = classifyFiles([{ name: 'notes.txt', bytes: bytes('hi') }], readWorkbook);
    expect(classified.refusal?.code).toBe('no_usable_input');
    expect(classified.inputs).toEqual({});
  });

  it('refuses an empty set', () => {
    expect(classifyFiles([], readWorkbook).refusal?.code).toBe('no_usable_input');
  });

  it('refuses a JSON file that does not parse', () => {
    const classified = classifyFiles([{ name: 'broken.json', bytes: bytes('{oops') }], readWorkbook);
    expect(classified.refusal?.code).toBe('unreadable_file');
    expect(classified.refusal?.reasons.join(' ')).toContain('broken.json');
  });
});

describe('runFiling', () => {
  it('commits only the latest call and marks the earlier one stale', async () => {
    const requests: FilingRequest[] = [];
    const resolvers: ((reply: FilingReply) => void)[] = [];
    const compile = (request: FilingRequest) =>
      new Promise<FilingReply>((resolve) => {
        requests.push(request);
        resolvers.push(resolve);
      });
    const commits: PipelineResult[] = [];
    const commit = async (committed: PipelineResult) => void commits.push(committed);

    const first = runFiling([], {}, { compile, commit });
    const second = runFiling([], {}, { compile, commit });
    expect(requests).toHaveLength(2);

    resolvers[1]({ seq: requests[1].seq, status: 'committed', result, warnings: ['latest'] });
    const secondOutcome = await second;
    expect(secondOutcome.status).toBe('committed');
    expect(commits).toHaveLength(1);

    resolvers[0]({ seq: requests[0].seq, status: 'committed', result, warnings: ['first'] });
    const firstOutcome = await first;
    expect(firstOutcome.status).toBe('stale');
    expect(commits).toHaveLength(1);
  });

  it('compiles on the main thread, loudly, when the browser has no Worker', async () => {
    vi.stubGlobal('Worker', undefined);
    const outcome = await runFiling([{ name: 'notes.txt', bytes: bytes('hi') }]);
    vi.unstubAllGlobals();

    expect(outcome.status).toBe('error');
    expect(outcome.warnings.join(' ')).toContain('main thread');
    if (outcome.status === 'error') expect(outcome.code).toBe('no_usable_input');
  });

  it('posts through a Worker and terminates it when the reply lands', async () => {
    const posted: FilingRequest[] = [];
    const terminated = vi.fn();

    class FakeWorker {
      onmessage: ((event: { data: FilingReply }) => void) | null = null;
      onerror: ((event: { message: string }) => void) | null = null;
      constructor(public url: URL, public options: { type: string }) {
        if (this.options.type !== 'module') throw new Error('the filing worker must be a module worker');
      }
      postMessage(request: FilingRequest): void {
        posted.push(request);
        this.onmessage?.({
          data: { seq: request.seq, status: 'committed', result, warnings: ['from worker'] },
        });
      }
      terminate(): void {
        terminated();
      }
    }

    vi.stubGlobal('Worker', FakeWorker);
    const outcome = await runFiling([], {}, {});
    vi.unstubAllGlobals();

    expect(posted).toHaveLength(1);
    expect(posted[0].seq).toBeGreaterThan(0);
    expect(posted[0].files).toEqual([]);
    expect(terminated).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ status: 'committed', warnings: ['from worker'] });
  });

  it('surfaces a typed refusal from the compile step', async () => {
    const compile = async (request: FilingRequest): Promise<FilingReply> => ({
      seq: request.seq,
      status: 'error',
      error: { code: 'manual_review_needed', reasons: ['Form 16 belongs to 2018-19'] },
      warnings: ['notes.txt: skipped'],
    });

    const outcome = await runFiling([], {}, { compile });
    expect(outcome).toMatchObject({
      status: 'error',
      code: 'manual_review_needed',
      reasons: ['Form 16 belongs to 2018-19'],
      warnings: ['notes.txt: skipped'],
    });
  });
});
