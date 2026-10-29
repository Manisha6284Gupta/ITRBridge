import { copy } from '../../session/copy';
import type { ReviewRow } from '../../session/vm';
import { formatRupees } from '../MoneyFig/format';
import { sourceTagLabel } from '../sourceTag';
import { WhyReceipt } from '../WhyReceipt';
import { FlagLine } from '../WhyReceipt/why';

export interface LedgerRowProps {
  row: ReviewRow;
}

export function LedgerRow({ row }: LedgerRowProps) {
  return (
    <div className="ledger-row" data-state={row.state} data-row-id={row.id}>
      <p className="ledger-row__label">{copy(row.labelKey)}</p>
      <p className="ledger-row__value">
        {row.paise !== undefined ? formatRupees(row.paise) : (row.text ?? '')}
      </p>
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
