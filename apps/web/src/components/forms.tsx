'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { FieldDef, FT } from '@/lib/resources';
import { toDateInput, toLocalInput } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { Button, ErrorBox, Field, Input, Modal, Select, Textarea } from './ui';

const SIMPLE_LOOKUPS = ['users', 'stages', 'roles'];

export function LookupSelect({ resource, value, onChange, required, disabled }: { resource: string; value: string; onChange: (id: string, item?: any) => void; required?: boolean; disabled?: boolean }) {
  const simple = SIMPLE_LOOKUPS.includes(resource);
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [label, setLabel] = useState('');
  const [open, setOpen] = useState(false);
  const timer = useRef<any>();

  useEffect(() => { if (simple) api(`/lookup/${resource}`).then((r) => setItems(r.data)).catch(() => {}); }, [resource, simple]);
  useEffect(() => {
    if (simple) return;
    if (!value) { setLabel(''); return; }
    api(`/lookup/${resource}`, { query: { id: value } }).then((r) => setLabel(r.data[0]?.label || '')).catch(() => {});
  }, [value, resource, simple]);

  if (simple) {
    return (
      <Select value={value || ''} required={required} disabled={disabled} onChange={(e) => onChange(e.target.value, items.find((i) => i.id === e.target.value))}>
        <option value="">{required ? 'Select…' : '— None —'}</option>
        {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
      </Select>
    );
  }
  const search = (text: string) => {
    setQ(text); setOpen(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => api(`/lookup/${resource}`, { query: { q: text } }).then((r) => setItems(r.data)).catch(() => {}), 250);
  };
  return (
    <div className="relative">
      <Input value={open ? q : label} placeholder="Search…" disabled={disabled}
        onFocus={() => { setOpen(true); setQ(''); search(''); }} onChange={(e) => search(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 200)} />
      {value && !disabled && <button type="button" className="absolute end-2 top-2 text-xs text-slate-400 hover:text-slate-700" onMouseDown={(e) => { e.preventDefault(); onChange(''); setLabel(''); }}>clear</button>}
      {open && (
        <div className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-white shadow-lg">
          {items.length === 0 && <div className="px-3 py-2 text-sm text-slate-400">No results</div>}
          {items.map((i) => (
            <button type="button" key={i.id} onMouseDown={(e) => { e.preventDefault(); onChange(i.id, i); setLabel(i.label); setOpen(false); }}
              className="block w-full px-3 py-2 text-start text-sm hover:bg-slate-100">{i.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function FieldInput({ f, value, onChange }: { f: FieldDef; value: any; onChange: (v: any) => void }) {
  const t: FT = f.type;
  if (t === 'lookup') return <LookupSelect resource={f.lookup!} value={value || ''} onChange={(id) => onChange(id)} required={f.required} />;
  if (t === 'select') return (
    <Select value={value ?? ''} required={f.required} onChange={(e) => onChange(e.target.value)}>
      <option value="">{f.required ? 'Select…' : '— None —'}</option>
      {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
    </Select>
  );
  if (t === 'textarea') return <Textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  if (t === 'checkbox') return <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
  const type = ({ text: 'text', email: 'email', tel: 'tel', url: 'url', number: 'number', currency: 'number', date: 'date', datetime: 'datetime-local' } as any)[t];
  return <Input type={type} step={t === 'currency' ? '0.01' : undefined} required={f.required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

const toForm = (f: FieldDef, v: any) => {
  if (v === null || v === undefined) return f.type === 'checkbox' ? false : '';
  if (f.type === 'date') return toDateInput(v);
  if (f.type === 'datetime') return toLocalInput(v);
  if (f.type === 'currency' || f.type === 'number') return String(v);
  return v;
};

export function customToFields(defs: any[]): FieldDef[] {
  const map: Record<string, FT> = { text: 'text', number: 'number', currency: 'currency', date: 'date', datetime: 'datetime', dropdown: 'select', checkbox: 'checkbox', email: 'email', phone: 'tel', url: 'url' };
  return defs.map((d) => ({ key: `custom.${d.key}`, label: d.label, type: map[d.type] || 'text', options: d.options || undefined, required: d.required }));
}

export function RecordForm({ title, fields, customEntity, initial, preset, onSubmit, onClose, submitLabel = 'Save' }: {
  title: string; fields: FieldDef[]; customEntity?: string; initial?: any; preset?: any;
  onSubmit: (payload: any) => Promise<void>; onClose: () => void; submitLabel?: string;
}) {
  const { t } = useI18n();
  const [defs, setDefs] = useState<FieldDef[]>([]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!initial?.id;

  useEffect(() => {
    if (customEntity) api('/custom-fields', { query: { entity: customEntity, pageSize: 200 } }).then((r) => setDefs(customToFields(r.data))).catch(() => {});
  }, [customEntity]);

  useEffect(() => {
    const v: Record<string, any> = {};
    [...fields, ...defs].forEach((f) => {
      if (f.key.startsWith('custom.')) v[f.key] = toForm(f, initial?.custom?.[f.key.slice(7)]);
      else v[f.key] = initial ? toForm(f, initial[f.key]) : preset && preset[f.key] !== undefined ? preset[f.key] : f.type === 'checkbox' ? (f.key === 'isActive' ? true : false) : '';
    });
    setValues((prev) => ({ ...v, ...prev }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defs, initial]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const payload: any = { ...(preset || {}) };
    const custom: Record<string, any> = {};
    for (const f of [...fields, ...defs]) {
      let v = values[f.key];
      const isCustom = f.key.startsWith('custom.');
      if (f.type === 'datetime' && v) v = new Date(v).toISOString();
      if (f.type === 'number' || f.type === 'currency') v = v === '' || v === undefined ? null : Number(v);
      if (v === '' || v === undefined) {
        if (f.type === 'select' && !isCustom) continue; // enums are not clearable
        if (!isEdit && !isCustom) continue;
        v = null;
      }
      if (isCustom) custom[f.key.slice(7)] = v; else payload[f.key] = v;
    }
    if (defs.length) payload.custom = custom;
    try { await onSubmit(payload); } catch (err: any) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <Field key={f.key} label={t(f.label)} required={f.required} className={f.span === 2 ? 'sm:col-span-2' : ''}>
              <FieldInput f={f} value={values[f.key]} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
            </Field>
          ))}
        </div>
        {defs.length > 0 && (
          <>
            <div className="border-t pt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Custom fields')}</div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {defs.map((f) => (
                <Field key={f.key} label={f.label} required={f.required}>
                  <FieldInput f={f} value={values[f.key]} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
                </Field>
              ))}
            </div>
          </>
        )}
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" loading={busy}>{t(submitLabel)}</Button>
        </div>
      </form>
    </Modal>
  );
}
