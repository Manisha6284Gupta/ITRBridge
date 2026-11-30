import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cachedIfsc,
  clearIfscCache,
  ifscReady,
  lookupIfsc,
  subscribeIfsc,
} from '../../../src/ui/session/ifsc';

const DIRECTORY = {
  BANK: 'HDFC Bank',
  BRANCH: 'Koramangala',
  CITY: 'Bangalore',
  STATE: 'Karnataka',
};

function reply(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

beforeEach(() => clearIfscCache());

afterEach(() => {
  clearIfscCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the IFSC directory lookup', () => {
  it('reads the bank and branch and remembers them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, DIRECTORY));
    vi.stubGlobal('fetch', fetchMock);

    await expect(lookupIfsc('HDFC0001234')).resolves.toEqual({
      status: 'found',
      bank: 'HDFC Bank',
      branch: 'Koramangala',
      city: 'Bangalore',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://ifsc.razorpay.com/HDFC0001234',
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(cachedIfsc('HDFC0001234')).toMatchObject({ status: 'found' });

    await lookupIfsc('HDFC0001234');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats a 404 as not found and remembers it', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(404));
    vi.stubGlobal('fetch', fetchMock);

    await expect(lookupIfsc('HDFC0000000')).resolves.toEqual({ status: 'notFound' });
    expect(cachedIfsc('HDFC0000000')).toEqual({ status: 'notFound' });
  });

  it('reports an unavailable directory without caching it', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('network'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(lookupIfsc('HDFC0001234')).resolves.toEqual({ status: 'unavailable' });
    expect(cachedIfsc('HDFC0001234')).toBeUndefined();
    expect(ifscReady('HDFC0001234')).toBe(true);

    fetchMock.mockResolvedValue(reply(200, DIRECTORY));
    await expect(lookupIfsc('HDFC0001234')).resolves.toMatchObject({ status: 'found' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a server failure as unavailable and non-blocking', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(500)));

    await expect(lookupIfsc('HDFC0001234')).resolves.toEqual({ status: 'unavailable' });
    expect(cachedIfsc('HDFC0001234')).toBeUndefined();
    expect(ifscReady('HDFC0001234')).toBe(true);
  });

  it('does not call a response found when the branch is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(200, { BANK: 'HDFC Bank' })));

    await expect(lookupIfsc('HDFC0001234')).resolves.toEqual({ status: 'unavailable' });
    expect(ifscReady('HDFC0001234')).toBe(true);
  });

  it('notifies completion checks when an outcome arrives', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(200, DIRECTORY)));
    const listener = vi.fn();
    const unsubscribe = subscribeIfsc(listener);

    await lookupIfsc('HDFC0001234');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    clearIfscCache();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('gives the directory five seconds and then reports unavailable', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })));

    const result = lookupIfsc('HDFC0001234');
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(result).resolves.toEqual({ status: 'unavailable' });
  });

  it('shares one request between two callers of the same code', async () => {
    let finish!: (value: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
      finish = resolve;
    }));
    vi.stubGlobal('fetch', fetchMock);

    const first = lookupIfsc('HDFC0001234');
    const second = lookupIfsc('HDFC0001234');
    finish(reply(200, DIRECTORY));

    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.objectContaining({ status: 'found' }),
      expect.objectContaining({ status: 'found' }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
