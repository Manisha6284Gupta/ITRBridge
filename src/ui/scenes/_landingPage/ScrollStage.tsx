import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef, useState, useEffect } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { STEPS, stepAt, type Step } from './data';
import { StepPopup } from './StepPopup';

export interface StageProps {
  /** False turns the stage into four plain cards: reduced motion, or the config switch. */
  pinned: boolean;
}

function StepCard({
  step,
  index,
  active,
  onOpen,
}: {
  step: Step;
  index: number;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="land-stage__step" data-step={step.id} data-active={active ? 'yes' : 'no'}>
      <span className="land-stage__num" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="land-stage__body">
        <h3 className="land-stage__title">{copy(step.title)}</h3>
        <p className="land-stage__why">{copy(step.why)}</p>
        <button type="button" className="land-stage__more" onClick={onOpen} aria-haspopup="dialog">
          {copy('land.stage.more')}
        </button>
      </div>
    </li>
  );
}

/**
 * The reference's scroll idea: the section is taller than the screen, the panel inside sticks,
 * and one figure tracks how far the reader has travelled. Nothing is animated per frame except
 * the one MotionValue, so a slow phone stays smooth.
 */
export function ScrollStage({ pinned }: StageProps) {
  const track = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const bar = useTransform(scrollYProgress, (value) => `${Math.round(stepPercent(value))}%`);

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    if (!pinned) return;
    const next = stepAt(value);
    setActive((current) => (current === next ? current : next));

    // The heading stays put; the four steps travel up through the window below it. The window's
    // own height is measured from the space the heading leaves, so the steps never ride over it
    // and the last step can always reach the bottom.
    const steps = list.current;
    const windowEl = steps?.parentElement;
    if (!steps || !windowEl) return;

    const travel = Math.max(0, steps.scrollHeight - windowEl.clientHeight);
    steps.style.setProperty('--land-stage-shift', `${Math.round(value * travel)}px`);
  });

  // The room under the heading, so the window clips exactly there. Measured after layout, and
  // again whenever the panel resizes, because the heading height depends on the font and width.
  useEffect(() => {
    const steps = list.current;
    const windowEl = steps?.parentElement;
    const panel = windowEl?.closest<HTMLElement>('.land-stage__panel');
    if (!windowEl || !panel) return;

    const measure = () => {
      const room = panel.clientHeight - (windowEl.getBoundingClientRect().top - panel.getBoundingClientRect().top) - 24;
      windowEl.style.setProperty('--land-stage-room', `${Math.max(120, Math.round(room))}px`);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  const steps = (
    <ol className="land-stage__steps" ref={list}>
      {STEPS.map((step, index) => (
        <StepCard
          key={step.id}
          step={step}
          index={index}
          active={pinned ? active === index : true}
          onOpen={() => setOpen(index)}
        />
      ))}
    </ol>
  );

  return (
    <div className="land-stage" data-pinned={pinned ? 'yes' : 'no'} ref={track}>
      <div className="land-stage__hold">
        <div className="land-stage__panel">
          <header className="land-stage__head">
            <p className="land-eyebrow">{copy('land.steps.eyebrow')}</p>
            <h2 className="land-h2">{copy('land.steps.title')}</h2>
            <p className="land-lead">{copy('land.steps.sub')}</p>
            {pinned ? <p className="land-stage__hint">{copy('land.stage.hint')}</p> : null}
          </header>

          {pinned ? <ProgressBar value={bar} count={STEPS.length} /> : null}
          <div className="land-stage__window">{steps}</div>
        </div>
      </div>

      {open === null ? null : (
        <StepPopup
          step={STEPS[open]}
          onClose={() => setOpen(null)}
          onBack={() => setOpen((current) => (current === null ? null : (current + STEPS.length - 1) % STEPS.length))}
          onNext={() => setOpen((current) => (current === null ? null : (current + 1) % STEPS.length))}
        />
      )}
    </div>
  );
}

function ProgressBar({ value, count }: { value: MotionValue<string>; count: number }) {
  return (
    <div className="land-stage__progress" aria-hidden="true">
      <motion.span className="land-stage__progress-fill" style={{ width: value }} />
      <span className="land-stage__progress-count">{String(count).padStart(2, '0')}</span>
    </div>
  );
}

/** Progress across the pinned track, as a percentage of the four steps. */
export function stepPercent(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.min(100, Math.max(0, progress * 100));
}

export type { CopyKey };
