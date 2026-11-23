import { copy } from './copy';

interface Rule {
  pattern: RegExp;
  sentence: (match: RegExpMatchArray) => string;
}

/** The engine writes these with row indexes; a person reads the same fact without them. */
const RULES: Rule[] = [
  {
    pattern: /^employers\[(\d+)\] \((.+)\): TDS unavailable - TDS row not written$/,
    sentence: (match) =>
      `TDS for ${match[2]} is missing, so the TDS row was not written. Add the TDS in Salary.`,
  },
  {
    pattern: /^employers\[(\d+)\] \((.+)\): employer TAN missing - TDS row not written$/,
    sentence: (match) =>
      `The employer TAN for ${match[2]} is missing, so the TDS row was not written. Add it in Salary.`,
  },
  {
    pattern: /^employers\[(\d+)\] \((.+)\): salary composition incomplete - ScheduleS row not written$/,
    sentence: (match) =>
      `The salary split for ${match[2]} is incomplete, so the salary schedule row was not written. Check Salary.`,
  },
  {
    pattern: /^employers\[(\d+)\] \((.+)\): employer address\/nature missing - ScheduleS row not written$/,
    sentence: (match) =>
      `The employer address or employer type for ${match[2]} is missing, so the salary schedule row was not written. Add it in Salary.`,
  },
];

/** A path the table knows becomes a sentence; anything else keeps its own words, plainly marked. */
export function humanMessage(message: string): string {
  for (const rule of RULES) {
    const match = message.match(rule.pattern);
    if (match !== null) return rule.sentence(match);
  }
  if (!/\[\d+\]/.test(message)) return message;
  return copy('message.couldNotPlace', { original: message });
}
