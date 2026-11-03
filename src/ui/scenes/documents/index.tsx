import { useState } from 'react';
import { copy } from '../../session/copy';
import type { DocumentRead } from '../../session/documents';
import { DOCUMENTS } from '../../session/record';
import type { FilingFile } from '../../session/runFiling';
import { guideFor } from '../docGuides/contract';
import type { DocumentsProps } from './contract';

async function readFiles(file: File): Promise<FilingFile> {
  return { name: file.name, bytes: await file.arrayBuffer() };
}

export function Documents({ kind, read, onStored, onSkip, onDone }: DocumentsProps) {
  const [receipt, setReceipt] = useState<DocumentRead | null>(null);
  const [busy, setBusy] = useState(false);
  // The screen is told which document it is showing, and reads its words and its file filter from
  // the data entry. It knows nothing about what a Form 16 or a broker file is.
  const spec = DOCUMENTS.find((doc) => doc.id === kind);
  if (spec === undefined) throw new Error('no document spec for ' + kind);
  const guide = guideFor(spec.guide);

  async function take(file: File): Promise<void> {
    setBusy(true);
    setReceipt(await read(kind, await readFiles(file)));
    setBusy(false);
  }

  const stored = receipt?.ok === true;

  return (
    <section className="document" data-document={kind}>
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
            {copy('documents.read', { count: (receipt.slot as { figures?: number }).figures ?? 0 })}
          </p>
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

      {stored ? null : (
        <button type="button" className="document__quiet" onClick={onDone}>
          {copy('documents.next')}
        </button>
      )}
    </section>
  );
}
