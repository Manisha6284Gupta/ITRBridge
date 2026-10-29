import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';

export interface JourneyStop {
  id: string;
  labelKey: CopyKey;
}

export interface JourneyLineProps {
  stops: JourneyStop[];
  current: string;
}

export function JourneyLine({ stops, current }: JourneyLineProps) {
  const currentIndex = stops.findIndex((stop) => stop.id === current);

  return (
    <ol
      className="journey-line"
      aria-label={`${copy('runner.journey')} — ${currentIndex + 1} / ${stops.length}`}
    >
      {stops.map((stop, index) => {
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
