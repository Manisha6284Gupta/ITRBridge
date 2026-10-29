import { motion } from 'framer-motion';
import { useMotionPrefs } from '../../motion/reduced';
import { odometerRoll } from '../../motion/variants';
import { copy } from '../../session/copy';
import type { Regime } from '../../session/vm';
import { MoneyFig } from '../MoneyFig';

export interface DynamicIslandProps {
  regime: Regime;
  taxPaise: number;
}

/**
 * The island shows an ESTIMATE of the side the user chose — never the word "final",
 * and never a payable/refund figure (that one waits for D1).
 */
export function DynamicIsland({ regime, taxPaise }: DynamicIslandProps) {
  const { reduced } = useMotionPrefs();
  const figure = <MoneyFig paise={taxPaise} />;

  return (
    <aside className="dynamic-island" data-regime={regime}>
      <p className="dynamic-island__regime">
        {copy(regime === 'old' ? 'island.regime.old' : 'island.regime.new')}
      </p>
      <p className="dynamic-island__ay">{copy('island.ay')}</p>
      <p className="dynamic-island__label">{copy('island.tax.label')}</p>
      {reduced ? (
        <p className="dynamic-island__figure" key={taxPaise}>
          {figure}
        </p>
      ) : (
        <motion.p
          className="dynamic-island__figure"
          key={taxPaise}
          variants={odometerRoll}
          initial="rest"
          animate="roll"
        >
          {figure}
        </motion.p>
      )}
      <p className="dynamic-island__badge">{copy('island.estimate.badge')}</p>
      <p className="dynamic-island__note">{copy('island.estimate.note')}</p>
    </aside>
  );
}
