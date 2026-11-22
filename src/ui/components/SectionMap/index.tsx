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

export interface SectionMapProps {
  sections: JourneySection[];
  mode: 'preview' | 'interactive';
  onOpen?: (section: JourneySection) => void;
  onPause?: (section: JourneySection, action: 'keep' | 'remove') => void;
  onFacts?: () => void;
}

/**
 * The one card map used by the facts preview and the two point menus. The card is an article, not a
 * button: a paused card needs its own sibling buttons, and a button inside a button is invalid.
 */
export function SectionMap({ sections, mode, onOpen, onPause, onFacts }: SectionMapProps) {
  return (
    <ul className="section-map" data-mode={mode}>
      {sections.map((section) => (
        <li
          className="section-map__card"
          data-section={section.id}
          data-state={section.state}
          key={section.id}
        >
          <div className="section-map__head">
            <Icon name={section.icon} />
            <div className="section-map__text">
              <p className="section-map__title">{copy(section.titleKey)}</p>
              <p className="section-map__why">{copy(section.whyKey)}</p>
              {section.source === 'papers' ? (
                <p className="section-map__source">{copy('map.fromPapers')}</p>
              ) : null}
            </div>
            <span className="section-map__chip" data-state={section.state}>
              {copy(STATE_KEY[section.state])}
            </span>
          </div>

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
              ) : (
                <button
                  type="button"
                  className="section-map__open"
                  onClick={() => onOpen?.(section)}
                >
                  {copy(section.titleKey)}
                </button>
              )}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
