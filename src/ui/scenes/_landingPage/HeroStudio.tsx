import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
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
  const index = PAPERS.findIndex((paper) => paper.id === active.id);

  return (
    <div className="land-studio">
      <div className="land-studio__papers" role="tablist" aria-label={copy('land.studio.pick')}>
        {PAPERS.map((paper) => (
          <button
            key={paper.id}
            type="button"
            role="tab"
            className="land-studio__paper"
            data-selected={paper.id === active.id ? 'true' : 'false'}
            aria-selected={paper.id === active.id}
            aria-label={copy(paper.name)}
            onClick={() => setActive(paper)}
          >
            <span className="land-studio__paper-icon"><Icon name={paper.icon} /></span>
            <span>
              <b>{copy(paper.name)}</b>
              <small>{paper.format}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="land-studio__board">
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
            <div className="land-studio__ring" aria-hidden="true">
              <svg viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--land-line)" strokeWidth="10" />
                <motion.circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="var(--land-accent)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray="326.7"
                  initial={reduced ? false : { strokeDashoffset: 326.7 }}
                  animate={{ strokeDashoffset: 326.7 * (1 - (active.rows.length / 3)) }}
                  transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE.standard }}
                  transform="rotate(-90 60 60)"
                />
              </svg>
              <b>{Math.round((active.rows.length / 3) * 100)}%</b>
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
          </div>
          <div className="land-studio__status">
            <span className="land-studio__status-dot" />
            {copy('land.studio.ready')}
            <small>{String(index + 1).padStart(2, '0')} / {String(PAPERS.length).padStart(2, '0')}</small>
          </div>
        </div>
      </div>
      <p className="land-studio__local"><Icon name="lock" />{copy('land.studio.local')}</p>
    </div>
  );
}
