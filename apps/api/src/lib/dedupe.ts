export const normEmail = (s?: string | null) => (s ? s.trim().toLowerCase() : '') || null;
export const normPhone = (s?: string | null) => { const d = (s || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : null; };
const SUFFIX = /\b(llc|l l c|ltd|limited|inc|incorporated|corp|corporation|co|company|fze|fzco|fzc|pjsc|plc|gmbh|sa|sarl|group|holding|holdings)\b/g;
export function normName(s?: string | null) {
  const n = (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
  return n || null;
}
export const normDomain = (url?: string | null) => {
  if (!url) return null;
  try { const h = new URL(/^https?:\/\//.test(url) ? url : 'https://' + url).hostname.replace(/^www\./, '').toLowerCase(); return h || null; } catch { return null; }
};

// Union-find grouping: records sharing any key are in the same group. Returns groups with 2+ ids.
export function findDuplicateGroups(rows: { id: string }[], keyFns: ((r: any) => string | null)[]): string[][] {
  const parent = new Map<string, string>();
  const find = (x: string): string => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)!)!); x = parent.get(x)!; } return x; };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  rows.forEach((r) => parent.set(r.id, r.id));
  keyFns.forEach((fn, idx) => {
    const seen = new Map<string, string>();
    for (const r of rows) {
      const k = fn(r);
      if (!k) continue;
      const key = idx + ':' + k;
      const first = seen.get(key);
      if (first) union(first, r.id); else seen.set(key, r.id);
    }
  });
  const groups = new Map<string, string[]>();
  rows.forEach((r) => { const root = find(r.id); groups.set(root, [...(groups.get(root) || []), r.id]); });
  return Array.from(groups.values()).filter((g) => g.length > 1);
}
