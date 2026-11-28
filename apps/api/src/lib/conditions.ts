// Safe rule evaluation: a JSON list of conditions, all of which must match. No eval.
export interface Condition {
  field: string;
  op: string;
  value?: any;
}

const num = (v: any) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const same = (a: any, b: any) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

export function evaluateConditions(conditions: Condition[], record: any, before?: any): boolean {
  for (const c of conditions || []) {
    const cur = record?.[c.field];
    const prev = before?.[c.field];
    let ok = false;
    switch (c.op) {
      case 'eq': ok = same(cur, c.value); break;
      case 'neq': ok = !same(cur, c.value); break;
      case 'gt': ok = num(cur) > num(c.value); break;
      case 'gte': ok = num(cur) >= num(c.value); break;
      case 'lt': ok = num(cur) < num(c.value); break;
      case 'lte': ok = num(cur) <= num(c.value); break;
      case 'contains': ok = String(cur ?? '').toLowerCase().includes(String(c.value ?? '').toLowerCase()); break;
      case 'in': ok = Array.isArray(c.value) && c.value.some((v: any) => same(cur, v)); break;
      case 'empty': ok = cur === null || cur === undefined || cur === ''; break;
      case 'notEmpty': ok = !(cur === null || cur === undefined || cur === ''); break;
      case 'changed': ok = !!before && !same(cur, prev); break;
      case 'changed_to': ok = !!before ? !same(cur, prev) && same(cur, c.value) : same(cur, c.value); break;
      default: ok = false;
    }
    if (!ok) return false;
  }
  return true;
}

export function renderTemplate(tpl: string, record: any): string {
  return String(tpl || '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, k) => {
    const v = k.split('.').reduce((a: any, p: string) => (a == null ? undefined : a[p]), record);
    return v === undefined || v === null ? '' : String(v);
  });
}
