import * as XLSX from 'xlsx';
import { brokerRowsFromWorkbook, compilePipeline, PipelineError } from '../../core/orchestrator';
import { ALL_PLUGINS } from '../../forms/plugins';
import type { PipelineInputs, PipelineResult } from '../../core/orchestrator';
import type { BrokerRow } from '../../modules/types';
import type { WorkBook } from 'xlsx';

export interface FilingFile {
  name: string;
  bytes: ArrayBuffer;
}

/** Classification already ran, so the compile host only needs the inputs. */
export interface FilingRequest {
  seq: number;
  inputs: Partial<PipelineInputs>;
}

export type FilingReply =
  | { seq: number; status: 'committed'; result: PipelineResult }
  | { seq: number; status: 'stale' }
  | { seq: number; status: 'error'; error: { code: string; reasons: string[] } };

export type FilingOutcome =
  | { status: 'committed'; result: PipelineResult; warnings: string[] }
  | { status: 'stale'; warnings: string[] }
  | { status: 'error'; code: string; reasons: string[]; warnings: string[] };

export interface ClassifiedFiles {
  inputs: Partial<PipelineInputs>;
  warnings: string[];
  refusal?: { code: string; reasons: string[] };
}

export type ReadWorkbook = (bytes: ArrayBuffer) => WorkBook;

const WORKBOOK = /\.(xlsx?|xlsm)$/i;
const PDF = /\.pdf$/i;
const JSON_FILE = /\.json$/i;

function baseName(name: string): string {
  return name.split(/[\\/]/).pop() ?? name;
}

export function classifyFiles(files: FilingFile[], readWorkbook: ReadWorkbook): ClassifiedFiles {
  const inputs: Partial<PipelineInputs> = {};
  const warnings: string[] = [];
  const skipped: string[] = [];
  const brokerRows: BrokerRow[] = [];
  const workbookNames: string[] = [];

  for (const file of files) {
    const name = baseName(file.name);
    if (PDF.test(name)) {
      if (inputs.form16 === undefined) {
        inputs.form16 = file.bytes;
      } else {
        warnings.push(`${name}: only one Form 16 PDF is read at a time — this one was skipped.`);
      }
      continue;
    }
    if (JSON_FILE.test(name)) {
      if (inputs.prefill !== undefined) {
        warnings.push(`${name}: a prefill JSON was already read — this one was skipped.`);
        continue;
      }
      try {
        inputs.prefill = JSON.parse(new TextDecoder().decode(file.bytes));
      } catch (error) {
        return {
          inputs,
          warnings,
          refusal: {
            code: 'unreadable_file',
            reasons: [`${name}: not valid JSON (${(error as Error).message}).`],
          },
        };
      }
      continue;
    }
    if (WORKBOOK.test(name)) {
      try {
        brokerRows.push(...brokerRowsFromWorkbook(readWorkbook(file.bytes)));
        workbookNames.push(name);
      } catch (error) {
        return {
          inputs,
          warnings,
          refusal: {
            code: 'unreadable_file',
            reasons: [`${name}: workbook could not be read (${(error as Error).message}).`],
          },
        };
      }
      continue;
    }
    skipped.push(name);
  }

  if (skipped.length > 0) {
    warnings.push(`${skipped.join(', ')}: not a PDF, JSON or broker workbook — skipped.`);
  }

  // Every broker's rows go to the pipeline together, so several accounts become one return.
  if (brokerRows.length > 0) inputs.brokerRows = brokerRows;

  const usable =
    inputs.form16 !== undefined ||
    inputs.prefill !== undefined ||
    (inputs.brokerRows !== undefined && inputs.brokerRows.length > 0);
  if (!usable) {
    return {
      inputs,
      warnings,
      refusal: {
        code: 'no_usable_input',
        reasons: [
          files.length === 0
            ? 'No files were given.'
            : 'None of the given files could be read: add a Form 16 PDF, an ITD prefill JSON or a broker workbook.',
        ],
      },
    };
  }
  return { inputs, warnings };
}

/** Compile one classified request. Runs in the worker, or inline when there is none. */
export async function compileFiling(request: FilingRequest): Promise<FilingReply> {
  try {
    const result = await compilePipeline(request.inputs, ALL_PLUGINS);
    return { seq: request.seq, status: 'committed', result };
  } catch (error) {
    if (error instanceof PipelineError) {
      return {
        seq: request.seq,
        status: 'error',
        error: { code: error.code, reasons: error.reasons },
      };
    }
    return {
      seq: request.seq,
      status: 'error',
      error: { code: 'compile_failed', reasons: [(error as Error).message] },
    };
  }
}

function readWorkbookWithXlsx(bytes: ArrayBuffer): WorkBook {
  return XLSX.read(new Uint8Array(bytes), { type: 'array' });
}

export interface RunnerDeps {
  compile?: (request: FilingRequest) => Promise<FilingReply>;
  commit?: (result: PipelineResult) => Promise<void>;
  readWorkbook?: ReadWorkbook;
}

export interface Transport {
  send: (request: FilingRequest) => Promise<FilingReply>;
  warning?: string;
}

let latest = 0;

function workerTransport(request: FilingRequest): Promise<FilingReply> {
  return new Promise<FilingReply>((resolve, reject) => {
    const worker = new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<FilingReply>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'the filing worker failed'));
    };
    worker.postMessage(request);
  });
}

/** Off the main thread when possible; the fallback says so out loud. */
export function transportFor(deps: RunnerDeps): Transport {
  if (deps.compile) return { send: deps.compile };
  if (typeof Worker === 'undefined') {
    return {
      send: compileFiling,
      warning: 'Compiled on the main thread: this browser has no Web Worker support.',
    };
  }
  return { send: workerTransport };
}

export async function runFiling(
  files: FilingFile[],
  inputs: Partial<PipelineInputs> = {},
  deps: RunnerDeps = {},
): Promise<FilingOutcome> {
  latest += 1;
  const seq = latest;

  const classified = classifyFiles(files, deps.readWorkbook ?? readWorkbookWithXlsx);
  // "Nothing usable in these files" only ends the run when the caller brought nothing either:
  // the empty-handed door files a complete return with no document at all. A file that cannot
  // be READ is always a refusal, whatever else is on the table.
  const callerFacts = Object.keys(inputs).filter((key) => key !== 'today');
  const filesDecide = classified.refusal?.code !== 'no_usable_input' || callerFacts.length === 0;
  if (classified.refusal && filesDecide) {
    return {
      status: 'error',
      code: classified.refusal.code,
      reasons: classified.refusal.reasons,
      warnings: classified.warnings,
    };
  }

  const transport = transportFor(deps);
  const warnings = [
    ...classified.warnings,
    ...(transport.warning === undefined ? [] : [transport.warning]),
  ];

  let reply: FilingReply;
  try {
    reply = await transport.send({ seq, inputs: { ...inputs, ...classified.inputs } });
  } catch (error) {
    return { status: 'error', code: 'runner_failed', reasons: [(error as Error).message], warnings };
  }

  if (reply.status === 'stale' || seq !== latest) return { status: 'stale', warnings };
  if (reply.status === 'error') {
    return { status: 'error', code: reply.error.code, reasons: reply.error.reasons, warnings };
  }

  if (deps.commit) await deps.commit(reply.result);
  return { status: 'committed', result: reply.result, warnings: [...warnings, ...reply.result.warnings] };
}
