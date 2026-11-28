export interface CurrencySettings { currency?: string; rates?: Record<string, number> }

// rates[CODE] = how many units of the base currency one unit of CODE is worth.
export function toBase(amount: number, cur: string | null | undefined, s: CurrencySettings): number {
  const base = (s.currency || 'AED').toUpperCase();
  const c = (cur || base).toUpperCase();
  const n = Number(amount) || 0;
  if (c === base) return n;
  const r = s.rates?.[c];
  if (!r || !isFinite(r) || r <= 0) return n; // unknown rate: treated 1:1 (flagged in the UI by missing rate)
  return Math.round(n * r * 100) / 100;
}

export function missingRates(codes: string[], s: CurrencySettings): string[] {
  const base = (s.currency || 'AED').toUpperCase();
  return Array.from(new Set(codes.map((c) => (c || base).toUpperCase()))).filter((c) => c !== base && !(s.rates?.[c] > 0));
}
