import { copy } from '../../session/copy';
import { humanMessage } from '../../session/messages';
import type { FixTheseProps } from './contract';

/** Must fix blocks the file; Please check only asks for a tick. Nothing here changes the JSON. */
export function FixThese({
  mustFix,
  pleaseCheck,
  acknowledged,
  onAcknowledge,
  onNext,
  onBack,
  onOpenDetails,
}: FixTheseProps) {
  const unacknowledged = pleaseCheck.filter((item) => !acknowledged.includes(item)).length;
  const blocked = mustFix.length > 0 || unacknowledged > 0;

  return (
    <section className="fix">
      <h1 className="fix__title">{copy('fix.title')}</h1>
      <p className="fix__intro">{copy('fix.intro')}</p>

      {mustFix.length === 0 ? null : (
        <section className="fix-list" data-kind="must">
          <h2 className="fix-list__title">{copy('fix.must')}</h2>
          <ul className="fix-list__items">
            {mustFix.map((item) => (
              <li className="fix-list__item" key={item}>
                {humanMessage(item)}
                {item === copy('fix.refundBank') && onOpenDetails !== undefined ? (
                  <button type="button" className="fix-list__link" onClick={onOpenDetails}>
                    {copy('section.details.title')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {pleaseCheck.length === 0 ? null : (
        <section className="fix-list" data-kind="please">
          <h2 className="fix-list__title">{copy('fix.please')}</h2>
          <ul className="fix-list__items">
            {pleaseCheck.map((item) => (
              <li className="fix-list__item" key={item}>
                <label className="fix-list__check">
                  <input
                    type="checkbox"
                    checked={acknowledged.includes(item)}
                    onChange={() => onAcknowledge(item)}
                  />
                  <span>{humanMessage(item)}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mustFix.length === 0 && pleaseCheck.length === 0 ? (
        <p className="fix__nothing">{copy('fix.nothing')}</p>
      ) : null}

      <div className="fix__actions">
        <button type="button" className="fix__back" onClick={onBack}>
          {copy('action.back')}
        </button>
        <button type="button" className="fix__next" onClick={onNext} disabled={blocked}>
          {copy('action.continue')}
        </button>
      </div>
    </section>
  );
}
