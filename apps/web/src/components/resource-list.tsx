'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ResDef } from '@/lib/resources';
import { downloadCsvUrl } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { RecordForm } from './forms';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, Pager, Select, Spinner, Td, Th } from './ui';
import { ask, toast } from '@/lib/feedback';

export function ResourceList({ res, extraQuery, preset, embedded, onChanged }: {
  res: ResDef; extraQuery?: Record<string, any>; preset?: any; embedded?: boolean; onChanged?: () => void;
}) {
  const { can } = useAuth();
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const [importing, setImporting] = useState(false);
  const timer = useRef<any>();
  const [views, setViews] = useState<any[]>([]);
  const [viewId, setViewId] = useState('');
  const [debounced, setDebounced] = useState('');
  const extraKey = JSON.stringify(extraQuery || {});

  const loadViews = useCallback(() => { if (!embedded && !res.key.startsWith('_')) api('/views', { query: { resource: res.key } }).then((r) => setViews(r.data)).catch(() => {}); }, [embedded, res.key]);
  useEffect(() => { loadViews(); }, [loadViews]);
  const applyView = (id: string) => {
    setViewId(id);
    const v = views.find((x) => x.id === id);
    if (!v) { setQ(''); setFilters({}); setSort(''); return; }
    setQ(v.config.q || ''); setFilters(v.config.filters || {}); setSort(v.config.sort || ''); setPage(1);
  };
  const saveView = async () => {
    const name = prompt(t('Name') + '?');
    if (!name) return;
    const f: Record<string, string> = {}; Object.entries(filters).forEach(([k, v]) => { if (v) f[k] = v; });
    const share = can('reports', 'manage') && await ask('Share this view with everyone in your organization?');
    try { const v = await api('/views', { method: 'POST', body: { resource: res.key, name, isShared: share, config: { q, sort, filters: f } } }); await loadViews(); setViewId(v.id); } catch (e: any) { toast.error(e.message); }
  };
  const deleteView = async () => { if (!viewId || !await ask('Delete this saved view?')) return; await api(`/views/${viewId}`, { method: 'DELETE' }); setViewId(''); loadViews(); };
  useEffect(() => { clearTimeout(timer.current); timer.current = setTimeout(() => { setDebounced(q); setPage(1); }, 300); return () => clearTimeout(timer.current); }, [q]);

  const query = useCallback(() => ({ q: debounced, sort, page, pageSize: embedded ? 10 : 25, ...filters, ...(extraQuery || {}) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debounced, sort, page, filters, extraKey, embedded]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { const r = await api(`/${res.route}`, { query: query() }); setData(r.data); setMeta(r.meta); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [res.route, query]);
  useEffect(() => { load(); }, [load]);

  const changed = () => { load(); onChanged?.(); };
  const remove = async (r: any) => {
    if (!await ask(`Delete this ${res.singular.toLowerCase()}?`)) return;
    try { await api(`/${res.route}/${r.id}`, { method: 'DELETE' }); changed(); } catch (e: any) { toast.error(e.message); }
  };
  const complete = async (r: any) => { try { await api(`/activities/${r.id}/complete`, { method: 'POST' }); changed(); } catch (e: any) { toast.error(e.message); } };
  const toggleSort = (key: string) => setSort((s) => (s === key ? `-${key}` : s === `-${key}` ? '' : key));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="w-56 ps-8" placeholder={`${t('Search')} ${t(res.label)}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {res.filters?.map((f) => (
          <Select key={f.key} className="w-auto" value={filters[f.key] || ''} onChange={(e) => { setFilters((s) => ({ ...s, [f.key]: e.target.value })); setPage(1); }}>
            <option value="">{t(f.label)}: {t('all')}</option>
            {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        ))}
        {!embedded && (
          <div className="flex items-center gap-1">
            <Select className="w-auto" value={viewId} onChange={(e) => applyView(e.target.value)}><option value="">{t('Views')}</option>{views.map((v) => <option key={v.id} value={v.id}>{v.name}{v.isShared ? ' ★' : ''}</option>)}</Select>
            <Button size="sm" variant="secondary" type="button" onClick={saveView}>{t('Save view')}</Button>
            {viewId && <Button size="sm" variant="ghost" type="button" onClick={deleteView}><Trash2 className="h-3.5 w-3.5" /></Button>}
          </div>
        )}
        <div className="ms-auto flex gap-2">
          {res.importable && can(res.perm, 'import') && <Button variant="secondary" size="sm" onClick={() => setImporting(true)}><Upload className="h-3.5 w-3.5" />{t('Import CSV')}</Button>}
          {res.exportable && can(res.perm, 'export') && !embedded && (
            <a href={downloadCsvUrl(`/${res.route}/export`, { q: debounced, sort, ...filters, ...(extraQuery || {}) })}><Button variant="secondary" size="sm" type="button"><Download className="h-3.5 w-3.5" />{t('Export CSV')}</Button></a>
          )}
          {can(res.perm, 'create') && <Button size="sm" onClick={() => setEditing('new')}><Plus className="h-3.5 w-3.5" />{t('New')} {t(res.singular)}</Button>}
        </div>
      </div>
      <ErrorBox error={error} />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-white/50"><tr>
              {res.columns.map((c) => <Th key={c.key} onClick={c.sort ? () => toggleSort(c.sort!) : undefined}>{t(c.label)}{c.sort && sort.replace('-', '') === c.sort ? (sort.startsWith('-') ? ' ↓' : ' ↑') : ''}</Th>)}
              <Th className="text-end">{t('Actions')}</Th>
            </tr></thead>
            <tbody className="divide-y divide-white/70">
              {data.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-white/60">
                  {res.columns.map((c) => <Td key={c.key}>{c.render(r)}</Td>)}
                  <Td className="whitespace-nowrap text-end">
                    {res.key === 'activities' && r.status !== 'Completed' && can('activities', 'update') && <button title="Mark complete" className="me-1 rounded p-1 text-green-600 hover:bg-green-50" onClick={() => complete(r)}><CheckCircle2 className="h-4 w-4" /></button>}
                    {can(res.perm, 'update') && <button title="Edit" className="me-1 rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></button>}
                    {can(res.perm, 'delete') && <button title="Delete" className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <Spinner />}
        {!loading && data.length === 0 && <Empty>{t('No records found')}</Empty>}
        <Pager meta={meta} onPage={setPage} />
      </Card>

      {editing && (
        <RecordForm
          title={editing === 'new' ? `New ${res.singular.toLowerCase()}` : `Edit ${res.singular.toLowerCase()}`}
          fields={res.fields} customEntity={res.custom ? res.key : undefined} initial={editing === 'new' ? undefined : editing}
          preset={editing === 'new' ? preset : undefined} onClose={() => setEditing(null)}
          onSubmit={async (payload) => {
            if (editing === 'new') {
              if (['leads', 'contacts', 'accounts'].includes(res.key)) {
                let cancelled = false;
                try {
                  const dq: any = { resource: res.key, email: payload.email, phone: payload.phone, firstName: payload.firstName, lastName: payload.lastName, company: payload.company, name: payload.name };
                  const d = await api('/duplicates/check', { query: dq });
                  if (d.data.length && !await ask(`${t('Possible duplicates')}:\n` + d.data.map((x: any) => `• ${x.label} ${x.sub ? '(' + x.sub + ')' : ''}`).join('\n') + '\n\nCreate anyway?')) cancelled = true;
                } catch { /* the check is advisory only */ }
                if (cancelled) throw new Error('Creation cancelled');
              }
              await api(`/${res.route}`, { method: 'POST', body: payload });
            }
            else await api(`/${res.route}/${editing.id}`, { method: 'PATCH', body: payload });
            setEditing(null); changed();
          }}
        />
      )}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={() => { setImporting(false); changed(); }} />}
    </div>
  );
}

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setError(null);
    try { setResult(await api('/leads/import', { method: 'POST', body: { csv } })); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="Import leads from CSV" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Required column: <code>lastName</code>. Optional: firstName, company, email, phone, source, status, rating, description. Max 5000 rows.</p>
        <Field label="CSV file"><input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} /></Field>
        {csv && <p className="text-xs text-slate-500">{csv.split('\n').length - 1} lines loaded.</p>}
        <ErrorBox error={error} />
        {result && (
          <div className="rounded-md bg-slate-50 p-3 text-sm">
            <p>Created <b>{result.created}</b> of {result.total}. Failed: <b>{result.failed}</b>.</p>
            {result.errors.map((e: any) => <p key={e.row} className="text-xs text-red-600">Row {e.row}: {e.error}</p>)}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={result ? onDone : onClose}>{result ? 'Close' : 'Cancel'}</Button>
          {!result && <Button onClick={run} loading={busy} disabled={!csv}>Import</Button>}
        </div>
      </div>
    </Modal>
  );
}
