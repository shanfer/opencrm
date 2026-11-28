// CSV output with spreadsheet formula-injection protection.
function getPath(o: any, path: string): any {
  return path.split('.').reduce((a: any, k: string) => (a == null ? undefined : a[k]), o);
}

export function csvCell(v: any): string {
  if (v === null || v === undefined) return '';
  let s: string;
  if (v instanceof Date) s = v.toISOString();
  else if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  // Neutralise formulas (=, +, -, @, tab, CR) in text values; real numbers are left alone.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv(columns: { key: string; label: string }[], rows: any[]): string {
  const head = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(getPath(r, c.key))).join(','));
  return [head, ...body].join('\r\n') + '\r\n';
}
