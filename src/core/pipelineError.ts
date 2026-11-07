/** A pipeline refusal the caller can show in plain words, with a stable code. */
export class PipelineError extends Error {
  constructor(
    public code: 'manual_review_needed',
    public reasons: string[],
  ) {
    super(reasons.join('; '));
    this.name = 'PipelineError';
  }
}
