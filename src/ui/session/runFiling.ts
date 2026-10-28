import * as XLSX from 'xlsx';
import { compilePipeline, PipelineError } from '../../core/orchestrator';
import { ALL_PLUGINS } from '../../forms/plugins';
import type { PipelineInputs, PipelineResult } from '../../core/orchestrator';
import type { WorkBook } from 'xlsx';

export interface FilingFile {
  name: string;
  bytes: ArrayBuffer;
}

export interface FilingRequest {
  seq: number;
  files: FilingFile[];
  inputs: Partial<PipelineInputs>;
}

export type FilingReply =
  | { seq: number; status: 'committed'; result: PipelineResult; warnings: string[] }
  | { seq: number; status: 'stale' }
  | { seq: number; status: 'error'; error: { code: string; reasons: string[] }; warnings: string[] };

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
  let workbookName: string | null = null;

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
      if (workbookName === null) {
        try {
          inputs.broker = readWorkbook(file.bytes);
          workbookName = name;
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
      } else {
        warnings.push(`${name}: ${workbookName} was already read — one workbook per filing.`);
      }
      continue;
    }
    skipped.push(name);
  }

  if (skipped.length > 0) {
    warnings.push(`${skipped.join(', ')}: not a PDF, JSON or broker workbook — skipped.`);
  }

  const usable = inputs.form16 !== undefined || inputs.prefill !== undefined || inputs.broker !== undefined;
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

export async function executeFiling(request: FilingRequest): Promise<FilingReply> {
  const classified = classifyFiles(request.files, readWorkbookWithXlsx);
  if (classified.refusal) {
    return {
      seq: request.seq,
      status: 'error',
      error: classified.refusal,
      warnings: classified.warnings,
    };
  }
  try {
    const result = await compilePipeline({ ...request.inputs, ...classified.inputs }, ALL_PLUGINS);
    return {
      seq: request.seq,
      status: 'committed',
      result,
      warnings: [...classified.warnings, ...result.warnings],
    };
  } catch (error) {
    if (error instanceof PipelineError) {
      return {
        seq: request.seq,
        status: 'error',
        error: { code: error.code, reasons: error.reasons },
        warnings: classified.warnings,
      };
    }
    return {
      seq: request.seq,
      status: 'error',
      error: { code: 'compile_failed', reasons: [(error as Error).message] },
      warnings: classified.warnings,
    };
  }
}

function readWorkbookWithXlsx(bytes: ArrayBuffer): WorkBook {
  return XLSX.read(new Uint8Array(bytes), { type: 'array' });
}

export interface RunnerDeps {
  compile?: (request: FilingRequest) => Promise<FilingReply>;
  commit?: (result: PipelineResult) => Promise<void>;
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

export async function runFiling(
  files: FilingFile[],
  inputs: Partial<PipelineInputs> = {},
  deps: RunnerDeps = {},
): Promise<FilingOutcome> {
  latest += 1;
  const seq = latest;

  const warnings: string[] = [];
  let reply: FilingReply;
  try {
    if (deps.compile) {
      reply = await deps.compile({ seq, files, inputs });
    } else if (typeof Worker === 'undefined') {
      warnings.push('Compiled on the main thread: this browser has no Web Worker support.');
      reply = await executeFiling({ seq, files, inputs });
    } else {
      reply = await workerTransport({ seq, files, inputs });
    }
  } catch (error) {
    return {
      status: 'error',
      code: 'runner_failed',
      reasons: [(error as Error).message],
      warnings,
    };
  }

  if (reply.status === 'stale' || seq !== latest) {
    return { status: 'stale', warnings };
  }
  if (reply.status === 'error') {
    return {
      status: 'error',
      code: reply.error.code,
      reasons: reply.error.reasons,
      warnings: [...warnings, ...reply.warnings],
    };
  }
  if (deps.commit) await deps.commit(reply.result);
  return { status: 'committed', result: reply.result, warnings: [...warnings, ...reply.warnings] };
}
