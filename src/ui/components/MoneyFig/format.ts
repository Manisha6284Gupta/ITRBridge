export function formatRupees(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new Error(`formatRupees needs integer paise, got ${paise}`);
  }
  const sign = paise < 0 ? '−' : '';
  return `${sign}₹${groupIndian(Math.round(Math.abs(paise) / 100))}`;
}

function groupIndian(rupees: number): string {
  const digits = String(rupees);
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
}
