import { sourceTagLabel } from '../../components/sourceTag';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { useSession } from '../../session/store';
import { toExtractionVM, type ExtractionProps, type ReceiptGroupKey } from './contract';

const GROUP_KEYS: Record<ReceiptGroupKey, CopyKey> = {
  conflicts: 'receipt.conflicts',
  prefill: 'receipt.prefill',
  warnings: 'receipt.warnings',
};

/** What came out of the papers — only what the pipeline actually recorded. */
export function Extraction({ onGuides }: ExtractionProps) {
  const session = useSession();

  if (!session.result) {
    return (
      <section className="receipt receipt--empty">
        <h2 className="receipt__title">{copy('receipt.empty.title')}</h2>
        <p className="receipt__body">{copy('receipt.empty.body')}</p>
        <button type="button" className="receipt__guides" onClick={onGuides}>
          {copy('receipt.guides')}
        </button>
      </section>
    );
  }

  const vm = toExtractionVM(session.result);

  return (
    <section className="receipt">
      {vm.clean && <p className="receipt__clean">{copy('receipt.clean')}</p>}

      {vm.groups.map((group) => (
        <section
          key={group.key}
          className="receipt__group"
          data-group={group.key}
          data-count={group.rows.length}
        >
          <h3 className="receipt__group-title">{copy(GROUP_KEYS[group.key])}</h3>
          <ul className="receipt__rows">
            {group.rows.map((row) => (
              <li key={row.id} className="receipt__row">
                <p className="receipt__label">{row.label}</p>
                {row.tag === undefined ? null : (
                  <span className="receipt__tag" data-source={row.tag.source}>
                    <span className="receipt__tag-label">{sourceTagLabel(row.tag.source)}</span>
                    {row.tag.value === '' ? null : (
                      <span className="receipt__tag-value">{row.tag.value}</span>
                    )}
                  </span>
                )}
                {row.other === undefined ? null : (
                  <span className="receipt__tag" data-source={row.other.source}>
                    <span className="receipt__tag-label">{sourceTagLabel(row.other.source)}</span>
                    <span className="receipt__tag-value">{row.other.value}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
