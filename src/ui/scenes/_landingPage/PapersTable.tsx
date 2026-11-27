import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import { guideFor, type GuideId } from '../docGuides/contract';
import { PAPERS, type Paper } from './papers';

const FORMAT: Record<Paper['id'], string> = {
  form16: 'PDF',
  prefill: 'JSON',
  broker: 'XLSX',
  ais: 'CSV',
  '26as': 'PDF',
  bankInterest: 'PDF',
  form12bb: 'PDF',
  deductions: 'PDF',
};

const ICON: Record<Paper['id'], string> = {
  form16: 'document',
  prefill: 'ledger',
  broker: 'chart',
  ais: 'bank',
  '26as': 'receipt',
  bankInterest: 'bank',
  form12bb: 'roof',
  deductions: 'shield',
};

/** Where each paper comes from, as a living document deck rather than a static table. */
export function PapersTable() {
  const { reduced } = useMotionPrefs();
  const [open, setOpen] = useState<GuideId>(PAPERS[0].guide);
  const paper = PAPERS.find((entry) => entry.guide === open) ?? PAPERS[0];
  const guide = guideFor(paper.guide);
  const index = PAPERS.findIndex((entry) => entry.guide === paper.guide);

  return (
    <div className="land-paperdeck">
      <div className="land-paperdeck__tabs" role="tablist" aria-label={copy('land.papers.title')}>
        {PAPERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            className="land-paperdeck__tab"
            data-selected={entry.guide === open ? 'true' : 'false'}
            aria-selected={entry.guide === open}
            onClick={() => setOpen(entry.guide)}
          >
            <span className="land-paperdeck__icon"><Icon name={ICON[entry.id]} /></span>
            <span>
              <b>{copy(entry.name)}</b>
              <small>{FORMAT[entry.id]}</small>
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          className="land-paperdeck__panel"
          key={paper.id}
          role="tabpanel"
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE.standard }}
        >
          <div className="land-paperdeck__preview">
            <div className="land-paperdeck__sheet">
              <div className="land-paperdeck__sheet-head">
                <Icon name={ICON[paper.id]} />
                <span>{copy(paper.name)}</span>
                <small>{FORMAT[paper.id]}</small>
              </div>
              <div className="land-paperdeck__lines" aria-hidden="true"><i /><i /><i /><i /></div>
              <div className="land-paperdeck__gives">
                <small>{copy('land.papers.col.gives')}</small>
                <b>{copy(paper.gives)}</b>
              </div>
            </div>
            <span className="land-paperdeck__count">
              {String(index + 1).padStart(2, '0')} / {String(PAPERS.length).padStart(2, '0')}
            </span>
          </div>

          <div className="land-paperdeck__guide">
            <p className="land-eyebrow">{copy('land.papers.open')}</p>
            <h3>{guide.title}</h3>
            <p className="land-paperdeck__intro">{guide.intro}</p>
            <ol className="land-paperdeck__steps">
              {guide.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
            <a className="land-btn land-btn--primary" href="/app">
              {copy('land.hero.start')}
            </a>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
