import { useEffect, useRef } from 'react';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import type {
  JourneyChapterId,
  JourneyPointId,
  JourneyPointState,
} from '../../session/journey';

export interface JourneyStop {
  id: string;
  labelKey: CopyKey;
}

export interface JourneyPointView {
  id: JourneyPointId;
  labelKey: CopyKey;
  state: JourneyPointState;
  chapter: JourneyChapterId;
  /** The answers inside this point that count: done out of open. */
  progress?: { done: number; open: number };
  reasonKey?: CopyKey;
}

export interface JourneyLineProps {
  /** The legacy mode, kept for the chrome tests and any old caller. */
  stops?: JourneyStop[];
  current: string;
  chapters?: Array<{ id: JourneyChapterId; labelKey: CopyKey }>;
  points?: JourneyPointView[];
  readiness?: { done: number; open: number };
  onSelect?: (id: JourneyPointId) => void;
  onLocked?: (id: JourneyPointId) => void;
}

export function JourneyLine({
  stops,
  current,
  chapters,
  points,
  readiness,
  onSelect,
  onLocked,
}: JourneyLineProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const currentRef = useRef<HTMLLIElement>(null);

  // A laptop shows only part of the row; the tab the person is on must not sit off-screen.
  useEffect(() => {
    const show = (): void => {
      const list = listRef.current;
      const item = currentRef.current;
      if (list === null || item === null) return;
      const right = item.offsetLeft + item.offsetWidth;
      if (item.offsetLeft < list.scrollLeft) list.scrollLeft = item.offsetLeft;
      else if (right > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = right - list.clientWidth;
      }
    };
    show();
    window.addEventListener('resize', show);
    return () => window.removeEventListener('resize', show);
  }, [current]);

  if (points !== undefined) {
    const chapterLabels = new Map((chapters ?? []).map((chapter) => [chapter.id, chapter.labelKey]));
    return (
      <nav className="journey-rail" aria-label={copy('runner.journey')}>
        {readiness === undefined ? null : (
          <p className="journey-rail__ready">
            {copy('shell.ready', { done: readiness.done, open: readiness.open })}
          </p>
        )}
        <ol
          className="journey-rail__list"
          aria-label={copy('runner.journey')}
          ref={listRef}
        >
          {points.map((point, index) => {
            const first = index === 0 || points[index - 1].chapter !== point.chapter;
            const chapterKey = chapterLabels.get(point.chapter);
            return (
              <li
                className="journey-rail__point"
                key={point.id}
                ref={point.id === current ? currentRef : undefined}
                data-state={point.state}
                data-chapter={point.chapter}
                data-first={first ? 'yes' : 'no'}
                aria-current={point.id === current ? 'step' : undefined}
              >
                {first && chapterKey !== undefined ? (
                  <span className="journey-rail__chapter" aria-hidden="true">
                    {copy(chapterKey)}
                  </span>
                ) : null}
                <span className="journey-rail__tab">
                  {point.state === 'done' ? (
                    <span className="journey-rail__tick" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                  {point.state === 'locked' ? (
                    <button
                      type="button"
                      className="journey-rail__button"
                      onClick={() => onLocked?.(point.id)}
                    >
                      {copy(point.labelKey)}
                    </button>
                  ) : point.state === 'todo' ? (
                    <span className="journey-rail__label">{copy(point.labelKey)}</span>
                  ) : (
                    <button
                      type="button"
                      className="journey-rail__button"
                      onClick={() => onSelect?.(point.id)}
                    >
                      {copy(point.labelKey)}
                    </button>
                  )}
                  {point.progress !== undefined &&
                  point.progress.open > 1 &&
                  point.state !== 'done' &&
                  (point.state === 'active' || point.progress.done > 0) ? (
                    <span className="journey-rail__count" aria-hidden="true">
                      {point.progress.done}/{point.progress.open}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>
    );
  }

  const legacy = stops ?? [];
  const currentIndex = legacy.findIndex((stop) => stop.id === current);

  return (
    <ol
      className="journey-line"
      aria-label={`${copy('runner.journey')} — ${currentIndex + 1} / ${legacy.length}`}
    >
      {legacy.map((stop, index) => {
        const state = index === currentIndex ? 'current' : index < currentIndex ? 'done' : 'todo';
        return (
          <li
            key={stop.id}
            className="journey-line__stop"
            data-stop={stop.id}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            {copy(stop.labelKey)}
          </li>
        );
      })}
    </ol>
  );
}
