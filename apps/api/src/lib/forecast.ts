export interface Range { start: Date; end: Date }

// Accepts 2026-11 (month), 2026-Q4 (quarter) or 2026 (year). UTC boundaries, end is inclusive (23:59:59.999).
export function periodRange(period: string): Range {
  let m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (m) { const y = +m[1], mo = +m[2] - 1; return { start: new Date(Date.UTC(y, mo, 1)), end: new Date(Date.UTC(y, mo + 1, 1) - 1) }; }
  m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (m) { const y = +m[1], q = +m[2] - 1; return { start: new Date(Date.UTC(y, q * 3, 1)), end: new Date(Date.UTC(y, q * 3 + 3, 1) - 1) }; }
  m = /^(\d{4})$/.exec(period);
  if (m) { const y = +m[1]; return { start: new Date(Date.UTC(y, 0, 1)), end: new Date(Date.UTC(y + 1, 0, 1) - 1) }; }
  throw new Error('Invalid period. Use YYYY-MM, YYYY-Qn or YYYY');
}

export function monthsOf(period: string): string[] {
  const { start, end } = periodRange(period);
  const out: string[] = [];
  const d = new Date(start);
  while (d <= end) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); }
  return out;
}

export function currentQuarter(now = new Date()): string {
  return `${now.getUTCFullYear()}-Q${Math.floor(now.getUTCMonth() / 3) + 1}`;
}

export type ForecastCategory = 'Closed' | 'Commit' | 'Best Case' | 'Pipeline' | 'Omitted';
export function forecastCategory(probability: number, isWon: boolean, isLost: boolean): ForecastCategory {
  if (isWon) return 'Closed';
  if (isLost) return 'Omitted';
  if (probability >= 70) return 'Commit';
  if (probability >= 40) return 'Best Case';
  return 'Pipeline';
}
