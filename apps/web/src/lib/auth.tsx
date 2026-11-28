'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { setBaseCurrency } from './utils';

type Perms = Record<string, { actions: string[]; scope: string }>;
interface Ctx {
  user: any; org: { currency: string; rates: Record<string, number> }; perms: Perms; loading: boolean;
  can: (resource: string, action?: string) => boolean;
  logout: () => Promise<void>; refresh: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [perms, setPerms] = useState<Perms>({});
  const [org, setOrg] = useState<{ currency: string; rates: Record<string, number> }>({ currency: 'AED', rates: {} });
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refresh = useCallback(async () => {
    try { const r = await api('/auth/me'); setUser(r.user); setPerms(r.perms); if (r.org) { setOrg(r.org); setBaseCurrency(r.org.currency); } }
    catch { setUser(null); router.replace('/login'); }
    finally { setLoading(false); }
  }, [router]);

  useEffect(() => { refresh(); }, [refresh]);

  const can = (resource: string, action = 'read') => !!perms[resource]?.actions?.includes(action);
  const logout = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch {} router.replace('/login'); };

  return <AuthCtx.Provider value={{ user, org, perms, loading, can, logout, refresh }}>{children}</AuthCtx.Provider>;
}
