// Format detection driven entirely by the profile `match` rules (carved from
// TallyBridge io/detect.ts, broker-only). Required header groups must all be
// present; several profiles fitting with no filename hint is `unknown` — a
// wrong pick produces plausible garbage, so this refuses to guess.
import { allProfiles, type Profile } from './profiles';
import type { Table } from './readFile';

export type DetectResult = { bridge: 'broker'; profile_id: string } | { bridge: 'unknown' };

/** Case/punctuation-insensitive header key: "P&L" -> "p l", "Buy Value" -> "buy value". */
export function normalizeHeader(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function satisfies(profile: Profile, headers: Set<string>): boolean {
  return profile.match.required.every((group) =>
    group.some((alias) => headers.has(normalizeHeader(alias))),
  );
}

function hintedBy(profile: Profile, fileName: string): boolean {
  const name = fileName.toLowerCase();
  return (profile.match.filename ?? []).some((hint) => name.includes(hint.toLowerCase()));
}

/** Pure: a table's headers (and name, for ties) to a profile id or unknown. */
export function detectFormat(table: Table): DetectResult {
  const headers = new Set(
    table.headers.map((header) => normalizeHeader(header)).filter((header) => header.length > 0),
  );
  const candidates = allProfiles().filter((profile) => satisfies(profile, headers));

  if (candidates.length === 0) return { bridge: 'unknown' };
  if (candidates.length === 1) {
    return { bridge: 'broker', profile_id: candidates[0].id };
  }
  const hinted = candidates.filter((profile) => hintedBy(profile, table.name));
  if (hinted.length === 1) {
    return { bridge: 'broker', profile_id: hinted[0].id };
  }
  return { bridge: 'unknown' };
}
