import { createParamDecorator, ExecutionContext, SetMetadata, ForbiddenException } from '@nestjs/common';
import { Action, AuthUser, can } from './perms';

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

export const ClientIp = createParamDecorator((_d: unknown, ctx: ExecutionContext): string => {
  const r = ctx.switchToHttp().getRequest();
  return r.ip || r.socket?.remoteAddress || '';
});

export function assertCan(user: AuthUser, resource: string, action: Action) {
  if (!can(user, resource, action)) throw new ForbiddenException('You do not have permission to perform this action');
}
