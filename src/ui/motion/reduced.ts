import { useEffect, useSyncExternalStore } from 'react';
import { MOTION_QUERY } from './tokens';

export interface MotionPrefs {
  reduced: boolean;
  ambient: boolean;
}

type Root = { setAttribute(name: string, value: string): void };

export function applyMotionAttr(root: Root, reduced: boolean): void {
  root.setAttribute('data-motion', reduced ? 'reduced' : 'full');
}

function matchMediaFn(): ((query: string) => MediaQueryList) | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia.bind(window);
}

export function readReducedMotion(): boolean {
  const mm = matchMediaFn();
  if (!mm) return false;
  return mm(MOTION_QUERY).matches;
}

export function subscribeReducedMotion(listener: (reduced: boolean) => void): () => void {
  const mm = matchMediaFn();
  if (!mm) return () => {};
  const query = mm(MOTION_QUERY);
  const handle = (event: MediaQueryListEvent) => listener(event.matches);
  query.addEventListener('change', handle);
  return () => query.removeEventListener('change', handle);
}

const subscribeMotion = (onChange: () => void): (() => void) =>
  subscribeReducedMotion(() => onChange());

const serverReduced = (): boolean => false;

export function useMotionPrefs(): MotionPrefs {
  // `useSyncExternalStore` draws the server snapshot (`false`: the server has no
  // `matchMedia`) for the hydration render, then the visitor's real preference —
  // so a server-rendered page matches, and a client-only page never flashes motion on.
  const reduced = useSyncExternalStore(subscribeMotion, readReducedMotion, serverReduced);

  useEffect(() => {
    applyMotionAttr(document.documentElement, reduced);
  }, [reduced]);

  return { reduced, ambient: !reduced };
}
