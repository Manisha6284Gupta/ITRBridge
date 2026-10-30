import { useMotionValueEvent, useScroll } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

/**
 * The compact hero panel never changes size. Scrolling holds it still and slides the example
 * table upwards inside it, so the whole table passes through the panel's window; scrolling back
 * up returns it. The panel the reader first saw is always the same panel.
 *
 * The hook measures how much of the table sits below the panel's window, and writes two values
 * to the hero:
 * - `--land-shift`, how far the table has travelled so far;
 * - `--land-travel`, the total distance, so the hero can reserve exactly that much scroll room
 *   and the move finishes while the panel is still on screen.
 */
export function useGrowPanel(animated: boolean) {
  const hero = useRef<HTMLElement>(null);
  const [travel, setTravel] = useState(0);
  const { scrollY } = useScroll();

  useEffect(() => {
    const root = hero.current;
    if (!root) return;
    const panel = root.querySelector<HTMLElement>('.land-box');
    if (!panel) return;
    // How much of the panel's inside does not fit its window at rest.
    const next = Math.max(0, panel.scrollHeight - panel.clientHeight);
    setTravel(next);
    root.style.setProperty('--land-travel', `${next}px`);
  }, []);

  useMotionValueEvent(scrollY, 'change', (value) => {
    const root = hero.current;
    if (!root) return;
    if (!animated || travel === 0) {
      root.style.setProperty('--land-shift', '0px');
      return;
    }

    const progress = Math.min(1, Math.max(0, value / travel));
    root.style.setProperty('--land-shift', `${Math.round(progress * travel)}px`);
    // The soft edge at the cut only belongs while there is more to come.
    root.style.setProperty('--land-fade', progress > 0.98 ? '0' : '1');
  });

  useEffect(() => {
    if (!animated) hero.current?.style.setProperty('--land-shift', '0px');
  }, [animated]);

  return hero;
}
