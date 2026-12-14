'use client';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CURRENCIES, fmtMoney, toDateInput } from '@/lib/utils';
import { LookupSelect } from '@/components/forms';
import { Button, Card, ErrorBox, Field, Input, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { ask } from '@/lib/feedback';

const blank = () => ({ productId: '', description: '', quantity: 1, unitPrice: 0, discountPct: 0 });

function Editor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const router = useRouter(); const sp = useSearchParams(); const { can } = useAuth();
  const [f, setF] = useState<any>({ name: '', opportunityId: sp.get('opportunityId') || '', accountId: '', contactId: '', status: 'Draft', currency: '', validUntil: '', vatRate: 5, notes: '' });
  const [items, setItems] = useState<any[]>([blank()]);
  const [number, setNumber] = useState('');
  const [loading, setLoading] = useState(!isNew); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [saved, setSaved] = useState(false);
  const editable = isNew ? can('quotes', 'create') : can('quotes', 'update');

  useEffect(() => {
    if (isNew) {
      const oid = sp.get('opportunityId');
      if (oid) api('/opportunities/' + oid).then((o) => setF((s: any) => ({ ...s, name: `Quote for ${o.name}`, accountId: o.accountId || '', contactId: o.contactId || '' }))).catch(() => {});
      return;
    }
    api('/quotes/' + id).then((q) => {
      setNumber(q.number);
      setF({ name: q.name, opportunityId: q.opportunityId || '', accountId: q.accountId || '', contactId: q.contactId || '', status: q.status, currency: q.currency, validUntil: toDateInput(q.validUntil), vatRate: Number(q.vatRate), notes: q.notes || '' });
      setItems(q.items.map((i: any) => ({ productId: i.productId || '', description: i.description, quantity: i.quantity, unitPrice: Number(i.unitPrice), discountPct: Number(i.discountPct) })));
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [id, isNew, sp]);

  const gross = items.reduce((a, i) => a + i.quantity * i.unitPrice, 0);
  const disc = items.reduce((a, i) => a + i.quantity * i.unitPrice * ((i.discountPct || 0) / 100), 0);
  const vat = (gross - disc) * (Number(f.vatRate) / 100);
  const set = (i: number, patch: any) => setItems((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null); setSaved(false);
    const body = { ...f, currency: f.currency || null, validUntil: f.validUntil || null, vatRate: Number(f.vatRate), items: items.filter((i) => i.description.trim()).map((i) => ({ ...i, productId: i.productId || null })) };
    try {
      if (isNew) { const q = await api('/quotes', { method: 'POST', body }); router.replace('/quotes/' + q.id); }
      else { await api('/quotes/' + id, { method: 'PUT', body }); setSaved(true); }
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  const del = async () => { if (await ask('Delete this quote?')) { await api('/quotes/' + id, { method: 'DELETE' }); router.replace('/quotes'); } };

  if (loading) return <Spinner />;
  return (
    <form onSubmit={save}>
      <PageHeader title={isNew ? 'New quote' : `Quote ${number}`} actions={<>
        {!isNew && <a href={`/api/quotes/${id}/pdf`}><Button type="button" variant="secondary" size="sm"><Download className="h-3.5 w-3.5" />PDF</Button></a>}
        {!isNew && can('quotes', 'delete') && <Button type="button" variant="danger" size="sm" onClick={del}><Trash2 className="h-3.5 w-3.5" />Delete</Button>}
        {editable && <Button type="submit" loading={busy}>Save quote</Button>}
      </>} />
      <ErrorBox error={error} />{saved && <p className="mb-2 text-sm text-green-700">Saved.</p>}
      <Card className="mb-4 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Quote name" required className="lg:col-span-2"><Input required value={f.name} disabled={!editable} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Status"><Select value={f.status} disabled={!editable} onChange={(e) => setF({ ...f, status: e.target.value })}>{['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field label="Opportunity"><LookupSelect resource="opportunities" value={f.opportunityId} disabled={!editable} onChange={(v, item) => setF({ ...f, opportunityId: v, accountId: f.accountId || item?.extra?.accountId || '' })} /></Field>
        <Field label="Account"><LookupSelect resource="accounts" value={f.accountId} disabled={!editable} onChange={(v) => setF({ ...f, accountId: v })} /></Field>
        <Field label="Contact"><LookupSelect resource="contacts" value={f.contactId} disabled={!editable} onChange={(v) => setF({ ...f, contactId: v })} /></Field>
        <Field label="Valid until"><Input type="date" value={f.validUntil} disabled={!editable} onChange={(e) => setF({ ...f, validUntil: e.target.value })} /></Field>
        <Field label="Currency"><Select value={f.currency} disabled={!editable} onChange={(e) => setF({ ...f, currency: e.target.value })}><option value="">Default</option>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="VAT %"><Input type="number" min="0" max="100" step="0.01" value={f.vatRate} disabled={!editable} onChange={(e) => setF({ ...f, vatRate: e.target.value })} /></Field>
      </Card>
      <Card className="mb-4 p-5">
        <div className="mb-2 hidden grid-cols-12 gap-2 text-xs font-semibold uppercase text-slate-500 md:grid"><div className="col-span-3">Product</div><div className="col-span-3">Description</div><div className="col-span-1">Qty</div><div className="col-span-2">Unit price</div><div className="col-span-1">Disc %</div><div className="col-span-2 text-end">Line total</div></div>
        {items.map((i, idx) => (
          <div key={idx} className="mb-2 grid grid-cols-1 items-center gap-2 md:grid-cols-12">
            <div className="md:col-span-3"><LookupSelect resource="products" value={i.productId} disabled={!editable} onChange={(pid, item) => set(idx, { productId: pid, ...(item ? { description: item.extra.name, unitPrice: item.extra.price } : {}) })} /></div>
            <div className="md:col-span-3"><Input placeholder="Description" value={i.description} disabled={!editable} onChange={(e) => set(idx, { description: e.target.value })} /></div>
            <div className="md:col-span-1"><Input type="number" min="1" value={i.quantity} disabled={!editable} onChange={(e) => set(idx, { quantity: Number(e.target.value) })} /></div>
            <div className="md:col-span-2"><Input type="number" min="0" step="0.01" value={i.unitPrice} disabled={!editable} onChange={(e) => set(idx, { unitPrice: Number(e.target.value) })} /></div>
            <div className="md:col-span-1"><Input type="number" min="0" max="100" value={i.discountPct} disabled={!editable} onChange={(e) => set(idx, { discountPct: Number(e.target.value) })} /></div>
            <div className="flex items-center justify-end gap-2 text-sm md:col-span-2">{fmtMoney(i.quantity * i.unitPrice * (1 - (i.discountPct || 0) / 100), f.currency || undefined)}
              {editable && <button type="button" className="text-red-500" onClick={() => setItems(items.filter((_, j) => j !== idx))}><Trash2 className="h-4 w-4" /></button>}</div>
          </div>
        ))}
        {editable && <Button type="button" variant="secondary" size="sm" onClick={() => setItems([...items, blank()])}><Plus className="h-3.5 w-3.5" />Add line</Button>}
        <div className="ms-auto mt-4 max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{fmtMoney(gross, f.currency || undefined)}</span></div>
          <div className="flex justify-between"><span>Discount</span><span>-{fmtMoney(disc, f.currency || undefined)}</span></div>
          <div className="flex justify-between"><span>VAT ({f.vatRate}%)</span><span>{fmtMoney(vat, f.currency || undefined)}</span></div>
          <div className="flex justify-between border-t pt-1 text-base font-semibold"><span>Total</span><span>{fmtMoney(gross - disc + vat, f.currency || undefined)}</span></div>
          <p className="text-xs text-slate-400">Final totals are calculated by the server on save.</p>
        </div>
      </Card>
      <Field label="Notes"><Textarea value={f.notes} disabled={!editable} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </form>
  );
}
export default function QuotePage() { return <Suspense><Editor /></Suspense>; }
