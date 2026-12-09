// The compile half of a filing, kept out of `runFiling` so the file classifier does not
// load the PDF parser. The worker and the no-worker fallback both import this module.
import { compilePipeline, PipelineError } from '../../core/orchestrator';
import { ALL_PLUGINS } from '../../forms/plugins';
import type { FilingReply, FilingRequest } from './runFiling';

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
        // A section may collect several sentences into one reason, newline-joined;
        // the manual-review screen lists one reason per line.
        error: { code: error.code, reasons: error.reasons.flatMap((reason) => reason.split('\n')) },
      };
    }
    return {
      seq: request.seq,
      status: 'error',
      error: { code: 'compile_failed', reasons: [(error as Error).message] },
    };
  }
}
