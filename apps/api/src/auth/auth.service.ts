import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PrismaService } from '../prisma.service';
import { MailService } from '../common/mail.service';
import { AuditService } from '../common/audit.service';
import { randomToken, sha256 } from '../common/crypto';
import { bootstrapOrganization } from '../bootstrap/bootstrap';

const password = z.string().min(8, 'At least 8 characters').max(100)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Must contain a letter and a digit');
const email = z.string().trim().toLowerCase().email().max(255);

export const registerSchema = z.object({ orgName: z.string().trim().min(2).max(120), name: z.string().trim().min(1).max(120), email, password });
export const loginSchema = z.object({ email, password: z.string().min(1).max(100) });

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'org';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private mail: MailService, private audit: AuditService) {}

  private appUrl() { return process.env.APP_URL || 'http://localhost:3000'; }
  private sessionDays() { return Number(process.env.SESSION_DAYS || 7); }

  async createSession(userId: string, ip?: string, ua?: string) {
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + this.sessionDays() * 86400_000);
    await this.prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt, ip, userAgent: (ua || '').slice(0, 255) } });
    return { token, expiresAt };
  }

  async issueToken(userId: string, type: 'verify' | 'reset' | 'mfa', hours: number) {
    const token = randomToken(32);
    await this.prisma.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + hours * 3600_000) } });
    return token;
  }

  async register(input: any, ip?: string, ua?: string) {
    if (process.env.ALLOW_REGISTRATION === 'false') throw new ForbiddenException('Registration is disabled');
    const d = registerSchema.parse(input);
    if (await this.prisma.user.findUnique({ where: { email: d.email } })) throw new ConflictException('Email already registered');
    const hash = await bcrypt.hash(d.password, 12);
    const org = await this.prisma.organization.create({ data: { name: d.orgName, slug: `${slugify(d.orgName)}-${randomToken(3)}` } });
    const roles = await bootstrapOrganization(this.prisma, org.id);
    const user = await this.prisma.user.create({
      data: { organizationId: org.id, email: d.email, passwordHash: hash, name: d.name, roleId: roles['System Administrator'] },
    });
    const vt = await this.issueToken(user.id, 'verify', 48);
    await this.mail.send(user.email, 'Verify your OpenCRM email', `Welcome to OpenCRM!\n\nVerify your email: ${this.appUrl()}/verify-email?token=${vt}\n`);
    await this.audit.log(org.id, user.id, 'users', user.id, 'register', null, ip);
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true') return { verificationRequired: true };
    return { session: await this.createSession(user.id, ip, ua), verificationRequired: false };
  }

  async login(input: any, ip?: string, ua?: string) {
    const d = loginSchema.parse(input);
    const user = await this.prisma.user.findUnique({ where: { email: d.email } });
    const ok = await bcrypt.compare(d.password, user?.passwordHash || DUMMY_HASH);
    if (!user || !ok || user.status !== 'active') throw new UnauthorizedException('Invalid email or password');
    if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && !user.emailVerifiedAt) throw new ForbiddenException('Please verify your email first');
    if (user.totpEnabled) {
      const challenge = await this.issueToken(user.id, 'mfa', 5 / 60);
      return { mfa: true, challenge } as any;
    }
    return this.finishLogin(user.id, ip, ua);
  }

  // Completes a login once all factors have been verified (password, optional 2FA, or SSO).
  async finishLogin(userId: string, ip?: string, ua?: string) {
    const user = await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    await this.audit.log(user.organizationId, user.id, 'users', user.id, 'login', null, ip);
    return this.createSession(user.id, ip, ua);
  }

  async logout(sid?: string) {
    if (sid) await this.prisma.session.deleteMany({ where: { tokenHash: sha256(sid) } });
  }

  async verifyEmail(token: string) {
    const t = await this.prisma.authToken.findUnique({ where: { tokenHash: sha256(token || '') } });
    if (!t || t.type !== 'verify' || t.usedAt || t.expiresAt < new Date()) throw new BadRequestException('Invalid or expired link');
    await this.prisma.$transaction([
      this.prisma.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: t.userId }, data: { emailVerifiedAt: new Date() } }),
    ]);
    return { ok: true };
  }

  async resendVerification(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || u.emailVerifiedAt) return { ok: true };
    const vt = await this.issueToken(u.id, 'verify', 48);
    await this.mail.send(u.email, 'Verify your OpenCRM email', `Verify your email: ${this.appUrl()}/verify-email?token=${vt}\n`);
    return { ok: true };
  }

  async forgotPassword(emailRaw: string) {
    const e = email.safeParse(emailRaw);
    if (e.success) {
      const u = await this.prisma.user.findUnique({ where: { email: e.data } });
      if (u && u.status === 'active') {
        const t = await this.issueToken(u.id, 'reset', 1);
        await this.mail.send(u.email, 'Reset your OpenCRM password', `Reset link (valid for 1 hour): ${this.appUrl()}/reset-password?token=${t}\n`);
      }
    }
    return { ok: true }; // always the same response: no account enumeration
  }

  async resetPassword(token: string, newPassword: string) {
    const pw = password.parse(newPassword);
    const t = await this.prisma.authToken.findUnique({ where: { tokenHash: sha256(token || '') } });
    if (!t || t.type !== 'reset' || t.usedAt || t.expiresAt < new Date()) throw new BadRequestException('Invalid or expired link');
    const hash = await bcrypt.hash(pw, 12);
    await this.prisma.$transaction([
      this.prisma.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: t.userId }, data: { passwordHash: hash } }),
      this.prisma.session.deleteMany({ where: { userId: t.userId } }),
    ]);
    return { ok: true };
  }

  async changePassword(userId: string, current: string, next: string, keepSid?: string) {
    const pw = password.parse(next);
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || !(await bcrypt.compare(current || '', u.passwordHash))) throw new BadRequestException('Current password is incorrect');
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(pw, 12) } });
    await this.prisma.session.deleteMany({ where: { userId, ...(keepSid ? { tokenHash: { not: sha256(keepSid) } } : {}) } });
    return { ok: true };
  }

  async acceptInvite(input: any, ip?: string, ua?: string) {
    const d = z.object({ token: z.string().min(10), name: z.string().trim().min(1).max(120), password }).parse(input);
    const inv = await this.prisma.invitation.findUnique({ where: { tokenHash: sha256(d.token) } });
    if (!inv || inv.acceptedAt || inv.expiresAt < new Date()) throw new BadRequestException('Invalid or expired invitation');
    if (await this.prisma.user.findUnique({ where: { email: inv.email } })) throw new ConflictException('Email already registered');
    const user = await this.prisma.user.create({
      data: { organizationId: inv.organizationId, email: inv.email, passwordHash: await bcrypt.hash(d.password, 12), name: d.name, roleId: inv.roleId, emailVerifiedAt: new Date() },
    });
    await this.prisma.invitation.update({ where: { id: inv.id }, data: { acceptedAt: new Date() } });
    await this.audit.log(inv.organizationId, user.id, 'users', user.id, 'accept_invite', null, ip);
    return this.createSession(user.id, ip, ua);
  }
}
