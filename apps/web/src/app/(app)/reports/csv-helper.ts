export function csvDownloadFromRep(rep: any, name: string) {
  const esc = (v: any) => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const text = [rep.columns.map((c: any) => esc(c.label)).join(','), ...rep.rows.map((r: any) => rep.columns.map((c: any) => esc(r[c.key])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${name || 'report'}.csv`; a.click();
}
