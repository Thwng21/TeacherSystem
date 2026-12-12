import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../decorators';
import { RolesGuard } from './roles.guard';

function ctx(user: unknown): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const meta = (values: Record<string, unknown>) =>
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => values[key as string]);

  afterEach(() => jest.restoreAllMocks());

  it('allows routes without role requirements', () => {
    meta({});
    expect(guard.canActivate(ctx({ roles: ['STUDENT'] }))).toBe(true);
  });

  it('allows public routes', () => {
    meta({ [IS_PUBLIC_KEY]: true, [ROLES_KEY]: ['SYSTEM_ADMIN'] });
    expect(guard.canActivate(ctx(undefined))).toBe(true);
  });

  it('allows a user holding any required role', () => {
    meta({ [ROLES_KEY]: ['SYSTEM_ADMIN', 'TEACHER'] });
    expect(guard.canActivate(ctx({ roles: ['TEACHER'] }))).toBe(true);
  });

  it('blocks students from teacher endpoints', () => {
    meta({ [ROLES_KEY]: ['SYSTEM_ADMIN', 'TEACHER'] });
    expect(() => guard.canActivate(ctx({ roles: ['STUDENT'] }))).toThrow(ForbiddenException);
  });

  it('blocks when no user is attached', () => {
    meta({ [ROLES_KEY]: ['TEACHER'] });
    expect(() => guard.canActivate(ctx(undefined))).toThrow(ForbiddenException);
  });
});
