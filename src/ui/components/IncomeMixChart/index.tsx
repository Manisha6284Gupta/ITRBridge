import { motion } from 'framer-motion';
import { useMotionPrefs } from '../../motion/reduced';
import { formatRupees } from '../MoneyFig/format';

export interface IncomeSegment {
  id: string;
  label: string;
  valuePaise: number;
}

export interface IncomeMixChartProps {
  label: string;
  segments: readonly IncomeSegment[];
}

const STROKES = [
  'var(--ledger-seal)',
  'var(--ledger-gold)',
  'var(--ledger-seal-text)',
  'var(--ledger-ink-2)',
  'var(--ledger-hairline)',
] as const;

/** A pure SVG donut: no chart package and no money maths beyond integer shares. */
export function IncomeMixChart({ label, segments }: IncomeMixChartProps) {
  const { reduced } = useMotionPrefs();
  const positive = segments.filter((segment) => segment.valuePaise > 0);
  const total = positive.reduce((sum, segment) => sum + segment.valuePaise, 0);
  let offset = 0;

  return (
    <div className="income-mix">
      <svg className="income-mix__svg" viewBox="0 0 120 120" role="img" aria-label={label}>
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke="var(--ledger-surface-muted)"
          strokeWidth="14"
        />
        {total === 0
          ? null
          : positive.map((segment, index) => {
              const share = (segment.valuePaise / total) * 100;
              const dash = `${share} ${100 - share}`;
              const currentOffset = offset;
              offset += share;
              return (
                <motion.circle
                  key={segment.id}
                  data-segment={segment.id}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke={STROKES[index % STROKES.length]}
                  strokeWidth="14"
                  pathLength="100"
                  strokeDasharray={dash}
                  strokeDashoffset={-currentOffset}
                  transform="rotate(-90 60 60)"
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: reduced ? 0 : 0.3 }}
                />
              );
            })}
      </svg>
      <ul className="income-mix__legend">
        {positive.map((segment) => (
          <li key={segment.id}>
            <span>{segment.label}</span>
            <span>{formatRupees(segment.valuePaise)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
