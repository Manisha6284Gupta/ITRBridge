import { copy } from '../../session/copy';
import { exportSession } from '../../session/store';
import type { ManualReviewProps } from './contract';

/** Never a dead end: every reason is shown, and both ways out are on the screen. */
export function ManualReview({ reasons, onBack, onRestart, onReload }: ManualReviewProps) {
  const exportHref = `data:application/json;charset=utf-8,${encodeURIComponent(exportSession())}`;

  return (
    <section className="stuck">
      <h2 className="stuck__title">{copy('stuck.title')}</h2>
      <p className="stuck__body">{copy('stuck.body')}</p>

      <ul className="stuck__reasons">
        {reasons.map((reason) => (
          <li key={reason} data-reason={reason}>
            {reason}
          </li>
        ))}
      </ul>

      <a className="stuck__export" href={exportHref} download="itrbridge-answers.json">
        {copy('stuck.export')}
      </a>

      <div className="stuck__ways">
        {onReload === undefined ? null : (
          <button type="button" className="stuck__back" onClick={onReload}>
            {copy('stuck.reload')}
          </button>
        )}
        <button type="button" className="stuck__back" onClick={onBack}>
          {copy('stuck.back')}
        </button>
        <button type="button" className="stuck__restart" onClick={onRestart}>
          {copy('stuck.restart')}
        </button>
      </div>
    </section>
  );
}
