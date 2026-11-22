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

      <div className="start__strip">
        <section className="start__needs">
          <h2 className="start__strip-title">{copy('start.need.title')}</h2>
          <ul className="start__need-list">
            <li className="start__need">{copy('start.need.pan')}</li>
            <li className="start__need">{copy('start.need.form16')}</li>
            <li className="start__need">{copy('start.need.bank')}</li>
            <li className="start__need">{copy('start.need.prefill')}</li>
          </ul>
          <p className="start__need-skip">{copy('start.need.skip')}</p>
        </section>

        <details className="start__how">
          <summary>{copy('start.how')}</summary>
          <p className="start__how-title">{copy('start.how.steps')}</p>
          <ol className="start__how-list">
            <li>{copy('start.how.one')}</li>
            <li>{copy('start.how.two')}</li>
            <li>{copy('start.how.three')}</li>
          </ol>
        </details>

        <p className="start__trust">{copy('start.trust')}</p>
      </div>
    </section>
  );
}
