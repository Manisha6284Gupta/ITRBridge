import { motion } from 'framer-motion';
import { copy } from '../../session/copy';
import { figureWrite } from '../../motion/variants';
import type { ReviewRow } from '../../session/vm';
import { formatRupees } from '../MoneyFig/format';
import { sourceTagLabel } from '../sourceTag';
import { WhyReceipt } from '../WhyReceipt';
import { FlagLine } from '../WhyReceipt/why';

export interface LedgerRowProps {
  row: ReviewRow;
  /** Read once by the screen; a reduced visitor gets the plain paragraph, unbound. */
  reduced?: boolean;
}

export function LedgerRow({ row, reduced = false }: LedgerRowProps) {
  const value = row.paise !== undefined ? formatRupees(row.paise) : (row.text ?? '');
  // Keyed on its own value: sealing a row changes state, not paise, so the figure stays put.
  const figureKey = row.paise ?? row.text ?? '';

  return (
    <div className="ledger-row" data-state={row.state} data-row-id={row.id}>
      <p className="ledger-row__label">{copy(row.labelKey)}</p>
      {reduced ? (
        <p className="ledger-row__value" key={figureKey}>
          {value}
        </p>
      ) : (
        <motion.p
          className="ledger-row__value"
          key={figureKey}
          variants={figureWrite}
          initial="hidden"
          animate="visible"
        >
          {value}
        </motion.p>
      )}
      {row.dates === undefined ? null : (
        <p className="ledger-row__dates">
          <span className="ledger-row__date">
            {copy('ledger.acquired')} <time dateTime={row.dates.acquired}>{row.dates.acquired}</time>
          </span>
          <span className="ledger-row__date">
            {copy('ledger.transferred')}{' '}
            <time dateTime={row.dates.transferred}>{row.dates.transferred}</time>
          </span>
        </p>
      )}
      {row.source === undefined ? null : (
        <span className="ledger-row__source">{sourceTagLabel(row.source)}</span>
      )}
      {row.explanation === undefined ? null : <WhyReceipt explanation={row.explanation} />}
      <FlagLine flags={row.flags} />
    </div>
  );
}
