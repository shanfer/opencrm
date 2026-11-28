import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

let BASE_CURRENCY = 'AED';
export const setBaseCurrency = (c: string) => { BASE_CURRENCY = c || 'AED'; };
export const getBaseCurrency = () => BASE_CURRENCY;
export const CURRENCIES = ['AED', 'USD', 'EUR', 'GBP', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EGP', 'JOD', 'INR', 'PKR', 'CAD', 'AUD', 'CHF', 'CNY', 'JPY', 'TRY'];
export const fmtMoney = (v: any, cur?: string) => {
  if (v === null || v === undefined || v === '') return '—';
  return `${cur || BASE_CURRENCY} ${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
};
export const fmtNum = (v: any) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));
export const fmtDate = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (v: any) => (v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const toDateInput = (v: any) => (v ? new Date(v).toISOString().slice(0, 10) : '');
export const toLocalInput = (v: any) => {
  if (!v) return '';
  const d = new Date(v); const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const downloadCsvUrl = (path: string, query: Record<string, any> = {}) => {
  const p = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
  return `/api${path}${p.toString() ? '?' + p.toString() : ''}`;
};
