import { useEffect, useRef } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type { Step } from './data';

export interface StepPopupProps {
  step: Step;
  onClose: () => void;
  onBack: () => void;
  onNext: () => void;
}

interface GroupProps {
  title: CopyKey;
  lines: CopyKey[];
  tone: 'give' | 'read' | 'write' | 'refuse';
}

function Group({ title, lines, tone }: GroupProps) {
  return (
    <section className="land-pop__group" data-tone={tone}>
      <h3 className="land-pop__group-title">{copy(title)}</h3>
      <ul className="land-pop__list">
        {lines.map((line) => (
          <li key={line} className="land-pop__item">
            {copy(line)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The detail panel over the pinned step. It carries four groups at once, because the question a
 * reader has at this point is "what does this step actually do", not "one more line, please".
 */
export function StepPopup({ step, onClose, onBack, onNext }: StepPopupProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="land-pop" role="presentation" onMouseDown={onClose}>
      <div
        className="land-pop__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="land-pop-title"
        tabIndex={-1}
        ref={panel}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="land-pop__head">
          <p className="land-pop__eyebrow">{copy('land.stage.step')}</p>
          <h2 className="land-pop__title" id="land-pop-title">
            {copy(step.title)}
          </h2>
          <button
            type="button"
            className="land-pop__close"
            aria-label={copy('land.popup.close')}
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="land-pop__grid">
          <Group title="land.popup.give" lines={step.give} tone="give" />
          <Group title="land.popup.read" lines={step.read} tone="read" />
          <Group title="land.popup.write" lines={step.write} tone="write" />
          <Group title="land.popup.refuse" lines={step.refuse} tone="refuse" />
        </div>

        <footer className="land-pop__foot">
          <button type="button" className="land-pop__nav" onClick={onBack}>
            {copy('action.back')}
          </button>
          <button type="button" className="land-pop__nav" onClick={onNext}>
            {copy('action.continue')}
          </button>
        </footer>
      </div>
    </div>
  );
}
