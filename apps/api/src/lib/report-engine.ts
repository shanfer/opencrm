import { Condition, evaluateConditions } from './conditions';

export interface ReportConfig {
  entity: string;
  groupBy?: string;               // field path, or "<field>:month"
  metric: 'count' | 'sum' | 'avg';
  metricField?: string;
  filters?: Condition[];
}

const getPath = (o: any, p: string) => p.split('.').reduce((a: any, k) => (a == null ? undefined : a[k]), o);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function runReport(rows: any[], cfg: ReportConfig) {
  const filtered = cfg.filters?.length ? rows.filter((r) => evaluateConditions(cfg.filters!, r)) : rows;
  const [gfield, gmode] = (cfg.groupBy || '').split(':');
  const groups = new Map<string, { count: number; sum: number }>();
  for (const r of filtered) {
    let key = 'All';
    if (gfield) {
      const v = getPath(r, gfield);
      key = v === null || v === undefined || v === '' ? '(none)' : gmode === 'month' ? new Date(v).toISOString().slice(0, 7) : String(v);
    }
    const g = groups.get(key) || { count: 0, sum: 0 };
    g.count++;
    if (cfg.metric !== 'count' && cfg.metricField) g.sum += Number(getPath(r, cfg.metricField)) || 0;
    groups.set(key, g);
  }
  let out = Array.from(groups.entries()).map(([group, g]) => ({
    group, count: g.count,
    value: cfg.metric === 'count' ? g.count : cfg.metric === 'sum' ? r2(g.sum) : g.count ? r2(g.sum / g.count) : 0,
  }));
  out = gmode === 'month' ? out.sort((a, b) => a.group.localeCompare(b.group)) : out.sort((a, b) => b.value - a.value);
  const label = cfg.metric === 'count' ? 'Count' : `${cfg.metric === 'sum' ? 'Total' : 'Average'} ${cfg.metricField || ''}`.trim();
  return { columns: [{ key: 'group', label: gfield || 'All' }, { key: 'count', label: 'Records' }, ...(cfg.metric !== 'count' ? [{ key: 'value', label }] : [])], rows: out, chart: { x: 'group', y: cfg.metric === 'count' ? 'count' : 'value' } };
}
