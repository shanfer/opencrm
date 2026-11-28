import { Body, Controller, Get, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';
import { ClientIp, CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/perms';
import { PrismaService } from '../prisma.service';

export function setCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie('sid', token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', expires: expiresAt, path: '/',
  });
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private prisma: PrismaService) {}

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('register')
  async register(@Body() b: any, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const r: any = await this.auth.register(b, ip, req.headers['user-agent']);
    if (r.session) { setCookie(res, r.session.token, r.session.expiresAt); return { ok: true }; }
    return { ok: true, verificationRequired: true };
  }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('login')
  async login(@Body() b: any, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const s: any = await this.auth.login(b, ip, req.headers['user-agent']);
    if (s.mfa) return { mfaRequired: true, challenge: s.challenge };
    setCookie(res, s.token, s.expiresAt);
    return { ok: true };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.sid);
    res.clearCookie('sid', { path: '/' });
    return { ok: true };
  }

  @Get('me')
  async me(@CurrentUser() u: AuthUser) {
    const [row, org] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: u.id }, select: { totpEnabled: true } }),
      this.prisma.organization.findUnique({ where: { id: u.orgId }, select: { settings: true } }),
    ]);
    const st: any = org?.settings || {};
    return {
      user: { id: u.id, name: u.name, email: u.email, role: u.roleName, orgId: u.orgId, orgName: u.orgName, emailVerified: u.emailVerified, totpEnabled: !!row?.totpEnabled },
      org: { currency: (st.currency || 'AED').toUpperCase(), rates: st.rates || {} },
      perms: u.perms,
    };
  }

  @Patch('me')
  async updateMe(@CurrentUser() u: AuthUser, @Body() b: any) {
    const d = z.object({ name: z.string().trim().min(1).max(120) }).parse(b);
    await this.prisma.user.update({ where: { id: u.id }, data: { name: d.name } });
    return { ok: true };
  }

  @Post('change-password')
  async changePassword(@CurrentUser() u: AuthUser, @Body() b: any, @Req() req: Request) {
    return this.auth.changePassword(u.id, b?.currentPassword, b?.newPassword, req.cookies?.sid);
  }

  @Post('resend-verification')
  resend(@CurrentUser() u: AuthUser) { return this.auth.resendVerification(u.id); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('verify-email')
  verify(@Body() b: any, @Query('token') qt?: string) { return this.auth.verifyEmail(b?.token || qt); }

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } }) @Post('forgot-password')
  forgot(@Body() b: any) { return this.auth.forgotPassword(b?.email); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('reset-password')
  reset(@Body() b: any) { return this.auth.resetPassword(b?.token, b?.password); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('accept-invite')
  async accept(@Body() b: any, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const s = await this.auth.acceptInvite(b, ip, req.headers['user-agent']);
    setCookie(res, s.token, s.expiresAt);
    return { ok: true };
  }
}
