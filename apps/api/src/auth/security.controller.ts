import { Body, Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { ClientIp, CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/perms';
import { randomToken } from '../common/crypto';
import { setCookie } from './auth.controller';
import { SecurityService } from './security.service';

@ApiTags('auth')
@Controller('auth')
export class SecurityController {
  constructor(private sec: SecurityService) {}

  @Post('2fa/setup') setup(@CurrentUser() u: AuthUser) { return this.sec.setup(u.id); }
  @Post('2fa/enable') enable(@CurrentUser() u: AuthUser, @Body() b: any) { return this.sec.enable(u.id, b?.code); }
  @Post('2fa/disable') disable(@CurrentUser() u: AuthUser, @Body() b: any) { return this.sec.disable(u.id, b?.password, b?.code); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('2fa/verify')
  async verify(@Body() b: any, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const s = await this.sec.verifyLogin(b?.challenge, b?.code, ip, req.headers['user-agent']);
    setCookie(res, s.token, s.expiresAt);
    return { ok: true };
  }

  @Public() @Get('providers') providers() { return { data: this.sec.providers() }; }

  @Public() @Get('sso/:provider/start')
  start(@Param('provider') provider: string, @Res() res: Response) {
    const state = randomToken(16);
    const url = this.sec.authorizeUrl(provider, state);
    res.cookie('sso_state', `${provider}:${state}`, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', maxAge: 10 * 60 * 1000, path: '/api/auth/sso' });
    res.redirect(url);
  }

  @Public() @Throttle({ default: { limit: 20, ttl: 60_000 } }) @Get('sso/:provider/callback')
  async callback(@Param('provider') provider: string, @Query('code') code: string, @Query('state') state: string, @Query('error') err: string,
    @Req() req: Request, @Res() res: Response, @ClientIp() ip: string) {
    const app = process.env.APP_URL || 'http://localhost:3000';
    const fail = (m: string) => res.redirect(`${app}/login?error=${encodeURIComponent(m)}`);
    res.clearCookie('sso_state', { path: '/api/auth/sso' });
    if (err) return fail('Sign-in was cancelled');
    if (!code || !state || req.cookies?.sso_state !== `${provider}:${state}`) return fail('Sign-in session expired, please try again');
    try {
      const s = await this.sec.handleCallback(provider, code, ip, req.headers['user-agent']);
      setCookie(res, s.token, s.expiresAt);
      res.redirect(`${app}/dashboard`);
    } catch (e: any) { fail(e?.message || 'Sign-in failed'); }
  }
}
