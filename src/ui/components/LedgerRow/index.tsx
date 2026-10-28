import { copy } from '../../session/copy';
import type { ReviewRow } from '../../session/vm';
import { formatRupees } from '../MoneyFig/format';
import { sourceTagLabel } from '../sourceTag';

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
      {row.source === undefined ? null : (
        <span className="ledger-row__source">{sourceTagLabel(row.source)}</span>
      )}
    </div>
  );
}
