import { useState } from 'react';
import { copy } from '../../session/copy';
import { guideFor, type GuideId } from '../docGuides/contract';
import { PAPERS } from './papers';

/**
 * Where each paper comes from. One row per paper, and opening a row shows the steps for getting
 * that paper, taken from the guide files the app already ships. Nothing here signs in for the
 * reader and no password is asked for, which is what the section intro promises.
 *
 * The row that the app cannot take yet says so on its face, so the table never overstates what the
 * drop box accepts.
 */
export function PapersTable() {
  const [open, setOpen] = useState<GuideId | null>(null);

  return (
    <div className="land-papers">
      <div className="land-papers__head" aria-hidden="true">
        <span>{copy('land.papers.col.paper')}</span>
        <span>{copy('land.papers.col.what')}</span>
        <span>{copy('land.papers.col.gives')}</span>
      </div>

      <ul className="land-papers__list">
        {PAPERS.map((paper) => {
          const guide = guideFor(paper.guide);
          const isOpen = open === paper.guide;

          return (
            <li className="land-paper" key={paper.id} data-open={isOpen ? 'yes' : 'no'}>
              <button
                type="button"
                className="land-paper__row"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : paper.guide)}
              >
                <span className="land-paper__name">{copy(paper.name)}</span>
                <span className="land-paper__what">{copy(paper.what)}</span>
                <span className="land-paper__gives">{copy(paper.gives)}</span>
                <span className="land-paper__open">{copy('land.papers.open')}</span>
              </button>

              {isOpen ? (
                <div className="land-paper__guide">
                  <p className="land-paper__intro">{guide.intro}</p>
                  <ol className="land-paper__steps">
                    {guide.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
