/**
 * Formats a numeric or numeric-string value in Indian Rupee (`en-IN`) notation.
 */
export function formatInr(value: number | string | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const numeric = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(numeric)) {
    return '—';
  }

  const precision = Number.isInteger(decimals) && decimals >= 0 ? decimals : 2;
  const formattedAbs = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Math.abs(numeric));

  return numeric < 0 ? `-₹${formattedAbs}` : `₹${formattedAbs}`;
}

/**
 * Rounds a monetary calculation to 2 decimal places (`HALF_UP`-aligned for non-negative values).
 */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
