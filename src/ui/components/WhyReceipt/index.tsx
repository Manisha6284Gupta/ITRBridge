import { useState } from 'react';
import type { ExplanationRef } from '../../../modules/types';
import { copy } from '../../session/copy';
import { WhyDrawer } from '../WhyDrawer';
import { FlagLine, fill, ruleFor } from './why';

/** Spec §8: chains up to four lines stay inline; longer ones escalate to the drawer. */
export const INLINE_LINES = 4;

export interface WhyReceiptProps {
  explanation: ExplanationRef;
}

export function WhyReceipt({ explanation }: WhyReceiptProps) {
  const [open, setOpen] = useState(false);
  const rule = ruleFor(explanation.ruleId);
  const escalate = explanation.inputs.length > INLINE_LINES;

  return (
    <div className="why-receipt">
      <p className="why-receipt__title">{rule.title}</p>

      {escalate ? (
        <button type="button" className="why-receipt__link" onClick={() => setOpen(true)}>
          {copy('why.showWork')}
        </button>
      ) : (
        <ol className="why-receipt__lines">
          {rule.steps.map((step) => (
            <li key={step}>{fill(step, explanation)}</li>
          ))}
        </ol>
      )}

      <FlagLine flags={explanation.flags} />

      {open && <WhyDrawer explanation={explanation} onClose={() => setOpen(false)} />}
    </div>
  );
}
