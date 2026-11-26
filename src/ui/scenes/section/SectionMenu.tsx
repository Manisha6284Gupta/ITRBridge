import { Icon } from '../../components/Icon';
import { SectionMap } from '../../components/SectionMap';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { journeyData, type JourneySection } from '../../session/journey';

const POINT_KEY: Record<'income' | 'deductions', CopyKey> = {
  income: 'journey.point.income',
  deductions: 'journey.point.deductions',
};

export interface SectionMenuProps {
  point: 'income' | 'deductions';
  sections: JourneySection[];
  onOpen: (section: JourneySection) => void;
  onPause: (section: JourneySection, action: 'keep' | 'remove') => void;
  onFacts: () => void;
  onNext: () => void;
  onBack?: () => void;
  onUpload?: (section: JourneySection) => void;
}

/** One point's cards; the runner owns where Continue goes. */
export function SectionMenu({
  point,
  sections,
  onOpen,
  onPause,
  onFacts,
  onNext,
  onBack,
  onUpload,
}: SectionMenuProps) {
  const ready = sections.filter(
    (section) =>
      section.state !== 'locked' && section.state !== 'paused' && section.state !== 'stopped',
  );
  const icon = journeyData.points.find((entry) => entry.id === point)?.icon;
  return (
    <section className="section-menu">
      <h2 className="section-menu__title">
        {icon === undefined ? null : <Icon name={icon} />}
        {copy(POINT_KEY[point])}
      </h2>
      <p className="section-menu__progress">
        {copy('shell.ready', {
          done: ready.filter((section) => section.state === 'done').length,
          open: ready.length,
        })}
      </p>
      <SectionMap
        sections={sections}
        mode="interactive"
        onOpen={onOpen}
        onPause={onPause}
        onFacts={onFacts}
        onUpload={onUpload}
      />
      <div className="section-menu__actions">
        {onBack === undefined ? null : (
          <button type="button" className="section-menu__back" onClick={onBack}>
            {copy('action.back')}
          </button>
        )}
        <button type="button" className="section-menu__next" onClick={onNext}>
          {copy('action.continue')}
        </button>
      </div>
    </section>
  );
}
