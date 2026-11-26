import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type { JourneySection, JourneySectionState } from '../../session/journey';
import { Icon } from '../Icon';

const STATE_KEY: Record<JourneySectionState, CopyKey> = {
  open: 'map.state.open',
  done: 'map.state.done',
  locked: 'map.state.locked',
  paused: 'map.state.paused',
  needsLook: 'map.state.needsLook',
  stopped: 'map.state.stopped',
};

const OPENABLE: readonly JourneySectionState[] = ['open', 'done', 'needsLook'];
const UPLOADABLE: ReadonlySet<string> = new Set(['salary', 'house', 'other', 'shares', 'savings', 'paid']);

export interface SectionMapProps {
  sections: JourneySection[];
  mode: 'preview' | 'interactive';
  onOpen?: (section: JourneySection) => void;
  onPause?: (section: JourneySection, action: 'keep' | 'remove') => void;
  onFacts?: () => void;
  onUpload?: (section: JourneySection) => void;
}

/**
 * The one card map used by the facts preview and the two point menus. A card that only opens is
 * itself the button. A paused or locked card is an article, because those need their own buttons
 * beside it and a button inside a button is invalid.
 */
export function SectionMap({ sections, mode, onOpen, onPause, onFacts, onUpload }: SectionMapProps) {
  return (
    <ul className="section-map" data-mode={mode}>
      {sections.map((section) => {
        const head = (
          <>
            <Icon name={section.icon} />
            <span className="section-map__text">
              <span className="section-map__title">{copy(section.titleKey)}</span>
              <span className="section-map__why">{copy(section.whyKey)}</span>
              {section.summary === undefined ? null : (
                <span className="section-map__summary">{section.summary}</span>
              )}
              {section.source === 'papers' ? (
                <span className="section-map__source">{copy('map.fromPapers')}</span>
              ) : null}
            </span>
            {/* On the About You step the stop markers add noise without helping anything. */}
            {section.state === 'stopped' && mode === 'preview' ? null : (
              <span className="section-map__chip" data-state={section.state}>
                {copy(STATE_KEY[section.state])}
              </span>
            )}
          </>
        );

        if (mode === 'interactive' && OPENABLE.includes(section.state)) {
          return (
            <li
              className="section-map__card"
              data-section={section.id}
              data-state={section.state}
              key={section.id}
            >
              <button
                type="button"
                className="section-map__card-action"
                onClick={() => onOpen?.(section)}
              >
                <span className="section-map__head">{head}</span>
              </button>
              {onUpload === undefined || !UPLOADABLE.has(section.id) ? null : (
                <button
                  type="button"
                  className="section-map__upload"
                  onClick={() => onUpload(section)}
                >
                  {copy('map.uploadPaper')}
                </button>
              )}
            </li>
          );
        }

        return (
          <li
            className="section-map__card"
            data-section={section.id}
            data-state={section.state}
            key={section.id}
          >
            <div className="section-map__head">{head}</div>

            {mode === 'interactive' ? (
              <div className="section-map__actions">
                {section.state === 'paused' ? (
                  <>
                    <button
                      type="button"
                      className="section-map__keep"
                      onClick={() => onPause?.(section, 'keep')}
                    >
                      {copy('map.keep')}
                    </button>
                    <button
                      type="button"
                      className="section-map__remove"
                      onClick={() => onPause?.(section, 'remove')}
                    >
                      {copy('map.remove')}
                    </button>
                  </>
                ) : section.state === 'stopped' ? (
                  <p className="section-map__stopped">{copy('map.stopped')}</p>
                ) : section.state === 'locked' ? (
                  <button type="button" className="section-map__locked" onClick={() => onFacts?.()}>
                    {copy('map.changeAbout')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
