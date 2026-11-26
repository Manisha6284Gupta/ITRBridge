import { useState } from 'react';
import { copy } from '../../session/copy';
import type { DocumentRead } from '../../session/documents';
import { figuresIn } from '../../session/documents';
import { DOCUMENTS } from '../../session/record';
import type { DocumentKind } from '../../session/record';
import type { FilingFile } from '../../session/runFiling';
import { guideFor } from '../docGuides/contract';
import { BatchDrop } from './BatchDrop';
import type { DocumentsProps } from './contract';

async function readFiles(file: File): Promise<FilingFile> {
  return { name: file.name, bytes: await file.arrayBuffer() };
}

export function Documents({ kind, read, onStored, onSkip, onDone }: DocumentsProps) {
  // The receipt belongs to the file that produced it, not to the screen. When the loop moves on to
  // the next document, the old receipt must go with it — otherwise the next Continue stores this
  // document's slot under the next document's type.
  const [shown, setShown] = useState<{ kind: DocumentKind; receipt: DocumentRead | null }>({
    kind,
    receipt: null,
  });
  if (shown.kind !== kind) setShown({ kind, receipt: null });
  // The state write above only lands on the next render, so this pass must also ignore a receipt
  // that belongs to another document — otherwise the count is read from the wrong kind of slot.
  const receipt = shown.kind === kind ? shown.receipt : null;
  const [busy, setBusy] = useState(false);
  // The screen is told which document it is showing, and reads its words and its file filter from
  // the data entry. It knows nothing about what a Form 16 or a broker file is.
  const spec = DOCUMENTS.find((doc) => doc.id === kind);
  if (spec === undefined) throw new Error('no document spec for ' + kind);
  const guide = guideFor(spec.guide);

  async function take(file: File): Promise<void> {
    setBusy(true);
    setShown({ kind, receipt: await read(kind, await readFiles(file)) });
    setBusy(false);
  }

  return (
    <section className="document" data-document={kind}>
      {/* Several papers at once, above the one-at-a-time card. The person may give everything they
          hold in a single drop, and this is the path that reads all of it. */}
      <BatchDrop onRead={read} onDone={onDone} />

      <h1 className="document__title">{copy(spec.titleKey)}</h1>
      <p className="document__help">{guide.intro}</p>

      <label className="document__zone" data-busy={busy ? 'yes' : 'no'}>
        <span className="document__browse">{copy('action.chooseFile')}</span>
        <input
          type="file"
          className="document__input"
          accept={spec.accept.join(',')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void take(file);
          }}
        />
      </label>

      {receipt === null ? null : receipt.ok ? (
        <div className="document__receipt" data-receipt="yes">
          <p className="document__read">
            {copy('documents.read', { count: figuresIn(kind, receipt.slot) })}
          </p>
          {receipt.seeded === undefined || receipt.seeded === 0 ? null : (
            <p className="document__read">
              {copy('seed.receipt', { count: receipt.seeded })}
            </p>
          )}
          {(kind === 'broker' &&
            ((receipt.slot as { charges?: unknown[] }).charges?.length ?? 0) > 0 && (
              <p className="document__read">
                {copy('documents.charges', {
                  count: (receipt.slot as { charges: unknown[] }).charges.length,
                })}
              </p>
            )) || null}
          {receipt.warnings.length === 0 ? null : (
            <ul className="document__warnings">
              {receipt.warnings.map((warning) => (
                <li key={warning} className="document__reason">
                  {warning}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="document__forward"
            onClick={() => {
              onStored(receipt.slot);
              onDone();
            }}
          >
            {copy('action.continue')}
          </button>
        </div>
      ) : (
        <div className="document__refusal" data-receipt="no">
          {receipt.reasons.map((reason) => (
            <p key={reason} className="document__reason">
              {reason}
            </p>
          ))}
        </div>
      )}

      <div className="document__actions">
        <button type="button" className="document__quiet" onClick={() => onSkip('absent')}>
          {copy('documents.absent')}
        </button>
        <button type="button" className="document__quiet" onClick={() => onSkip('later')}>
          {copy('documents.skip')}
        </button>
      </div>
    </section>
  );
}
