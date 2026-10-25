// Engine error class lives outside compute.ts so loss/interest modules can use
// it without creating an import cycle.
export class EngineError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
