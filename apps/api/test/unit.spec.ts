import { toCsv, csvCell } from '../src/lib/csv';
import { calcQuote } from '../src/lib/quote-calc';
import { scoreLead } from '../src/lib/lead-score';
import { evaluateConditions, renderTemplate } from '../src/lib/conditions';
import { can, defaultRoles, scopeFor, type AuthUser } from '../src/common/perms';

describe('quote calculation', () => {
  it('computes subtotal, discount, VAT and total', () => {
    const r = calcQuote([{ quantity: 2, unitPrice: 100, discountPct: 10 }, { quantity: 1, unitPrice: 50 }], 5);
    expect(r.subtotal).toBe(250);
    expect(r.discountTotal).toBe(20);
    expect(r.vatTotal).toBe(11.5);
    expect(r.total).toBe(241.5);
    expect(r.lines.map((l) => l.lineTotal)).toEqual([180, 50]);
  });
  it('handles empty quotes', () => { expect(calcQuote([], 5).total).toBe(0); });
});

describe('csv', () => {
  it('neutralises formula injection in strings but not numbers', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell(-5)).toBe('-5');
  });
  it('escapes quotes and commas', () => {
    expect(toCsv([{ key: 'a', label: 'A' }], [{ a: 'x,"y"' }])).toBe('A\r\n"x,""y"""\r\n');
  });
  it('reads nested keys', () => { expect(toCsv([{ key: 'o.name', label: 'O' }], [{ o: { name: 'Z' } }])).toContain('Z'); });
});

describe('lead scoring', () => {
  it('rewards complete, referred, qualified leads and caps at 100', () => {
    expect(scoreLead({ email: 'a@b.c', phone: '1', company: 'X', source: 'Referral', status: 'Qualified', rating: 'Hot' })).toBe(100);
  });
  it('is zero for an empty new lead', () => { expect(scoreLead({})).toBe(0); });
});

describe('workflow conditions', () => {
  it('evaluates eq / empty / changed_to', () => {
    expect(evaluateConditions([{ field: 'ownerId', op: 'empty' }], { ownerId: null })).toBe(true);
    expect(evaluateConditions([{ field: 'status', op: 'changed_to', value: 'Qualified' }], { status: 'Qualified' }, { status: 'New' })).toBe(true);
    expect(evaluateConditions([{ field: 'status', op: 'changed_to', value: 'Qualified' }], { status: 'Qualified' }, { status: 'Qualified' })).toBe(false);
    expect(evaluateConditions([{ field: 'amount', op: 'gt', value: 100 }], { amount: 150 })).toBe(true);
  });
  it('rejects unknown operators', () => { expect(evaluateConditions([{ field: 'a', op: 'eval', value: 1 }], { a: 1 })).toBe(false); });
  it('renders templates', () => { expect(renderTemplate('Hi {{firstName}} {{lastName}}', { firstName: 'A', lastName: 'B' })).toBe('Hi A B'); });
});

describe('permissions', () => {
  const roles = Object.fromEntries(defaultRoles().map((r) => [r.name, r.permissions]));
  const user = (role: string, id = 'u1', team: string[] = []): AuthUser => ({ id, orgId: 'o', name: 'n', email: 'e', roleId: 'r', roleName: role, perms: roles[role], teamUserIds: team });

  it('read only users cannot write', () => {
    const u = user('Read Only User');
    expect(can(u, 'leads', 'read')).toBe(true);
    expect(can(u, 'leads', 'create')).toBe(false);
    expect(can(u, 'users', 'read')).toBe(false);
  });
  it('admin can do everything', () => { expect(can(user('System Administrator'), 'roles', 'manage')).toBe(true); });
  it('reps are restricted to their own leads', () => {
    expect(scopeFor(user('Sales Representative', 'rep1'), 'leads', ['ownerId'])).toEqual({ OR: [{ ownerId: { in: ['rep1'] } }] });
  });
  it('managers see all', () => { expect(scopeFor(user('Sales Manager'), 'leads', ['ownerId'])).toEqual({}); });
  it('no permission entry means no rows', () => { expect(scopeFor(user('Marketing User'), 'quotes', ['ownerId'])).toEqual({ id: '__none__' }); });
  it('team scope uses team members', () => {
    const u = user('Sales Manager', 'm', ['m', 'a', 'b']); u.perms = { leads: { actions: ['read'], scope: 'team' } };
    expect(scopeFor(u, 'leads', ['ownerId'])).toEqual({ OR: [{ ownerId: { in: ['m', 'a', 'b'] } }] });
  });
});

import { toBase, missingRates } from '../src/lib/currency';
import { periodRange, monthsOf, forecastCategory } from '../src/lib/forecast';
import { findDuplicateGroups, normName, normEmail, normPhone, normDomain } from '../src/lib/dedupe';
import { runReport } from '../src/lib/report-engine';
import { encryptSecret, decryptSecret } from '../src/lib/secrets';

describe('currency', () => {
  const s = { currency: 'AED', rates: { USD: 3.6725, EUR: 4 } };
  it('converts to base', () => {
    expect(toBase(100, 'USD', s)).toBe(367.25);
    expect(toBase(100, 'AED', s)).toBe(100);
    expect(toBase(100, undefined, s)).toBe(100);
  });
  it('reports missing rates', () => { expect(missingRates(['USD', 'GBP', 'AED'], s)).toEqual(['GBP']); });
});

describe('forecast periods', () => {
  it('computes ranges', () => {
    expect(periodRange('2026-Q4').start.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(periodRange('2026-Q4').end.toISOString()).toBe('2026-12-31T23:59:59.999Z');
    expect(periodRange('2026-02').end.toISOString()).toBe('2026-02-28T23:59:59.999Z');
    expect(monthsOf('2026-Q1')).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(monthsOf('2026').length).toBe(12);
  });
  it('rejects bad periods', () => { let ok = false; try { periodRange('nope'); } catch { ok = true; } expect(ok).toBe(true); });
  it('classifies categories', () => {
    expect(forecastCategory(80, false, false)).toBe('Commit');
    expect(forecastCategory(50, false, false)).toBe('Best Case');
    expect(forecastCategory(10, false, false)).toBe('Pipeline');
    expect(forecastCategory(100, true, false)).toBe('Closed');
    expect(forecastCategory(0, false, true)).toBe('Omitted');
  });
});

describe('duplicate detection', () => {
  it('normalises', () => {
    expect(normName('Gulf Logistics L.L.C.')).toBe('gulf logistics');
    expect(normName('GULF  logistics LLC')).toBe('gulf logistics');
    expect(normEmail(' A@B.com ')).toBe('a@b.com');
    expect(normPhone('+971 50 123 4567')).toBe('501234567');
    expect(normDomain('https://www.Example.com/x')).toBe('example.com');
  });
  it('groups records that share any key (transitively)', () => {
    const rows = [{ id: 'a', e: 'x@y.z', p: '1' }, { id: 'b', e: 'x@y.z', p: '2' }, { id: 'c', e: 'q@y.z', p: '2' }, { id: 'd', e: 'solo@y.z', p: '9' }];
    const g = findDuplicateGroups(rows, [(r) => r.e, (r) => r.p]);
    expect(g.length).toBe(1);
    expect(g[0].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('report engine', () => {
  const rows = [{ status: 'New', score: 10 }, { status: 'New', score: 30 }, { status: 'Won', score: 50 }];
  it('counts by group', () => {
    const r = runReport(rows, { entity: 'leads', groupBy: 'status', metric: 'count' });
    expect(r.rows[0]).toEqual({ group: 'New', count: 2, value: 2 });
  });
  it('sums and averages with filters', () => {
    expect(runReport(rows, { entity: 'leads', groupBy: 'status', metric: 'sum', metricField: 'score' }).rows.find((x) => x.group === 'New').value).toBe(40);
    expect(runReport(rows, { entity: 'leads', metric: 'avg', metricField: 'score', filters: [{ field: 'status', op: 'eq', value: 'New' }] }).rows[0].value).toBe(20);
  });
  it('buckets by month', () => {
    const r = runReport([{ d: '2026-01-15T00:00:00Z' }, { d: '2026-01-20T00:00:00Z' }, { d: '2026-02-01T00:00:00Z' }], { entity: 'x', groupBy: 'd:month', metric: 'count' });
    expect(r.rows.map((x) => x.group)).toEqual(['2026-01', '2026-02']);
  });
});

describe('secrets', () => {
  it('round-trips and rejects the wrong key', () => {
    const blob = encryptSecret('JBSWY3DPEHPK3PXP', 'k1');
    expect(decryptSecret(blob, 'k1')).toBe('JBSWY3DPEHPK3PXP');
    let failed = false; try { decryptSecret(blob, 'k2'); } catch { failed = true; }
    expect(failed).toBe(true);
  });
});
