import type { ExplanationRef } from '../../../modules/types';
import whyJson from '../../../../data/ui/why/core.en.json';
import { formatRupees } from '../MoneyFig/format';

export interface WhyRule {
  title: string;
  steps: string[];
  curious: string[];
}

interface WhyData {
  fallback: WhyRule;
  flags: Record<string, string>;
  sources: Record<string, string>;
  inputs: Record<string, string>;
  rules: Record<string, WhyRule>;
}

const data = whyJson as WhyData;

export function ruleFor(ruleId: string): WhyRule {
  return data.rules[ruleId] ?? data.fallback;
}

export function labelFor(key: string): string {
  return data.inputs[key] ?? key;
}

export function sourceFor(source: string): string {
  return data.sources[source] ?? source;
}

/** `{key}` slots take that input's value; a key the ref does not carry stays visible. */
export function fill(template: string, explanation: ExplanationRef): string {
  return explanation.inputs.reduce(
    (text, input) => text.split(`{${input.key}}`).join(formatRupees(input.valuePaise)),
    template,
  );
}

/** A flag the write-up does not know yet still shows, as its raw identifier. */
export function FlagLine({ flags }: { flags?: string[] }) {
  const lines = (flags ?? []).map((flag) => data.flags[flag] ?? flag);
  if (lines.length === 0) return null;
  return (
    <ul className="why-flags">
      {lines.map((line) => (
        <li key={line} className="why-flags__line">
          {line}
        </li>
      ))}
    </ul>
  );
}
