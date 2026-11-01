import { useState } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { Dots } from './Dots';
import { SCREEN_STEPS, stepsFor, type ScreenRow } from './screens';

/** The label above each of the two closing screens, named the way the other bands are. */
const EYEBROW: Record<'5' | '6', CopyKey> = {
  '5': 'land.screen.5.eyebrow',
  '6': 'land.screen.6.eyebrow',
};

export interface ScreenSectionProps {
  id: '5' | '6';
}

function Row({ row, open, onToggle }: { row: ScreenRow; open: boolean; onToggle: () => void }) {
  const steps = stepsFor(row);
  const detail = row.detail ? copy(row.detail) : null;

  return (
    <li className="land-srow" data-open={open ? 'yes' : 'no'}>
      <button type="button" className="land-srow__head" aria-expanded={open} onClick={onToggle}>
        <span className="land-srow__point">{copy(row.point)}</span>
        <span className="land-srow__sign" aria-hidden="true" />
      </button>

      {open ? (
        <div className="land-srow__body">
          {detail ? <p className="land-srow__detail">{detail}</p> : null}
          {steps.length > 0 ? (
            <ol className="land-srow__steps">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * One full-width screen: a label, a title, one line, and three rows that each open into the detail
 * behind them. Sections 5 and 6 share the shape, so the words live in the deck and the layout lives
 * once. Rows open one at a time, so the reader is never handed three walls of text at once.
 */
export function ScreenSection({ id }: ScreenSectionProps) {
  const screen = SCREEN_STEPS[id];
  const [open, setOpen] = useState<number | null>(null);

  const inner = (
    <div className="land-wrap">
      <div className="land-head land-head--center">
        <p className="land-eyebrow">{copy(EYEBROW[id])}</p>
        <h2 className="land-h2">{copy(screen.title)}</h2>
        <p className="land-lead">{copy(screen.line)}</p>
      </div>

      <ul className="land-srows">
        {screen.rows.map((row, index) => (
          <Row
            key={row.point}
            row={row}
            open={open === index}
            onToggle={() => setOpen(open === index ? null : index)}
          />
        ))}
      </ul>
    </div>
  );

  // Two literal class names, not one computed: the stylesheet gate rejects a class it cannot read.
  if (id === '6') {
    return (
      <section className="land-screenband land-screenband--dark land-dark" id="land-screen-6">
        <Dots />
        {inner}
      </section>
    );
  }

  return (
    <section className="land-screenband" id="land-screen-5">
      {inner}
    </section>
  );
}
