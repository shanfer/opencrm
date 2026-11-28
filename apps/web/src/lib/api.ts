export class ApiError extends Error {
  status: number; details?: any;
  constructor(message: string, status: number, details?: any) { super(message); this.status = status; this.details = details; }
}

function qs(query?: Record<string, any>) {
  if (!query) return '';
  const p = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
  const s = p.toString();
  return s ? '?' + s : '';
}

async function handle(res: Response, path: string) {
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/') && !/^\/(login|register|forgot-password|reset-password|verify-email|accept-invite)/.test(location.pathname)) {
      location.href = '/login';
    }
    const e = data?.error;
    const detail = Array.isArray(e?.details) ? ' ' + e.details.map((d: any) => `${d.field}: ${d.issue}`).join('; ') : '';
    throw new ApiError((e?.message || res.statusText || 'Request failed') + detail, res.status, e?.details);
  }
  return data;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any; query?: Record<string, any> } = {}): Promise<T> {
  const res = await fetch('/api' + path + qs(opts.query), {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'OpenCRM' },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  return handle(res, path);
}

export async function upload<T = any>(path: string, form: FormData): Promise<T> {
  const res = await fetch('/api' + path, { method: 'POST', headers: { 'X-Requested-With': 'OpenCRM' }, body: form, credentials: 'same-origin' });
  return handle(res, path);
}
