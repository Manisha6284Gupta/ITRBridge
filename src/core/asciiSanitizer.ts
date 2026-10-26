// Task 23: the CBDT utility rejects non-ASCII bytes ("Invalid hash value
// identified"), so every outgoing string is sanitised before the JSON leaves
// the app. NBSP becomes an ordinary space; every other non-ASCII character is
// stripped. A value that would disappear entirely is a typed error - never a
// silently blanked field.
export class AsciiSanitizeError extends Error {
  constructor(public readonly path: string) {
    super(`Non-ASCII text at "${path}" would be empty after utility sanitization.`);
    this.name = 'AsciiSanitizeError';
  }
}

const sanitizeString = (value: string, path: string): string => {
  const cleaned = value.replace(/\u00A0/g, ' ').replace(/[^\x20-\x7E]/g, '');
  if (value.length > 0 && cleaned.length === 0) throw new AsciiSanitizeError(path);
  return cleaned;
};

const walk = (value: unknown, path: string): unknown => {
  if (typeof value === 'string') return sanitizeString(value, path || '(root)');
  if (Array.isArray(value)) return value.map((item, index) => walk(item, `${path}[${index}]`));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      out[key] = walk(child, path ? `${path}.${key}` : key);
    }
    return out;
  }
  return value;
};

/** Return a sanitised copy of the compiled form; the input is never mutated. */
export function sanitizeForUtility(d: object): object {
  return walk(d, '') as object;
}
