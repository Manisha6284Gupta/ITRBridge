/** A file the profile cannot honestly normalize (missing column, unknown value, unreconciled row). */
export class NormalizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NormalizeError';
  }
}
