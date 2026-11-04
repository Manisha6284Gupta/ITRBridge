import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const table: Record<string, string> = JSON.parse(
  readFileSync(join(process.cwd(), 'data/ui/copy.en.json'), 'utf8'),
);

/** The words AGENTS.md bans in anything a person reads. */
const BANNED = [
  'load-bearing',
  'crossover',
  'surface',
  'land',
  'ship',
  'gate',
  'gated',
  'park',
  'plumbing',
  'wire up',
  'blast radius',
  'footgun',
  'nit',
  'punt',
  'de-risk',
  'sanity check',
  'spin up',
  'fan out',
  'happy path',
  'thread through',
  'first-class',
  'orthogonal',
  'bespoke',
  'net-new',
  'tl;dr',
];

/** S11: the jargon the 2026-10-29 findings replace, as whole phrases. */
const JARGON = [
  'the ledger',
  'seal this row',
  'the gaps',
  'needs your eyes',
  'the journey',
  'the regime fight',
  'the door',
  'the drop',
  'assembly',
  'price card',
  'what i read',
  'read the full story',
];

/** The landing page and its price card have their own copy review; this pass is the app. */
const APP_KEYS = Object.keys(table).filter(
  (key) =>
    !key.startsWith('land.') && !key.startsWith('landing.') && !key.startsWith('price.'),
);

function matches(words: string[]): string[] {
  const hits: string[] = [];
  for (const key of APP_KEYS) {
    for (const word of words) {
      if (new RegExp(`\\b${word}\\b`).test(table[key].toLowerCase())) {
        hits.push(`${key}: ${word}`);
      }
    }
  }
  return hits;
}

describe('the app copy is written in plain words', () => {
  it('uses none of the words AGENTS.md bans', () => {
    expect(matches(BANNED)).toEqual([]);
  });

  it('uses none of the jargon the 2026-10-29 review replaced', () => {
    expect(matches(JARGON)).toEqual([]);
  });
});
