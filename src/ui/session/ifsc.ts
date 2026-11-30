/** IFSC directory lookup. Only the code leaves the browser; the answer is kept for this session. */
export interface IfscFound {
  status: 'found';
  bank: string;
  branch: string;
  city: string;
}

export type IfscOutcome =
  | IfscFound
  | { status: 'notFound' }
  | { status: 'unavailable' };

export type IfscState = IfscOutcome | { status: 'checking' };

const PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const TIMEOUT_MS = 5_000;

const outcomes = new Map<string, IfscOutcome>();
const pending = new Map<string, Promise<IfscOutcome>>();
const listeners = new Set<() => void>();
let revision = 0;

export function subscribeIfsc(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ifscRevision(): number {
  return revision;
}

function publish(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

export function validIfsc(code: string): boolean {
  return PATTERN.test(code);
}

export function cachedIfsc(code: string): IfscOutcome | undefined {
  const outcome = outcomes.get(code);
  return outcome?.status === 'unavailable' ? undefined : outcome;
}

/** A soft directory failure is checked for completion, but is retried after an edit or blur. */
export function ifscReady(code: string): boolean {
  const status = outcomes.get(code)?.status;
  return status === 'found' || status === 'unavailable';
}

/** Tests only: a page session keeps its cache until reload. */
export function clearIfscCache(): void {
  outcomes.clear();
  pending.clear();
  publish();
}

export function lookupIfsc(code: string): Promise<IfscOutcome> {
  const cached = cachedIfsc(code);
  if (cached !== undefined) return Promise.resolve(cached);
  const running = pending.get(code);
  if (running !== undefined) return running;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const request = fetch(`https://ifsc.razorpay.com/${code}`, { signal: controller.signal })
    .then(async (response): Promise<IfscOutcome> => {
      if (response.status === 404) return { status: 'notFound' };
      if (!response.ok) return { status: 'unavailable' };
      const body = (await response.json()) as Record<string, unknown>;
      const bank = typeof body.BANK === 'string' ? body.BANK.trim() : '';
      const branch = typeof body.BRANCH === 'string' ? body.BRANCH.trim() : '';
      if (bank === '' || branch === '') return { status: 'unavailable' };
      return {
        status: 'found',
        bank,
        branch,
        city: typeof body.CITY === 'string' ? body.CITY.trim() : '',
      };
    })
    .catch((): IfscOutcome => ({ status: 'unavailable' }))
    .then((outcome) => {
      outcomes.set(code, outcome);
      publish();
      return outcome;
    })
    .finally(() => {
      clearTimeout(timer);
      pending.delete(code);
    });
  pending.set(code, request);
  return request;
}
