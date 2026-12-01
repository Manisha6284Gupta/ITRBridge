import { describe, expect, it, vi } from 'vitest';
import * as brokerWorkbook from '../../../src/core/brokerWorkbook';
import type { PipelineResult } from '../../../src/core/orchestrator';
import type { WorkBook } from 'xlsx';
import { buildManualInputs } from '../../../src/ui/session/answers';
import { compileFiling } from '../../../src/ui/session/compile';
import {
  classifyFiles,
  runFiling,
  transportFor,
  type FilingReply,
  type FilingRequest,
} from '../../../src/ui/session/runFiling';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

const prefill = (): { name: string; bytes: ArrayBuffer } => ({
  name: 'prefill.json',
  bytes: bytes('{"pan":"ABCPE1234F"}'),
});

const result = {
  forms: {},
  recommended: { regime: 'new', reasonCode: 'r' },
  warnings: [],
  alerts: [],
  prefill: { unknownKeys: [], errors: [] },
} as unknown as PipelineResult;

const committed = (seq: number): FilingReply => ({ seq, status: 'committed', result });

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

  it('reads every broker workbook, so several accounts become one return', () => {
    // The workbook parser has its own tests; here the question is only whether the loop reads
    // every file or stops at the first.
    const rows = vi.spyOn(brokerWorkbook, 'brokerRowsFromWorkbook').mockReturnValue([]);
    const read = vi.fn(() => sheet('rows'));

    try {
      const classified = classifyFiles(
        [
          { name: 'zerodha.xlsx', bytes: bytes('first') },
          { name: 'upstox.xlsx', bytes: bytes('second') },
        ],
        read,
      );

      // Both files are read; the rows are pooled rather than one file winning.
      expect(read).toHaveBeenCalledTimes(2);
      expect(rows).toHaveBeenCalledTimes(2);
      expect(classified.warnings.join(' ')).not.toContain('already read');
    } finally {
      rows.mockRestore();
    }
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

describe('transportFor', () => {
  it('warns when it has to compile on the main thread', () => {
    vi.stubGlobal('Worker', undefined);
    const transport = transportFor({});
    vi.unstubAllGlobals();

    expect(transport.warning).toMatch(/main thread/i);
  });

  it('stays quiet for an injected compile and for a real worker', () => {
    expect(transportFor({ compile: compileFiling }).warning).toBeUndefined();

    class FakeWorker {}
    vi.stubGlobal('Worker', FakeWorker);
    expect(transportFor({}).warning).toBeUndefined();
    vi.unstubAllGlobals();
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
    const commit = async (committedResult: PipelineResult) => void commits.push(committedResult);

    const first = runFiling([prefill()], {}, { compile, commit });
    const second = runFiling([prefill()], {}, { compile, commit });
    expect(requests).toHaveLength(2);

    resolvers[1](committed(requests[1].seq));
    const secondOutcome = await second;
    expect(secondOutcome.status).toBe('committed');
    expect(commits).toHaveLength(1);

    resolvers[0](committed(requests[0].seq));
    const firstOutcome = await first;
    expect(firstOutcome.status).toBe('stale');
    expect(commits).toHaveLength(1);
  });

  it('classifies before it compiles, so file warnings ride along', async () => {
    const compile = vi.fn(async (request: FilingRequest) => committed(request.seq));
    const outcome = await runFiling(
      [prefill(), { name: 'notes.txt', bytes: bytes('hi') }],
      {},
      { compile },
    );

    expect(outcome.status).toBe('committed');
    expect(outcome.warnings.join(' ')).toContain('notes.txt');
    expect(compile).toHaveBeenCalledTimes(1);
    expect(compile.mock.calls[0][0].inputs.prefill).toEqual({ pan: 'ABCPE1234F' });
  });

  it('refuses a set with nothing usable without spinning up a transport', async () => {
    const compile = vi.fn(async (request: FilingRequest) => committed(request.seq));
    const outcome = await runFiling([{ name: 'notes.txt', bytes: bytes('hi') }], {}, { compile });

    expect(outcome).toMatchObject({ status: 'error', code: 'no_usable_input' });
    expect(compile).not.toHaveBeenCalled();
  });

  it('compiles the empty-handed path: no files, but a complete set of manual answers', async () => {
    const compile = vi.fn(async (request: FilingRequest) => committed(request.seq));
    const outcome = await runFiling(
      [],
      buildManualInputs(
        {
          pan: 'ABCPE1234F',
          firstName: 'Ravi',
          lastName: 'Sharma',
          dob: '1990-01-15',
          fatherName: 'Suresh Sharma',
          capacity: 'S',
          place: 'Pune',
          employerName: 'Acme Systems Pvt Ltd',
          grossSalary: 120000000,
        },
        '2026-07-01',
      ),
      { compile },
    );

    expect(outcome.status).toBe('committed');
    expect(compile).toHaveBeenCalledTimes(1);
    expect(compile.mock.calls[0][0].inputs.manualCertificate).toMatchObject({
      employerName: 'Acme Systems Pvt Ltd',
      grossSalary: 120000000,
    });
  });

  it('still refuses when a dropped file is unreadable, even with manual answers', async () => {
    const outcome = await runFiling(
      [{ name: 'broken.json', bytes: bytes('{oops') }],
      buildManualInputs({ pan: 'ABCPE1234F' }),
      { compile: vi.fn(async (request: FilingRequest) => committed(request.seq)) },
    );

    expect(outcome).toMatchObject({ status: 'error', code: 'unreadable_file' });
  });

  it('marks a rejected transport as runner_failed, with the raw reason kept', async () => {
    const compile = vi.fn(async () => {
      throw new Error('Failed to fetch dynamically imported module: http://localhost:4321/x.js');
    });
    const outcome = await runFiling([prefill()], {}, { compile });

    expect(outcome).toMatchObject({ status: 'error', code: 'runner_failed' });
    expect(outcome.status === 'error' ? outcome.reasons[0] : '').toMatch(/Failed to fetch/);
  });

  it('surfaces a typed refusal from the compile step', async () => {
    const compile = async (request: FilingRequest): Promise<FilingReply> => ({
      seq: request.seq,
      status: 'error',
      error: { code: 'manual_review_needed', reasons: ['Form 16 belongs to 2018-19'] },
    });

    const outcome = await runFiling([prefill()], {}, { compile });
    expect(outcome).toMatchObject({
      status: 'error',
      code: 'manual_review_needed',
      reasons: ['Form 16 belongs to 2018-19'],
    });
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
        this.onmessage?.({ data: committed(request.seq) });
      }
      terminate(): void {
        terminated();
      }
    }

    vi.stubGlobal('Worker', FakeWorker);
    const outcome = await runFiling([prefill()], {}, {});
    vi.unstubAllGlobals();

    expect(posted).toHaveLength(1);
    expect(posted[0].seq).toBeGreaterThan(0);
    expect(posted[0].inputs.prefill).toEqual({ pan: 'ABCPE1234F' });
    expect(terminated).toHaveBeenCalledTimes(1);
    expect(outcome.status).toBe('committed');
  });
});
