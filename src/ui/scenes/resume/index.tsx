import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { copy } from '../../session/copy';
import type { SessionState } from '../../session/store';
import type { ResumeProps, ResumeStatusRow, SessionSummary } from './contract';

/** The full type surface of the screen, for callers that want it. */
export type { ResumeProps, ResumeStatusRow, SessionSummary };

/**
 * What is worth resuming, or null when nothing is. A door on its own is not work: it is a screen
 * someone opened and closed, and offering to resume it would be a false promise. A compiled return
 * counts as work too — the papers route stores a result and no typed answers, and a return that
 * exists is the most worth resuming of all.
 */
export function summarise(session: SessionState): SessionSummary | null {
  const answered = Object.entries(session.answers ?? {}).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  ).length;
  const documents = Object.values(session.documents ?? {}).reduce<number>(
    (total, slot) => total + (Array.isArray(slot) ? slot.length : slot == null ? 0 : 1),
    0,
  );
  const compiled = session.result === null ? 0 : 1;
  // Answered facts are work: the person made four decisions, even if they have typed no section.
  const facts = session.confirmed.factsAnswered || session.facts !== null ? 1 : 0;
  if (answered === 0 && documents === 0 && compiled === 0 && facts === 0) return null;
  return { answered, documents, screen: session.screen ?? 'dropHero' };
}

function statusOf(state: ResumeStatusRow['state']): 'done' | 'active' | 'locked' {
  if (state === 'done') return 'done';
  if (state === 'active') return 'active';
  return 'locked';
}

export function Resume({ saved, readiness, rows = [], onContinue, onStartNew }: ResumeProps) {
  const [confirming, setConfirming] = useState(false);
  const ready = readiness ?? { done: 0, open: 0 };
  const percent = ready.open === 0 ? 0 : Math.round((ready.done / ready.open) * 100);

  return (
    <section className="resume">
      <div className="resume__grid">
        <div className="resume__card">
          <div className="resume__head">
            <h1 className="resume__title">{copy('resume.title')}</h1>
            {saved.answered === 0 ? null : (
              <p className="resume__body">
                {saved.answered === 1
                  ? copy('resume.bodyOne')
                  : copy('resume.body', { count: saved.answered })}
              </p>
            )}
            {saved.documents === 0 ? null : (
              <p className="resume__body">
                {saved.documents === 1
                  ? copy('resume.bodyDocumentsOne')
                  : copy('resume.bodyDocuments', { count: saved.documents })}
              </p>
            )}
            {readiness === undefined ? null : (
              <>
                <p className="resume__progress">
                  {copy('resume.progressLabel', {
                    pct: percent,
                    ready: ready.done,
                    total: ready.open,
                  })}
                </p>
                <p className="resume__body">{copy('shell.lockedNote')}</p>
                <div className="resume__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                  <span className="resume__bar-fill" style={{ width: `${percent}%` }} />
                </div>
              </>
            )}
          </div>

          <Dialog.Root open={confirming} onOpenChange={setConfirming}>
            <div className="resume__choices">
              <button type="button" className="resume__continue" onClick={onContinue}>
                {copy('resume.continueWith')}
              </button>
              <Dialog.Trigger asChild>
                <button type="button" className="resume__quiet resume__new-here">
                  {copy('resume.newHere')}
                </button>
              </Dialog.Trigger>
            </div>
            <Dialog.Portal>
              <Dialog.Overlay className="resume__dialog-overlay" />
              <Dialog.Content className="resume__dialog" aria-describedby="resume-confirm-description">
                <Dialog.Title className="resume__dialog-title">{copy('resume.confirmTitle')}</Dialog.Title>
                <Dialog.Description className="resume__dialog-description" id="resume-confirm-description">
                  {copy('resume.confirm')}
                </Dialog.Description>
                <div className="resume__dialog-actions">
                  <Dialog.Close asChild>
                    <button type="button" className="resume__quiet" autoFocus>
                      {copy('resume.confirmNo')}
                    </button>
                  </Dialog.Close>
                  <button
                    type="button"
                    className="resume__danger"
                    onClick={() => {
                      setConfirming(false);
                      onStartNew();
                    }}
                  >
                    {copy('resume.confirmYes')}
                  </button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>

        <aside className="resume__saved">
          <h2 className="resume__saved-title">{copy('resume.savedTitle')}</h2>
          <ul className="resume__rows">
            {rows.map((row) => {
              const status = statusOf(row.state);
              return (
                <li className="resume__row" key={row.labelKey} data-state={status}>
                  <span className="resume__row-label">{copy(row.labelKey)}</span>
                  <span className="resume__row-status">
                    {status === 'done'
                      ? copy('resume.row.done')
                      : status === 'active'
                        ? copy('resume.row.active')
                        : copy('resume.row.locked')}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="resume__timestamp">{copy('resume.timestamp')}</p>
        </aside>
      </div>
    </section>
  );
}
