import { useEffect, useRef } from 'react';
import { LedgerRow } from '../../components/LedgerRow';
import { formatRupees } from '../../components/MoneyFig/format';
import { SealButton } from '../../components/SealButton';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import { saveSession, useSession } from '../../session/store';
import { applySeals } from '../../session/vm';
import { Verdict } from '../../components/Verdict';
import { orderChapters, type ReviewProps } from './contract';

/** The ledger: one chapter per head the form composes, every row carrying its origin. */
export function Review({
  form,
  chapters,
  reasons = [],
  onEdit,
  paused = [],
  onOpenSection,
  onBack,
  taxChangePaise = null,
  summaries = [],
}: ReviewProps) {
  const session = useSession();
  // One read for the whole screen: the hook writes an attribute on <html> on mount.
  const { reduced } = useMotionPrefs();
  const ordered = orderChapters(form, chapters);
  const marked = useRef(false);

  useEffect(() => {
    if (marked.current || session.confirmed.reviewed) return;
    marked.current = true;
    void saveSession({ confirmed: { ...session.confirmed, reviewed: true } });
  }, [session.confirmed]);

  async function seal(rowId: string): Promise<void> {
    await saveSession({ sealedRows: [...new Set([...session.sealedRows, rowId])] });
  }

  return (
    <section className="review" data-form={form}>
      <Verdict form={form} reasons={reasons} />

      {taxChangePaise === null || taxChangePaise === 0 ? null : (
        <p className="review__change" data-change={taxChangePaise > 0 ? 'up' : 'down'}>
          {copy('review.taxChange', { amount: formatRupees(Math.abs(taxChangePaise)) })}
        </p>
      )}

      {paused.length === 0 ? null : (
        <section className="review__paused">
          <h2 className="review__paused-title">{copy('review.paused')}</h2>
          {paused.map((section) => (
            <div className="review__paused-row" key={section.id}>
              <span>{copy(section.labelKey)}</span>
              <span className="review__paused-note">{copy('review.pausedNote')}</span>
              {onOpenSection === undefined ? null : (
                <button
                  type="button"
                  className="review__paused-link"
                  aria-label={`${copy('action.answer')} — ${copy(section.labelKey)}`}
                  onClick={() => onOpenSection(section.id)}
                >
                  {copy('action.answer')}
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {summaries.length === 0 ? null : (
        <section className="review__answers">
          <h2 className="review__answers-title">{copy('review.answers')}</h2>
          {summaries.map((answer) => (
            <div className="review__answer-row" key={answer.id}>
              <span className="review__answer-text">{answer.label}</span>
              <span className="review__answer-source">{answer.source}</span>
              <button
                type="button"
                className="review__answer-change"
                onClick={() => answer.onEdit(answer.id)}
              >
                {copy('review.change')}
              </button>
            </div>
          ))}
        </section>
      )}

      {ordered.map((chapter) => (
        <section key={chapter.head} className="review__chapter" data-head={chapter.head}>
          <h2 className="review__chapter-title">{chapter.chapter}</h2>

          {applySeals(chapter.rows, session.sealedRows).map((row) => (
            <div key={row.id} className="review__row">
              <LedgerRow row={row} reduced={reduced} />
              {row.state === 'ask' ? (
                <button type="button" className="review__answer" onClick={() => onEdit(row.id)}>
                  {copy('action.answer')}
                </button>
              ) : (
                <SealButton
                  sealed={row.state === 'sealed'}
                  onSeal={() => void seal(row.id)}
                  reduced={reduced}
                />
              )}
            </div>
          ))}
        </section>
      ))}

      {onBack === undefined ? null : (
        <button type="button" className="review__back" onClick={onBack}>
          {copy('action.back')}
        </button>
      )}
    </section>
  );
}
