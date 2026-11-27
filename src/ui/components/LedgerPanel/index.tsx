import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type {
  JourneyChapterId,
  JourneyPointId,
  JourneyPointState,
  JourneySection,
} from '../../session/journey';
import { Icon } from '../Icon';

export interface LedgerPoint {
  id: JourneyPointId;
  labelKey: CopyKey;
  icon: string;
  state: JourneyPointState;
  chapter: JourneyChapterId;
  sections: JourneySection[];
  progress?: { done: number; open: number };
  reasonKey?: CopyKey;
}

export interface LedgerPanelProps {
  points: LedgerPoint[];
  chapters: Array<{ id: JourneyChapterId; labelKey: CopyKey }>;
  readiness: { done: number; open: number };
  current: JourneyPointId;
  onSelect: (id: JourneyPointId) => void;
  onLocked: (id: JourneyPointId) => void;
}

/** The persistent left-hand map: every point, its chapter, and the sections under the current one. */
export function LedgerPanel({
  points,
  chapters,
  readiness,
  current,
  onSelect,
  onLocked,
}: LedgerPanelProps) {
  const chapterLabels = new Map(chapters.map((chapter) => [chapter.id, chapter.labelKey]));
  const currentIndex = Math.max(0, points.findIndex((point) => point.id === current));
  const chapterIndex = Math.max(
    0,
    chapters.findIndex((chapter) => chapter.id === points[currentIndex]?.chapter),
  );
  const position = copy('shell.position', {
    chapter: chapterIndex + 1,
    step: currentIndex + 1,
  });
  const percent = readiness.open === 0 ? 0 : Math.round((readiness.done / readiness.open) * 100);

  return (
    <nav className="ledger-panel" aria-label={position}>
      <div className="ledger-panel__summary">
        <div className="ledger-panel__ring">
          <svg className="ledger-panel__ring-svg" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--ledger-hairline)" strokeWidth="11" />
            <circle
              className="ledger-panel__ring-arc"
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="var(--app-seal-bright)"
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray="326.7"
              strokeDashoffset={326.7 * (1 - percent / 100)}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div>
            <span className="ledger-panel__ring-num">{percent}%</span>
            <span className="ledger-panel__ring-cap">
              {copy('shell.ready', { done: readiness.done, open: readiness.open })}
            </span>
          </div>
        </div>
        <p className="ledger-panel__step">
          {copy('shell.steps', { step: chapterIndex + 1, total: chapters.length })}
        </p>
      </div>

      <div
        className="ledger-panel__scroll"
        tabIndex={0}
        aria-label={copy('shell.scrollSteps')}
      >
        <ol className="ledger-panel__list">
          {points.map((point, index) => {
            const first = index === 0 || points[index - 1].chapter !== point.chapter;
            const chapterKey = chapterLabels.get(point.chapter);
            const isCurrent = point.id === current;
            const reason =
              point.state === 'locked' && point.reasonKey !== undefined
                ? copy(point.reasonKey)
                : undefined;
            return (
              <li
                className="ledger-panel__point"
                key={point.id}
                data-point={point.id}
                data-state={point.state}
                data-chapter={point.chapter}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {first && chapterKey !== undefined ? (
                  <span className="ledger-panel__chapter">{copy(chapterKey)}</span>
                ) : null}
                <span className="ledger-panel__row">
                  <span className="ledger-panel__status" aria-hidden="true">
                    {point.state === 'done' ? (
                      <span className="ledger-panel__tick">✓</span>
                    ) : isCurrent ? (
                      <span className="ledger-panel__dot" />
                    ) : point.state === 'locked' ? (
                      <span className="ledger-panel__lock">
                        <Icon name="lock" />
                      </span>
                    ) : null}
                  </span>
                  <span className="ledger-panel__tab">
                    {point.state === 'locked' ? (
                      <button
                        type="button"
                        className="ledger-panel__button"
                        title={reason}
                        onClick={() => onLocked(point.id)}
                      >
                        {copy(point.labelKey)}
                      </button>
                    ) : point.state === 'todo' ? (
                      <span className="ledger-panel__label">{copy(point.labelKey)}</span>
                    ) : (
                      <button
                        type="button"
                        className="ledger-panel__button"
                        onClick={() => onSelect(point.id)}
                      >
                        {copy(point.labelKey)}
                      </button>
                    )}
                    {point.progress !== undefined && point.progress.open > 1 && point.state !== 'done' ? (
                      <span className="ledger-panel__count">
                        {point.progress.done}/{point.progress.open}
                      </span>
                    ) : null}
                  </span>
                </span>
                {isCurrent && point.id !== 'about' ? (
                  <ol className="ledger-panel__sections">
                    {point.sections.map((section) => (
                      <li
                        className="ledger-panel__section"
                        key={section.id}
                        data-state={section.state}
                      >
                        {section.state === 'done' ? (
                          <span className="ledger-panel__section-tick" aria-hidden="true">
                            ✓
                          </span>
                        ) : section.state === 'open' ? (
                          <span className="ledger-panel__section-open" aria-hidden="true" />
                        ) : section.state === 'locked' ? (
                          <span className="ledger-panel__section-lock" aria-hidden="true">
                            <Icon name="lock" />
                          </span>
                        ) : null}
                        {copy(section.titleKey)}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      <p className="ledger-panel__scroll-hint" aria-hidden="true">
        {copy('shell.scrollSteps')} <span>↓</span>
      </p>
    </nav>
  );
}
