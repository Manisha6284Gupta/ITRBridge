import { copy } from '../../session/copy';
import type { Regime } from '../../session/vm';
import { MoneyFig } from '../MoneyFig';

export interface ContextRailProps {
  regime: Regime;
  taxPaise: number;
  /** The plain name of the side currently shown, so the rail never invents its own wording. */
  regimeLabel: string;
  onSwap: () => void;
  /** Opens the document workspace. Left out when the caller has nowhere to send the person yet. */
  onUpload?: () => void;
}

/**
 * The right-hand rail at wide desktop. It is the honest replacement for the floating island: the
 * same estimate, sitting beside the work instead of over it.
 *
 * Two rules the island already kept, kept here:
 * - The word is "estimate", never "final".
 * - No refund or payable figure: those wait on the money rows still open in the deferred list.
 */
export function ContextRail({ regime, taxPaise, regimeLabel, onSwap, onUpload }: ContextRailProps) {
  return (
    <aside className="context-rail" aria-label={copy('island.tax.label')}>
      <section className="context-rail__card">
        <p className="context-rail__eyebrow">{copy('island.ay')}</p>
        <p className="context-rail__regime" data-regime={regime}>
          {regimeLabel}
        </p>
        <p className="context-rail__label">{copy('island.tax.label')}</p>
        <p className="context-rail__figure">
          <MoneyFig paise={taxPaise} />
        </p>
        <p className="context-rail__badge">{copy('island.estimate.badge')}</p>
        <p className="context-rail__note">{copy('island.estimate.note')}</p>
      </section>

      <div className="context-rail__actions">
        <button type="button" className="context-rail__button" onClick={onSwap}>
          {copy('rail.switch', {
            regime: copy(regime === 'old' ? 'island.regime.new' : 'island.regime.old'),
          })}
        </button>
        {onUpload === undefined ? null : (
          <button type="button" className="context-rail__button" onClick={onUpload}>
            {copy('rail.upload')}
          </button>
        )}
      </div>

      <p className="context-rail__privacy">{copy('rail.privacy')}</p>
    </aside>
  );
}
