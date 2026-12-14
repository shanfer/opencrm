'use client';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from './utils';

/* Module-level toast + confirm so they can be called from anywhere (event handlers, async code). */
type ToastKind = 'success' | 'error' | 'info';
type ToastItem = { id: number; kind: ToastKind; text: string };
type ConfirmReq = { id: number; message: string; title?: string; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void };

let seq = 0;
let toasts: ToastItem[] = [];
let confirms: ConfirmReq[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function push(kind: ToastKind, text: string) {
  const id = ++seq;
  toasts = [...toasts, { id, kind, text }].slice(-4);
  emit();
  setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
}
function dismiss(id: number) { toasts = toasts.filter((t) => t.id !== id); emit(); }

export const toast = {
  success: (m: string) => push('success', m),
  error: (m: string) => push('error', m),
  info: (m: string) => push('info', m),
};

/** Async replacement for window.confirm(): `if (!(await ask('Delete?'))) return;` */
export function ask(message: string, opts: { title?: string; confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    confirms = [...confirms, { id: ++seq, message, ...opts, danger: opts.danger ?? /delete|remove|merge/i.test(message), resolve }];
    emit();
  });
}
function settle(c: ConfirmReq, v: boolean) { confirms = confirms.filter((x) => x.id !== c.id); emit(); c.resolve(v); }

export function FeedbackHost() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const c = confirms[0];
  useEffect(() => {
    if (!c) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') settle(c, false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [c]);
  const icon = { success: <CheckCircle2 className="h-4 w-4 text-emerald-500" />, error: <XCircle className="h-4 w-4 text-red-500" />, info: <Info className="h-4 w-4 text-sky-500" /> };
  return (
    <>
      <div className="pointer-events-none fixed bottom-4 end-4 z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="pointer-events-auto flex animate-slide-up items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-pop">
            <span className="mt-0.5">{icon[t.kind]}</span>
            <span className="flex-1 break-words text-slate-700">{t.text}</span>
            <button onClick={() => dismiss(t.id)} className="text-slate-400 hover:text-slate-600" aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      {c && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && settle(c, false)}>
          <div role="alertdialog" className="w-full max-w-sm animate-pop rounded-xl bg-white p-5 shadow-pop">
            <div className="flex gap-3">
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', c.danger ? 'bg-red-100 text-red-600' : 'bg-brand-100 text-brand-700')}><AlertTriangle className="h-5 w-5" /></span>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{c.title || (c.danger ? 'Please confirm' : 'Confirm')}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{c.message}</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button autoFocus onClick={() => settle(c, false)} className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
              <button onClick={() => settle(c, true)} className={cn('rounded-md px-3.5 py-2 text-sm font-medium text-white', c.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700')}>{c.confirmLabel || (c.danger ? 'Confirm' : 'OK')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
