import { copy } from '../../session/copy';
import type { StartProps } from './contract';

/** The first screen: one question and two answers. Nothing else, so no answer can be ignored (S1). */
export function Start({ onPapers, onEmpty }: StartProps) {
  return (
    <section className="start">
      <h1 className="start__question">{copy('start.question')}</h1>
      <p className="start__hint">{copy('start.hint')}</p>
      <div className="start__answers">
        <button type="button" className="start__answer" data-door="papers" onClick={onPapers}>
          {copy('door.papers')}
        </button>
        <button type="button" className="start__answer" data-door="empty" onClick={onEmpty}>
          {copy('door.empty')}
        </button>
      </div>
    </section>
  );
}
