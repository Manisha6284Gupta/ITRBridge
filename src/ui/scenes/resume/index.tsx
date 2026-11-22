import { useState } from 'react';
import { copy } from '../../session/copy';
import type { SessionState } from '../../session/store';
import type { ResumeProps, SessionSummary } from './contract';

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

export function Resume({ saved, onContinue, onStartNew }: ResumeProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="resume">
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

      {confirming ? (
        // A fresh key gives these nodes their own identity: without it React reuses the button the
        // person just pressed, and a second press lands on "Yes, delete everything".
        <div className="resume__confirm" key="confirm">
          <p className="resume__warning">{copy('resume.confirm')}</p>
          <button type="button" className="resume__danger" onClick={onStartNew}>
            {copy('resume.confirmYes')}
          </button>
          <button type="button" className="resume__quiet" onClick={() => setConfirming(false)} autoFocus>
            {copy('resume.confirmNo')}
          </button>
        </div>
      ) : (
        <div className="resume__choices" key="choices">
          <button type="button" className="resume__continue" onClick={onContinue}>
            {copy('resume.continue')}
          </button>
          <button type="button" className="resume__quiet" onClick={() => setConfirming(true)}>
            {copy('resume.new')}
          </button>
        </div>
      )}
    </section>
  );
}
