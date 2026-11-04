// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSessionDb } from '../../../src/ui/session/db';
import {
  STORAGE_WARNING,
  clearSession,
  deleteAllMyData,
  emptySession,
  exportSession,
  getSession,
  loadSession,
  saveSession,
  useSession,
} from '../../../src/ui/session/store';

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearSession();
});

function quotaFactory(): () => IDBFactory {
  return () => {
    return {
      open() {
        const tx = {
          error: new DOMException('The quota has been exceeded.', 'QuotaExceededError'),
          objectStore: () => ({ put: () => queueMicrotask(() => tx.onabort?.()) }),
          oncomplete: null as null | (() => void),
          onerror: null as null | (() => void),
          onabort: null as null | (() => void),
        };
        const request = {
          onupgradeneeded: null,
          onsuccess: null as null | (() => void),
          onerror: null as null | (() => void),
          result: { transaction: () => tx, close: () => {} },
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    } as unknown as IDBFactory;
  };
}

describe('session store', () => {
  it('round-trips through IndexedDB', async () => {
    await saveSession({ door: 'papers', sealedRows: ['salary.basic'], answers: { hpCount: 2 } });
    const reloaded = await loadSession();
    expect(reloaded.door).toBe('papers');
    expect(reloaded.sealedRows).toEqual(['salary.basic']);
    expect(reloaded.answers).toEqual({ hpCount: 2 });
    expect(reloaded.idb).toBe('ok');
    expect(reloaded.warnings).toEqual([]);
  });

  it('starts empty and clears back to empty', async () => {
    await saveSession({ door: 'empty', chosenRegime: 'new' });
    await clearSession();
    expect(getSession()).toEqual(emptySession());
    expect(await loadSession()).toEqual(emptySession());
  });

  it('keeps the screen the person was on', async () => {
    await saveSession({ screen: 'documents', answers: { pan: 'ABCPE1234F' } });
    const reloaded = await loadSession();
    expect(reloaded.screen).toBe('documents');
    expect(reloaded.answers).toEqual({ pan: 'ABCPE1234F' });
  });

  it('starts with no screen recorded', () => {
    expect(emptySession().screen).toBeNull();
  });

  it('keeps a change made while the read was still in flight', async () => {
    await saveSession({ door: 'papers', screen: 'extraction' });

    // Start the read, then change one field before it lands: the person answered while the disk
    // was still being read, and their answer must not be replaced by yesterday's.
    const loading = loadSession();
    await saveSession({ door: 'empty' });
    await loading;

    expect(getSession().door).toBe('empty');
    // The field nobody touched still comes back from the stored record.
    expect(getSession().screen).toBe('extraction');
  });

  it('drops a "not now" on reload, so the document is offered again next time', async () => {
    // F6: documentsDeferred was persisted and never cleared, so "not now" behaved exactly like
    // "I do not have this" on the next visit.
    await saveSession({
      door: 'papers',
      confirmed: { skipped: [], documentsSkipped: [], documentsDeferred: ['form16'] },
    });
    const reloaded = await loadSession();
    expect(reloaded.confirmed.documentsDeferred).toEqual([]);
    // A real "I do not have this" is still remembered.
    await saveSession({
      confirmed: { skipped: [], documentsSkipped: ['broker'], documentsDeferred: [] },
    });
    expect((await loadSession()).confirmed.documentsSkipped).toEqual(['broker']);
  });

  it('exports parseable JSON', async () => {
    await saveSession({ door: 'empty' });
    const parsed = JSON.parse(exportSession());
    expect(parsed.door).toBe('empty');
    expect(parsed.idb).toBe('ok');
  });

  it('falls back to memory with a warning when IndexedDB is missing', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const state = await saveSession({ door: 'papers' });
    expect(state.idb).toBe('memory');
    expect(state.warnings).toContain(STORAGE_WARNING);
    expect((await loadSession()).door).toBe('papers');
  });

  it('re-reads the state into a hook subscriber', async () => {
    const { result } = renderHook(() => useSession());
    expect(result.current.door).toBeNull();
    await act(async () => {
      await saveSession({ door: 'papers' });
    });
    expect(result.current.door).toBe('papers');
  });

  it('keeps both fields when two edits race the same write', async () => {
    const first = saveSession({ answers: { pan: 'ABCPE1234F' } });
    const second = saveSession({ door: 'papers' });

    await Promise.all([first, second]);

    expect(getSession().answers).toEqual({ pan: 'ABCPE1234F' });
    expect(getSession().door).toBe('papers');
    const reloaded = await loadSession();
    expect(reloaded.answers).toEqual({ pan: 'ABCPE1234F' });
    expect(reloaded.door).toBe('papers');
  });

  it('deleteAllMyData clears the store, the memory map and the theme preference', async () => {
    window.localStorage.setItem('itrbridge.theme', 'dark');
    await saveSession({ door: 'papers', sealedRows: ['a'] });

    await deleteAllMyData();

    expect(getSession()).toEqual(emptySession());
    expect(await loadSession()).toEqual(emptySession());
    expect(window.localStorage.getItem('itrbridge.theme')).toBeNull();
  });
});

describe('session db', () => {
  it('degrades to memory when a write is refused for quota, and keeps the value', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = createSessionDb(quotaFactory());
    expect(db.mode()).toBe('ok');

    await db.write({ ...emptySession(), door: 'papers' });

    expect(db.mode()).toBe('memory');
    expect((await db.read())?.door).toBe('papers');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('reports memory mode when no factory is available at all', async () => {
    const db = createSessionDb(() => undefined);
    expect(db.mode()).toBe('memory');
    await db.write({ ...emptySession(), door: 'empty' });
    expect((await db.read())?.door).toBe('empty');
    await db.clear();
    expect(await db.read()).toBeNull();
  });
});
