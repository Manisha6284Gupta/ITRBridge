import { useEffect } from 'react';
import type { ExplanationRef } from '../../../modules/types';
import { copy } from '../../session/copy';
import { formatRupees } from '../MoneyFig/format';
import { FlagLine, fill, labelFor, ruleFor, sourceFor } from '../WhyReceipt/why';

export interface WhyDrawerProps {
  explanation: ExplanationRef;
  onClose: () => void;
}

export function WhyDrawer({ explanation, onClose }: WhyDrawerProps) {
  const rule = ruleFor(explanation.ruleId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="why-scrim" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={rule.title}
        className="why-drawer"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="why-drawer__head">
          <p className="why-drawer__title">{rule.title}</p>
          <button type="button" className="why-drawer__close" aria-label={copy('why.close')} onClick={onClose}>
            ×
          </button>
        </header>

        <ol className="why-drawer__steps">
          {rule.steps.map((step) => (
            <li key={step}>{fill(step, explanation)}</li>
          ))}
        </ol>

        <dl className="why-drawer__inputs">
          {explanation.inputs.map((input) => (
            <div key={input.key} className="why-drawer__input">
              <dt>{labelFor(input.key)}</dt>
              <dd>
                {formatRupees(input.valuePaise)}
                <span className="why-drawer__source">{sourceFor(input.source)}</span>
              </dd>
            </div>
          ))}
        </dl>

        <FlagLine flags={explanation.flags} />

        {rule.curious.length > 0 && (
          <details className="why-drawer__curious">
            <summary>{copy('why.curious')}</summary>
            <ul>
              {rule.curious.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
