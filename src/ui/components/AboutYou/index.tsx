import type { ReactNode } from 'react';
import { copy } from '../../session/copy';
import { Icon } from '../Icon';

export type AboutView = 'overview' | 'questions' | 'details';

export interface AboutYouProps {
  view: AboutView;
  onViewChange: (view: AboutView) => void;
  questions: ReactNode;
  details: ReactNode;
  questionsComplete: boolean;
  detailsComplete: boolean;
  questionsAnswered?: number;
  questionsTotal?: number;
  questionsUnsure?: number;
  detailsDone?: number;
  detailsTotal?: number;
  /** The active refusal's sentence: it replaces the Continue hint while the refusal is active. */
  stoppedHint?: string;
  onQuestionsContinue: () => void;
  onContinue: () => void;
  onExit: () => void;
}

/** The About you overview and its two focused groups. */
export function AboutYou({
  view,
  onViewChange,
  questions,
  details,
  questionsComplete,
  detailsComplete,
  questionsAnswered = 0,
  questionsTotal = 5,
  questionsUnsure = 0,
  detailsDone = 0,
  detailsTotal = 5,
  stoppedHint,
  onQuestionsContinue,
  onContinue,
  onExit,
}: AboutYouProps) {
  const questionsStatus = copy('about.questions.progress', {
    done: questionsAnswered,
    total: questionsTotal,
  });
  const detailsStatus = copy('about.details.progress', {
    done: detailsDone,
    total: detailsTotal,
  });

  if (view === 'questions') {
    return (
      <section className="about-group about-questions">
        <header className="about-group__head">
          <h1 className="about-group__title">{copy('about.group.questions')}</h1>
          <p className="about-group__status" data-complete={questionsComplete ? 'yes' : 'no'}>
            {questionsStatus}
            {questionsUnsure > 0 ? (
              <span className="about-group__review">
                {copy('about.questions.review', { unsure: questionsUnsure })}
              </span>
            ) : null}
          </p>
        </header>
        {questions}
        <div className="about-group__actions">
          <button type="button" className="section__back" onClick={() => onViewChange('overview')}>
            {copy('about.back')}
          </button>
          <button
            type="button"
            className="section__next"
            onClick={onQuestionsContinue}
            disabled={!questionsComplete}
          >
            <Icon name="save" />
            {copy('about.questions.save')}
          </button>
        </div>
      </section>
    );
  }

  if (view === 'details') {
    return <section className="about-group about-details">{details}</section>;
  }

  const complete = questionsComplete && detailsComplete;

  return (
    <section className="about-overview">
      <header className="about-overview__head">
        <h1 className="about-overview__title">{copy('journey.point.about')}</h1>
        <p className="about-overview__subtitle">{copy('about.subtitle')}</p>
      </header>

      <div className="about-overview__grid">
        <button
          type="button"
          className="about-card"
          data-complete={questionsComplete ? 'yes' : 'no'}
          onClick={() => onViewChange('questions')}
        >
          <span className="about-card__icon"><Icon name="info" /></span>
          <span className="about-card__title">{copy('about.group.questions')}</span>
          <span className="about-card__description">{copy('about.questions.description')}</span>
          <span className="about-card__status">
            {questionsStatus}
            {questionsUnsure > 0 ? (
              <small>{copy('about.questions.review', { unsure: questionsUnsure })}</small>
            ) : null}
          </span>
          <span className="about-card__action">{copy('about.open.questions')} <b>→</b></span>
        </button>

        <button
          type="button"
          className="about-card"
          data-complete={detailsComplete ? 'yes' : 'no'}
          onClick={() => onViewChange('details')}
        >
          <span className="about-card__icon"><Icon name="person" /></span>
          <span className="about-card__title">{copy('about.group.details')}</span>
          <span className="about-card__description">{copy('about.details.description')}</span>
          <span className="about-card__status">{detailsStatus}</span>
          <span className="about-card__action">{copy('about.open.details')} <b>→</b></span>
        </button>
      </div>

      <div className="about-overview__actions">
        <button type="button" className="section__back" onClick={onExit}>
          {copy('action.back')}
        </button>
        <button
          type="button"
          className="section__next about-overview__next"
          onClick={onContinue}
          disabled={!complete}
        >
          <Icon name="check" />
          {copy('action.continue')}
        </button>
      </div>
      <p className="about-overview__hint">
        {stoppedHint ?? copy(complete ? 'about.continue.ready' : 'about.continue.missing')}
      </p>
    </section>
  );
}
