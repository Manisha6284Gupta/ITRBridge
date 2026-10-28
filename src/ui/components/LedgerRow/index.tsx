import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type { ReviewRow } from '../../session/vm';
import { formatRupees } from '../MoneyFig/format';

/** Known source tags are copy; an unknown source shows its raw name so it is never lost. */
const SOURCE_KEYS: Record<string, CopyKey> = {
  ais: 'source.ais',
  bank: 'source.bank',
  broker: 'source.broker',
  engine: 'source.engine',
  form16: 'source.form16',
  manual: 'source.manual',
  prefill: 'source.prefill',
  summary: 'source.summary',
};

export interface LedgerRowProps {
  row: ReviewRow;
}

export function LedgerRow({ row }: LedgerRowProps) {
  const sourceKey = row.source === undefined ? undefined : SOURCE_KEYS[row.source];

  return (
    <div className="ledger-row" data-state={row.state} data-row-id={row.id}>
      <p className="ledger-row__label">{copy(row.labelKey)}</p>
      <p className="ledger-row__value">
        {row.paise !== undefined ? formatRupees(row.paise) : (row.text ?? '')}
      </p>
      {sourceKey ? (
        <span className="ledger-row__source">{copy(sourceKey)}</span>
      ) : row.source !== undefined ? (
        <span className="ledger-row__source">{row.source}</span>
      ) : null}
    </div>
  );
}
