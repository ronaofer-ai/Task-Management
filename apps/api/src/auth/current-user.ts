import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { User } from '@taskflow/db';

export type AuthedRequest = import('express').Request & { user?: User };

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): User => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  return req.user!;
});
