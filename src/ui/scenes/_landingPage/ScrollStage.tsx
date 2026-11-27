import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { STEPS, type Step } from './data';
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
  cardRef,
}: {
  step: Step;
  index: number;
  active: boolean;
  onOpen: () => void;
  cardRef?: (node: HTMLLIElement | null) => void;
}) {
  return (
    <li
      ref={cardRef}
      className="land-stage__step" data-step={step.id} data-active={active ? 'yes' : 'no'}>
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

function StepVisual({ step, reduced }: { step: Step; reduced: boolean }) {
  return (
    <motion.div
      className="land-stage__visual"
      key={step.id}
      initial={reduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: -6 }}
      transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE.standard }}
    >
      {step.id === 'papers' ? (
        <div className="land-stage-visual land-stage-visual--papers">
          <span className="land-stage-visual__paper"><Icon name="document" />{'PDF'}</span>
          <span className="land-stage-visual__paper"><Icon name="ledger" />{'JSON'}</span>
          <span className="land-stage-visual__paper"><Icon name="chart" />{'XLSX'}</span>
          <span className="land-stage-visual__arrow">{'↓'}</span>
          <b><Icon name="check" />{copy('land.studio.ready')}</b>
        </div>
      ) : null}
      {step.id === 'map' ? (
        <div className="land-stage-visual land-stage-visual--map">
          {['ledger.grossSalary', 'ledger.tds', 'ledger.standardDeduction', 'ledger.sec80c'].map((key) => (
            <span key={key}><small>{copy(key as CopyKey)}</small><i /></span>
          ))}
        </div>
      ) : null}
      {step.id === 'rules' ? (
        <div className="land-stage-visual land-stage-visual--rules">
          <span><small>{copy('land.calc.old')}</small><i /></span>
          <span><small>{copy('land.calc.new')}</small><i /></span>
          <b>{copy('land.calc.both')}</b>
        </div>
      ) : null}
      {step.id === 'file' ? (
        <div className="land-stage-visual land-stage-visual--file">
          <span className="land-stage-visual__file"><Icon name="document" />{'ITR-1'}</span>
          <span className="land-stage-visual__seal"><Icon name="check" />{'L1 · L2 · L3'}</span>
          <b>{copy('land.demo.saved')}</b>
        </div>
      ) : null}
    </motion.div>
  );
}

/**
 * A sticky visual and four readable steps. The text never travels behind a clipped window, and the
 * active step comes from the card actually in view, so the heading and the highlighted row agree.
 */
export function ScrollStage({ pinned }: StageProps) {
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<Array<HTMLLIElement | null>>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const { reduced } = useMotionPrefs();
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const progress = useTransform(scrollYProgress, (value) => Math.min(1, Math.max(0, value)));

  useEffect(() => {
    if (!pinned || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible === undefined) return;
        const index = cards.current.findIndex((card) => card === visible.target);
        if (index >= 0) setActive(index);
      },
      { threshold: [0.35, 0.6], rootMargin: '-15% 0px -15% 0px' },
    );
    cards.current.forEach((card) => {
      if (card !== null) observer.observe(card);
    });
    return () => observer.disconnect();
  }, [pinned]);

  return (
    <div className="land-stage" data-pinned={pinned ? 'yes' : 'no'} ref={track}>
      <div className="land-stage__layout">
        <div className="land-stage__aside">
          <header className="land-stage__head">
            <p className="land-eyebrow">{copy('land.steps.eyebrow')}</p>
            <h2 className="land-h2">{copy('land.steps.title')}</h2>
            <p className="land-lead">{copy('land.steps.sub')}</p>
          </header>
          <div className="land-stage__preview" aria-live="polite">
            <AnimatePresence mode="wait">
              <StepVisual step={STEPS[active]} reduced={reduced} />
            </AnimatePresence>
          </div>
          <ProgressBar value={progress} count={STEPS.length} />
        </div>

        <ol className="land-stage__steps">
          {STEPS.map((step, index) => (
            <StepCard
              key={step.id}
              step={step}
              index={index}
              active={pinned ? active === index : true}
              onOpen={() => setOpen(index)}
              cardRef={(node) => { cards.current[index] = node; }}
            />
          ))}
        </ol>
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

function ProgressBar({ value, count }: { value: MotionValue<number>; count: number }) {
  return (
    <div className="land-stage__progress" aria-hidden="true">
      <motion.span className="land-stage__progress-fill" style={{ scaleX: value }} />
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
