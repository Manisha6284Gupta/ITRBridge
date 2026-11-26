import { Icon } from '../../components/Icon';
import { copy } from '../../session/copy';
import { humanMessage } from '../../session/messages';
import { fixTarget, type FixTheseProps } from './contract';

/** Must fix blocks the file; Please check only asks for a tick. Nothing here changes the JSON. */
export function FixThese({
  mustFix,
  pleaseCheck,
  acknowledged,
  onAcknowledge,
  onNext,
  onBack,
  onOpenDetails,
  onFix,
}: FixTheseProps) {
  const unacknowledged = pleaseCheck.filter((item) => !acknowledged.includes(item)).length;
  const blocked = mustFix.length > 0 || unacknowledged > 0;

  function fixButton(item: string) {
    const target = fixTarget(item);
    if (target === null || onFix === undefined) return null;
    return (
      <button
        type="button"
        className="fix-list__fix"
        onClick={() => onFix(target.section, target.field)}
      >
        <Icon name="chevron" />
        {copy('fix.fixNow')}
      </button>
    );
  }

  return (
    <section className="fix">
      <h1 className="fix__title">{copy('fix.title')}</h1>
      <p className="fix__intro">{copy('fix.intro')}</p>

      {mustFix.length === 0 ? null : (
        <section className="fix-list" data-kind="must">
          <h2 className="fix-list__title">{copy('fix.must')}</h2>
          <ul className="fix-list__items">
            {mustFix.map((item) => (
              <li className="fix-list__item" data-tone="error" key={item}>
                <span className="fix-list__icon" aria-hidden="true"><Icon name="info" /></span>
                <span className="fix-list__message">{humanMessage(item)}</span>
                {fixButton(item)}
                {item === copy('fix.refundBank') && onFix === undefined && onOpenDetails !== undefined ? (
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
              <li className="fix-list__item" data-tone="warn" key={item}>
                <span className="fix-list__icon" aria-hidden="true"><Icon name="flag" /></span>
                <label className="fix-list__check">
                  <input
                    type="checkbox"
                    checked={acknowledged.includes(item)}
                    onChange={() => onAcknowledge(item)}
                  />
                  <span>{humanMessage(item)}</span>
                </label>
                {fixButton(item)}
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
          <Icon name="check" />
          {copy('action.continue')}
        </button>
      </div>
    </section>
  );
}
