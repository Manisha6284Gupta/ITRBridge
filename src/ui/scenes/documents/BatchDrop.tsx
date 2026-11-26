import { useState } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { classifyBatch, type BatchFileResult } from '../../session/classifyBatch';
import type { DocumentKind } from '../../session/record';
import type { DocumentRead } from '../../session/documents';
import type { FilingFile } from '../../session/runFiling';
import { Icon } from '../../components/Icon';

export interface BatchDropProps {
  /** Read one file under the kind the classifier decided for it. Kept injectable for tests. */
  onRead: (kind: DocumentKind, file: FilingFile) => Promise<DocumentRead>;
  /** Called when the person accepts what was read. */
  onDone: () => void;
}

/** A card's state. `refused` is the reader's own answer, which is different from a wrong classification. */
type CardStatus = 'ready' | 'duplicate' | 'mismatch' | 'unknown' | 'refused';

interface Card extends Omit<BatchFileResult, 'status'> {
  status: CardStatus;
  /** The reader's own answer, once it has run. */
  refusal?: string[];
}

const STATUS_KEY: Record<CardStatus, CopyKey> = {
  ready: 'batch.status.ready',
  duplicate: 'batch.status.duplicate',
  mismatch: 'batch.status.mismatch',
  unknown: 'batch.status.unknown',
  refused: 'batch.status.error',
};

/**
 * Several papers in one drop.
 *
 * The classifier decides what each file is before any reader touches it, so a mixed drop is sorted
 * once rather than walked through one screen per paper. Every file gets a card whether or not it
 * could be placed: a file that vanishes from the list is the one thing this screen must never do.
 *
 * A duplicate, or a second prefill carrying another PAN, is shown and not read, because reading it
 * would double the figures it carries.
 */
export function BatchDrop({ onRead, onDone }: BatchDropProps) {
  const [cards, setCards] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false);

  async function take(files: FileList | null): Promise<void> {
    if (files === null || files.length === 0) return;
    setBusy(true);

    const inputs: FilingFile[] = await Promise.all(
      Array.from(files).map(async (file) => ({
        name: file.name,
        bytes: await file.arrayBuffer(),
      })),
    );
    const classified = await classifyBatch(inputs);

    // Only the files the classifier is willing to read are read, in the order they were dropped.
    const next: Card[] = classified.map((result) => ({ ...result }));
    for (const [index, result] of classified.entries()) {
      if (result.detectedKind === 'unknown' || result.status === 'duplicate' || result.status === 'mismatch') {
        continue;
      }
      const receipt = await onRead(result.detectedKind as DocumentKind, inputs[index]);
      if (!receipt.ok) {
        // A paper the reader refused is not ready: counting it would let Continue go on with a file
        // that contributed nothing to the return.
        next[index] = { ...next[index], status: 'refused', refusal: receipt.reasons };
      } else {
        next[index] = {
          ...next[index],
          status: 'ready',
          warnings: [...next[index].warnings, ...receipt.warnings],
        };
      }
    }

    setCards(next);
    setBusy(false);
  }

  const ready = cards.filter((card) => card.status === 'ready').length;

  return (
    <section className="batch" aria-labelledby="batch-title">
      <h2 className="batch__title" id="batch-title">
        {copy('batch.title')}
      </h2>
      <p className="batch__hint">{copy('batch.hint')}</p>

      <label className="batch__zone" data-busy={busy ? 'yes' : 'no'}>
        <span className="batch__browse">
          <Icon name="upload" />
          {copy('batch.choose')}
        </span>
        <input
          type="file"
          multiple
          className="batch__input"
          accept=".pdf,.json,.xls,.xlsx,.csv"
          onChange={(event) => void take(event.target.files)}
        />
      </label>

      {busy ? <p className="batch__busy">{copy('state.loading')}</p> : null}

      <ul className="batch__list">
        {cards.map((card, index) => (
          // Two folders can both hold a "form16.pdf", so the name alone is not a stable key.
          <li className="batch__card" key={`${index}:${card.fileName}`} data-status={card.status}>
            <span className="batch__card-icon" aria-hidden="true">
              <Icon name={card.status === 'ready' ? 'check' : 'info'} />
            </span>
            <span className="batch__card-body">
              <span className="batch__card-name">{card.fileName}</span>
              <span className="batch__card-summary">{card.summary}</span>
              {card.duplicateOf === undefined ? null : (
                <span className="batch__card-note">
                  {copy('batch.duplicate', { name: card.duplicateOf })}
                </span>
              )}
              {card.status === 'mismatch' ? (
                <span className="batch__card-note">{copy('batch.mismatch')}</span>
              ) : null}
              {card.warnings.map((warning) => (
                <span className="batch__card-warn" key={warning}>
                  {warning}
                </span>
              ))}
              {(card.refusal ?? []).map((reason) => (
                <span className="batch__card-warn" key={reason}>
                  {reason}
                </span>
              ))}
            </span>
            <span className="batch__card-status">{copy(STATUS_KEY[card.status])}</span>
          </li>
        ))}
      </ul>

      {ready === 0 ? null : (
        <button type="button" className="batch__forward" onClick={onDone}>
          {copy(ready === 1 ? 'batch.continue' : 'batch.continuePlural', { count: ready })}
        </button>
      )}
    </section>
  );
}
