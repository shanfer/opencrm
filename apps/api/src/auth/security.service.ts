import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../common/audit.service';
import { AuthService } from './auth.service';
import { randomToken, sha256 } from '../common/crypto';
import { decryptSecret, encryptSecret } from '../lib/secrets';

authenticator.options = { window: 1 };

const SSO: Record<string, { name: string; env: string; auth: (c: any) => string; token: (c: any) => string; userinfo: string }> = {
  google: {
    name: 'Google', env: 'GOOGLE',
    auth: () => 'https://accounts.google.com/o/oauth2/v2/auth', token: () => 'https://oauth2.googleapis.com/token',
    userinfo: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
  microsoft: {
    name: 'Microsoft', env: 'MICROSOFT',
    auth: (c) => `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/authorize`,
    token: (c) => `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`,
    userinfo: 'https://graph.microsoft.com/oidc/userinfo',
  },
};

@Injectable()
export class SecurityService {
  private fails = new Map<string, number>();
  constructor(private prisma: PrismaService, private auth: AuthService, private audit: AuditService) {}

  // Encryption key for 2FA secrets. Set APP_SECRET explicitly in production; the fallback is derived from DATABASE_URL.
  private appSecret() { return process.env.APP_SECRET || sha256('opencrm-fallback:' + (process.env.DATABASE_URL || 'dev')); }

  // ---------- two-factor (TOTP) ----------
  async setup(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u) throw new UnauthorizedException();
    if (u.totpEnabled) throw new BadRequestException('Two-factor authentication is already enabled');
    const secret = authenticator.generateSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { totpSecret: encryptSecret(secret, this.appSecret()) } });
    const otpauth = authenticator.keyuri(u.email, 'OpenCRM', secret);
    return { secret, otpauth, qr: await QRCode.toDataURL(otpauth) };
  }

  private checkTotp(u: any, code: string) {
    if (!u.totpSecret) return false;
    try { return authenticator.check(String(code).replace(/\s/g, ''), decryptSecret(u.totpSecret, this.appSecret())); } catch { return false; }
  }

  async enable(userId: string, code: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || !this.checkTotp(u, code)) throw new BadRequestException('Invalid code');
    const codes = Array.from({ length: 8 }, () => { const t = randomToken(5); return `${t.slice(0, 5)}-${t.slice(5)}`; });
    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: true, recoveryCodes: codes.map((c) => sha256(c.replace('-', ''))) } });
    await this.audit.log(u.organizationId, u.id, 'users', u.id, '2fa_enabled');
    return { recoveryCodes: codes };
  }

  // Accepts a 6-digit authenticator code or a one-time recovery code.
  private async verifyAny(u: any, code: string): Promise<boolean> {
    const clean = String(code || '').trim().toLowerCase().replace(/[\s-]/g, '');
    if (/^\d{6}$/.test(clean)) return this.checkTotp(u, clean);
    const hashes: string[] = Array.isArray(u.recoveryCodes) ? u.recoveryCodes : [];
    const h = sha256(clean);
    if (clean.length === 10 && hashes.includes(h)) {
      await this.prisma.user.update({ where: { id: u.id }, data: { recoveryCodes: hashes.filter((x) => x !== h) } });
      return true;
    }
    return false;
  }

  async disable(userId: string, password: string, code: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || !u.totpEnabled) throw new BadRequestException('Two-factor authentication is not enabled');
    if (!(await bcrypt.compare(password || '', u.passwordHash)) || !(await this.verifyAny(u, code))) throw new BadRequestException('Password or code is incorrect');
    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: false, totpSecret: null, recoveryCodes: [] as any } });
    await this.audit.log(u.organizationId, u.id, 'users', u.id, '2fa_disabled');
    return { ok: true };
  }

  async verifyLogin(challenge: string, code: string, ip?: string, ua?: string) {
    const th = sha256(challenge || '');
    const t = await this.prisma.authToken.findUnique({ where: { tokenHash: th } });
    if (!t || t.type !== 'mfa' || t.usedAt || t.expiresAt < new Date()) throw new UnauthorizedException('Sign-in expired, please start again');
    const u = await this.prisma.user.findUnique({ where: { id: t.userId } });
    if (!u || u.status !== 'active') throw new UnauthorizedException();
    if (!(await this.verifyAny(u, code))) {
      const n = (this.fails.get(th) || 0) + 1;
      this.fails.set(th, n);
      if (n >= 5) { await this.prisma.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }); this.fails.delete(th); }
      throw new UnauthorizedException('Invalid code');
    }
    this.fails.delete(th);
    await this.prisma.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } });
    return this.auth.finishLogin(u.id, ip, ua);
  }

  // ---------- Google / Microsoft sign-in (OpenID Connect authorization-code flow) ----------
  private cfg(id: string) {
    const d = SSO[id]; if (!d) return null;
    const clientId = process.env[`${d.env}_CLIENT_ID`]; const clientSecret = process.env[`${d.env}_CLIENT_SECRET`];
    if (!clientId || !clientSecret) return null;
    const tenant = process.env.MICROSOFT_TENANT_ID;
    // Multi-tenant Microsoft endpoints can return unverified emails; require one specific tenant.
    if (id === 'microsoft' && (!tenant || ['common', 'organizations', 'consumers'].includes(tenant))) return null;
    return { d, clientId, clientSecret, tenant };
  }
  providers() { return Object.keys(SSO).filter((id) => this.cfg(id)).map((id) => ({ id, name: SSO[id].name })); }
  redirectUri(id: string) { return `${process.env.APP_URL || 'http://localhost:3000'}/api/auth/sso/${id}/callback`; }

  authorizeUrl(id: string, state: string) {
    const c = this.cfg(id); if (!c) throw new BadRequestException('Provider not configured');
    const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: this.redirectUri(id), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
    return `${c.d.auth(c)}?${q.toString()}`;
  }

  async handleCallback(id: string, code: string, ip?: string, ua?: string): Promise<{ token: string; expiresAt: Date }> {
    const c = this.cfg(id); if (!c) throw new BadRequestException('Provider not configured');
    const f: any = (globalThis as any).fetch;
    const tr = await f(c.d.token(c), {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: this.redirectUri(id), grant_type: 'authorization_code' }).toString(),
    });
    const tj: any = await tr.json();
    if (!tr.ok || !tj.access_token) throw new UnauthorizedException('Could not complete sign-in with the provider');
    const ur = await f(c.d.userinfo, { headers: { Authorization: `Bearer ${tj.access_token}` } });
    const info: any = await ur.json();
    const email = String(info.email || '').toLowerCase();
    if (!email) throw new UnauthorizedException('The provider did not return an email address');
    if (id === 'google' && info.email_verified !== true) throw new UnauthorizedException('Your Google email is not verified');
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Safety: only people who already have an account (or accepted an invitation) can sign in. No auto-provisioning.
    if (!user || user.status !== 'active') throw new UnauthorizedException('No active OpenCRM account for this email. Ask an administrator to invite you.');
    await this.prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: user.emailVerifiedAt || new Date() } });
    return this.auth.finishLogin(user.id, ip, ua);
  }
}
