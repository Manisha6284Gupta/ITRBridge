import type { CopyKey } from '../../session/copy.types';
import { guideFor, type GuideId } from '../docGuides/contract';

/**
 * A row in one of the two closing screens. Every row opens, and what it opens is the detail: the
 * steps to take, taken from a guide the app already ships, so the words cannot drift from the
 * instructions elsewhere on the page.
 */
export interface ScreenRow {
  point: CopyKey;
  /** The guide whose steps explain this row. Omitted where there is nothing to explain further. */
  guide?: GuideId;
  /** What the reader sees when the row opens, above the steps. */
  detail?: CopyKey;
}

export interface ScreenDetail {
  title: CopyKey;
  line: CopyKey;
  rows: readonly ScreenRow[];
}

export const SCREEN_STEPS: Record<'5' | '6', ScreenDetail> = {
  '5': {
    title: 'land.screen.5.title',
    line: 'land.screen.5.line',
    rows: [
      {
        point: 'land.screen.5.point.1',
        guide: 'utility',
        detail: 'land.screen.5.detail.1',
      },
      {
        point: 'land.screen.5.point.2',
        guide: 'utility',
        detail: 'land.screen.5.detail.2',
      },
      {
        point: 'land.screen.5.point.3',
        guide: 'utility',
        detail: 'land.screen.5.detail.3',
      },
    ],
  },
  '6': {
    title: 'land.screen.6.title',
    line: 'land.screen.6.line',
    rows: [
      { point: 'land.screen.6.point.1', detail: 'land.screen.6.detail.1' },
      { point: 'land.screen.6.point.2', detail: 'land.screen.6.detail.2' },
      { point: 'land.screen.6.point.3', detail: 'land.screen.6.detail.3' },
    ],
  },
};

/** The steps to show under a row, or none when the row has nothing further to say. */
export function stepsFor(row: ScreenRow): readonly string[] {
  return row.guide ? guideFor(row.guide).steps : [];
}
