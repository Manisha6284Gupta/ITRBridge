import { AnimatePresence, motion } from 'framer-motion';
import { useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { formatRupees } from '../../components/MoneyFig/format';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';

type StudioPaper = {
  id: 'form16' | 'prefill' | 'broker' | 'ais';
  name: CopyKey;
  format: string;
  icon: string;
  rows: Array<{ label: CopyKey; value: number | string }>;
};

const PAPERS: readonly StudioPaper[] = [
  {
    id: 'form16',
    name: 'source.form16',
    format: 'PDF',
    icon: 'document',
    rows: [
      { label: 'ledger.grossSalary', value: 255_798_300 },
      { label: 'ledger.tds', value: 48_374_000 },
    ],
  },
  {
    id: 'prefill',
    name: 'source.prefill',
    format: 'JSON',
    icon: 'ledger',
    rows: [
      { label: 'ledger.grossSalary', value: 125_000_000 },
      { label: 'ledger.standardDeduction', value: 7_500_000 },
    ],
  },
  {
    id: 'broker',
    name: 'source.broker',
    format: 'XLSX',
    icon: 'chart',
    rows: [
      { label: 'land.studio.trades', value: 12 },
      { label: 'ledger.sharesOnlyTotal', value: 1_022_052 },
    ],
  },
  {
    id: 'ais',
    name: 'source.ais',
    format: 'CSV',
    icon: 'bank',
    rows: [
      { label: 'ledger.savingsInterest', value: 500_000 },
      { label: 'ledger.fdInterest', value: 1_200_000 },
      { label: 'ledger.dividend', value: 300_000 },
    ],
  },
];

/** A living paper-to-return example. Every figure comes from a checked fixture or golden case. */
export function HeroStudio() {
  const { reduced } = useMotionPrefs();
  const [active, setActive] = useState<StudioPaper>(PAPERS[0]);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = PAPERS.findIndex((paper) => paper.id === active.id);
  const percent = Math.round((active.rows.length / 3) * 100);

  function choose(next: number): void {
    const wrapped = (next + PAPERS.length) % PAPERS.length;
    setActive(PAPERS[wrapped]);
    tabs.current[wrapped]?.focus();
  }

  return (
    <div className="land-studio">
      <div className="land-studio__papers" role="tablist" aria-label={copy('land.studio.pick')}>
        {PAPERS.map((paper, paperIndex) => (
          <button
            key={paper.id}
            ref={(node) => { tabs.current[paperIndex] = node; }}
            id={`land-studio-tab-${paper.id}`}
            type="button"
            role="tab"
            className="land-studio__paper"
            data-selected={paper.id === active.id ? 'true' : 'false'}
            aria-selected={paper.id === active.id}
            aria-controls="land-studio-panel"
            aria-label={copy(paper.name)}
            tabIndex={paper.id === active.id ? 0 : -1}
            onClick={() => setActive(paper)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') choose(paperIndex + 1);
              else if (event.key === 'ArrowLeft') choose(paperIndex - 1);
              else if (event.key === 'Home') choose(0);
              else if (event.key === 'End') choose(PAPERS.length - 1);
              else return;
              event.preventDefault();
            }}
          >
            <span className="land-studio__paper-icon"><Icon name={paper.icon} /></span>
            <span>
              <b>{copy(paper.name)}</b>
              <small>{paper.format}</small>
            </span>
          </button>
        ))}
      </div>

      <div
        className="land-studio__board"
        id="land-studio-panel"
        role="tabpanel"
        aria-labelledby={`land-studio-tab-${active.id}`}
      >
        <svg className="land-studio__wires" viewBox="0 0 600 360" aria-hidden="true">
          <motion.path
            d="M110 92 C210 92 210 180 300 180"
            pathLength="100"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE.standard }}
          />
          <motion.path
            d="M490 92 C390 92 390 180 300 180"
            pathLength="100"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0 : DURATION.slow, delay: reduced ? 0 : 0.08, ease: EASE.standard }}
          />
          <motion.path
            d="M110 286 C210 286 210 180 300 180"
            pathLength="100"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0 : DURATION.slow, delay: reduced ? 0 : 0.16, ease: EASE.standard }}
          />
        </svg>

        <div className="land-studio__back" aria-hidden="true">
          <Icon name="ledger" /><span>Portal download</span><small>JSON</small>
        </div>

        <motion.div
          className="land-studio__sheet"
          data-paper={active.id}
          key={active.id}
          initial={reduced ? false : { opacity: 0, scale: 0.96, rotate: -2 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE.standard }}
        >
          <div className="land-studio__sheet-head">
            <Icon name={active.icon} />
            <span>{copy(active.name)}</span>
            <small>{active.format}</small>
          </div>
          <div className="land-studio__sheet-lines" aria-hidden="true">
            <i /><i /><i /><i />
          </div>
          {!reduced ? <motion.span
            className="land-studio__scan"
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: [0, 92, 0], opacity: [0, 0.8, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' }}
          /> : null}
        </motion.div>

        <div className="land-studio__return">
          <div className="land-studio__return-head">
            <span>{copy('app.name')}</span>
            <span className="land-studio__saved"><Icon name="check" />{copy('land.demo.saved')}</span>
          </div>
          <p className="land-studio__path">{copy('land.demo.path')}</p>
          <div className="land-studio__return-body">
            <div className="land-studio__rail" aria-hidden="true">
              <span className="land-studio__rail-done"><Icon name="check" />{copy('land.demo.step.bank')}</span>
              <span className="land-studio__rail-active">{copy('land.demo.step.income')}</span>
              <span>{copy('land.demo.step.savings')}</span>
              <span>{copy('land.demo.step.review')}</span>
            </div>
            <div className="land-studio__content" aria-live="polite">
              <div className="land-studio__content-head">
                <div><small>{copy('land.demo.step.income')}</small><b>{copy(active.name)}</b></div>
                <span>{active.format}</span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  className="land-studio__fields"
                  key={active.id}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: reduced ? 0 : DURATION.fast }}
                >
                  {active.rows.map((row) => (
                    <div className="land-studio__field" key={row.label}>
                      <span>{copy(row.label, row.label === 'land.studio.trades' ? { count: row.value } : {})}</span>
                      <b>{typeof row.value === 'number' && row.label !== 'land.studio.trades' ? formatRupees(row.value) : row.value}</b>
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
              <div className="land-studio__source"><Icon name="check" />{copy('land.studio.ready')}</div>
            </div>
          </div>
          <div className="land-studio__progress">
            <span>
              <motion.span
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: active.rows.length / 3 }}
                transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE.standard }}
              />
            </span>
            <b>{percent}%</b>
          </div>
        </div>

        <div className="land-studio__proof"><Icon name="check" />{copy('land.studio.proof')}</div>
      </div>
      <p className="land-studio__local">
        <Icon name="lock" />{copy('land.studio.local')}<b>{copy('land.screen.zero')}</b>
      </p>
    </div>
  );
}
