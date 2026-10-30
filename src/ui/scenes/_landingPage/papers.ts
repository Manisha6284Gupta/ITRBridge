import type { CopyKey } from '../../session/copy.types';
import type { GuideId } from '../docGuides/contract';

/**
 * The four papers, in the order a reader is likely to meet them. Each row names the copy that
 * describes it and the guide file that explains how to get one. Adding a fifth paper is a data
 * edit here plus its guide, not a new component.
 */
export interface Paper {
  id: 'form16' | 'prefill' | 'broker' | 'ais' | '26as' | 'deductions';
  /** The paper's own short name, shared with the source strip so the two cannot drift apart. */
  name: CopyKey;
  what: CopyKey;
  gives: CopyKey;
  /** The guide that opens under the row, from `data/ui/guides/`. */
  guide: GuideId;
}

export const PAPERS: readonly Paper[] = [
  {
    id: 'form16',
    name: 'source.form16',
    what: 'land.papers.form16.what',
    gives: 'land.papers.form16.gives',
    guide: 'form16',
  },
  {
    id: 'prefill',
    name: 'source.prefill',
    what: 'land.papers.prefill.what',
    gives: 'land.papers.prefill.gives',
    guide: 'prefill',
  },
  {
    id: 'broker',
    name: 'source.broker',
    what: 'land.papers.broker.what',
    gives: 'land.papers.broker.gives',
    guide: 'broker',
  },
  {
    id: 'ais',
    name: 'source.ais',
    what: 'land.papers.ais.what',
    gives: 'land.papers.ais.gives',
    guide: 'ais',
  },
  {
    id: '26as',
    name: 'source.26as',
    what: 'land.papers.26as.what',
    gives: 'land.papers.26as.gives',
    guide: '26as',
  },
  {
    id: 'deductions',
    name: 'source.deductions',
    what: 'land.papers.deductions.what',
    gives: 'land.papers.deductions.gives',
    guide: 'deductions',
  },
];
