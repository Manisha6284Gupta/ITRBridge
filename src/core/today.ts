// Filing dates are Indian civil dates. Read the day from the instant itself, not
// from the device time zone, so a person travelling or using UTC gets the same date.
const INDIA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export function indiaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}
