export function formatRupees(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new Error(`formatRupees needs integer paise, got ${paise}`);
  }
  const sign = paise < 0 ? '−' : '';
  return `${sign}₹${groupIndian(Math.round(Math.abs(paise) / 100))}`;
}

/**
 * Rupees as the user types them → integer paise. Commas and a leading ₹ are tolerated; more
 * than two decimals is not, and anything unreadable returns undefined so the caller can say so.
 */
export function parseRupeesToPaise(text: string): number | undefined {
  const cleaned = text.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const [rupees, decimals = ''] = cleaned.split('.');
  const paise = Number(rupees) * 100 + Number(decimals.padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : undefined;
}

/**
 * Integer paise → the plain rupee text an input should show. No grouping and no symbol: this is
 * what `parseRupeesToPaise` reads back, and it is integer arithmetic the whole way.
 */
export function rupeesText(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new Error(`rupeesText needs integer paise, got ${paise}`);
  }
  const sign = paise < 0 ? '-' : '';
  const whole = Math.trunc(Math.abs(paise) / 100);
  const rest = Math.abs(paise) % 100;
  return rest === 0 ? `${sign}${whole}` : `${sign}${whole}.${String(rest).padStart(2, '0')}`;
}

function groupIndian(rupees: number): string {
  const digits = String(rupees);
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
}
