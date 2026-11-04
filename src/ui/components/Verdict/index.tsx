import { useState } from 'react';
import { copy } from '../../session/copy';
import type { FormKey } from '../../scenes/_contract';
import { reasonKey, type VerdictProps } from './contract';

export function verdictLine(form: FormKey): string {
  return copy('verdict.line', { form });
}

export function Verdict({ form, reasons }: VerdictProps) {
  const [open, setOpen] = useState(false);
  return (
    <section className="verdict">
      <p className="verdict__line">{verdictLine(form)}</p>
      {reasons.length === 0 ? (
        <p className="verdict__none">{copy('verdict.whyNone')}</p>
      ) : (
        <>
          <button type="button" className="verdict__why" onClick={() => setOpen(!open)}>
            {copy('verdict.why')}
          </button>
          {open ? (
            <ul className="verdict__reasons">
              {reasons.map((reason) => (
                <li key={reason}>{copy(reasonKey(reason))}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
