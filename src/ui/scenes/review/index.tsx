import { LedgerRow } from '../../components/LedgerRow';
import { SealButton } from '../../components/SealButton';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import { saveSession, useSession } from '../../session/store';
import { applySeals } from '../../session/vm';
import { Verdict } from '../../components/Verdict';
import { orderChapters, type ReviewProps } from './contract';

/** The ledger: one chapter per head the form composes, every row carrying its origin. */
export function Review({ form, chapters, reasons = [], onEdit }: ReviewProps) {
  const session = useSession();
  // One read for the whole screen: the hook writes an attribute on <html> on mount.
  const { reduced } = useMotionPrefs();
  const ordered = orderChapters(form, chapters);

  async function seal(rowId: string): Promise<void> {
    await saveSession({ sealedRows: [...new Set([...session.sealedRows, rowId])] });
  }

  return (
    <section className="review" data-form={form}>
      <Verdict form={form} reasons={reasons} />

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
    </section>
  );
}
