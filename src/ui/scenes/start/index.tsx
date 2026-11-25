import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { copy } from '../../session/copy';
import { guideFor, type GuideId } from '../docGuides/contract';
import type { StartProps } from './contract';
import { NEEDS } from './needs';

/** The first screen: one question and two answers. Nothing else, so no answer can be ignored (S1). */
export function Start({ onPapers, onEmpty }: StartProps) {
  const [openGuide, setOpenGuide] = useState<GuideId | null>(null);
  const openNeed = openGuide === null ? null : NEEDS.find((need) => need.guide === openGuide) ?? null;
  const guide = openNeed === null ? null : guideFor(openNeed.guide);

  return (
    <section className="start">
      <header className="start__intro">
        <h1 className="start__question">{copy('start.question')}</h1>
        <p className="start__hint">{copy('start.hint')}</p>
      </header>

      <div className="start__answers">
        <button
          type="button"
          className="start__answer"
          data-door="papers"
          onClick={onPapers}
        >
          <span className="start__badge">{copy('start.path.papers.badge')}</span>
          <span className="start__answer-icon">
            <Icon name="document" />
          </span>
          <span className="start__answer-body">
            <span className="start__answer-title">{copy('door.papers')}</span>
            <span className="start__answer-hint">{copy('start.path.papers.hint')}</span>
          </span>
          <span className="start__answer-action">
            <Icon name="upload" />
            <span>{copy('start.path.papers.action')}</span>
          </span>
        </button>

        <button
          type="button"
          className="start__answer"
          data-door="empty"
          onClick={onEmpty}
        >
          <span className="start__answer-icon">
            <Icon name="keyboard" />
          </span>
          <span className="start__answer-body">
            <span className="start__answer-title">{copy('door.empty')}</span>
            <span className="start__answer-hint">{copy('start.path.empty.hint')}</span>
          </span>
          <span className="start__answer-action">
            <span>{copy('start.path.empty.action')}</span>
            <span className="start__answer-arrow" aria-hidden="true">
              →
            </span>
          </span>
        </button>
      </div>

      <section className="start__needs" aria-labelledby="start-needs-title">
        <h2 className="start__strip-title" id="start-needs-title">
          {copy('start.need.title')}
        </h2>
        <p className="start__need-lead">{copy('start.need.lead')}</p>
        <ul className="start__need-list">
          <li className="start__need">
            <Icon name="person" />
            <span>{copy('start.need.pan')}</span>
          </li>
          <li className="start__need">
            <Icon name="bank" />
            <span>{copy('start.need.bank')}</span>
          </li>
          {NEEDS.map((need) => (
            <li className="start__need-item" key={need.id}>
              <button
                type="button"
                className="start__need start__need-button"
                aria-expanded={openGuide === need.guide}
                onClick={() => setOpenGuide(openGuide === need.guide ? null : need.guide)}
              >
                <Icon name="document" />
                <span>{copy(need.name)}</span>
              </button>
            </li>
          ))}
        </ul>
        {guide === null ? null : (
          <div className="start__need-guide">
            <p className="start__need-intro">{guide.intro}</p>
            <ol className="start__need-steps">
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {openNeed?.mode === 'upload' ? null : (
              <p className="start__need-note">
                {copy(openNeed?.mode === 'unsupported' ? 'need.note.unsupported' : 'need.note.typed')}
              </p>
            )}
          </div>
        )}
        <p className="start__need-skip">{copy('start.need.skip')}</p>
      </section>

      <footer className="start__footer">
        <p className="start__trust">
          <span className="start__trust-icon">
            <Icon name="lock" />
          </span>
          <span>{copy('start.trust')}</span>
        </p>
        <details className="start__how">
          <summary>{copy('start.how')}</summary>
          <p className="start__how-title">{copy('start.how.steps')}</p>
          <ol className="start__how-list">
            <li>{copy('start.how.one')}</li>
            <li>{copy('start.how.two')}</li>
            <li>{copy('start.how.three')}</li>
          </ol>
        </details>
      </footer>
    </section>
  );
}
