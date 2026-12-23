import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminGuard, isAdminUser } from './admin.guard';

function createMockConfigService(
  env: Record<string, string | undefined>,
): ConfigService {
  return {
    get: jest.fn((key: string) => env[key]),
  } as unknown as ConfigService;
}

function createMockExecutionContext(user: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('isAdminUser', () => {
  it('defaults to false when no admin env vars are configured', () => {
    expect(
      isAdminUser(
        { id: 'u1', email: 'founder@example.com' },
        createMockConfigService({}),
      ),
    ).toBe(false);
  });

  it('returns false when user is null or undefined', () => {
    const config = createMockConfigService({
      ADMIN_EMAIL: 'founder@example.com',
    });
    expect(isAdminUser(null, config)).toBe(false);
    expect(isAdminUser(undefined, config)).toBe(false);
  });

  it('matches ADMIN_EMAIL, comma-separated ADMIN_EMAILS case-insensitively, and ADMIN_USER_IDS', () => {
    expect(
      isAdminUser(
        { id: 'u1', email: 'Founder@Example.com' },
        createMockConfigService({ ADMIN_EMAIL: ' founder@example.com ' }),
      ),
    ).toBe(true);

    expect(
      isAdminUser(
        { id: 'u1', email: 'b@x.com' },
        createMockConfigService({ ADMIN_EMAILS: 'a@x.com, B@X.COM , ' }),
      ),
    ).toBe(true);

    expect(
      isAdminUser(
        { id: 'u-admin', email: 'other@x.com' },
        createMockConfigService({ ADMIN_USER_IDS: 'u-first, u-admin ' }),
      ),
    ).toBe(true);

    expect(
      isAdminUser(
        { id: 'u-regular', email: 'regular@x.com' },
        createMockConfigService({
          ADMIN_EMAIL: 'founder@example.com',
          ADMIN_EMAILS: 'ops@example.com',
          ADMIN_USER_IDS: 'u-admin',
        }),
      ),
    ).toBe(false);
  });

  it('rejects partial 2FA tokens even if email or user id matches admin config', () => {
    const config = createMockConfigService({
      ADMIN_EMAIL: 'founder@example.com',
      ADMIN_USER_IDS: 'u1',
    });

    expect(
      isAdminUser(
        { id: 'u1', email: 'founder@example.com', tokenType: 'partial' },
        config,
      ),
    ).toBe(false);
  });
});

describe('AdminGuard', () => {
  it('allows admin user with full token', () => {
    const config = createMockConfigService({
      ADMIN_EMAIL: 'founder@example.com',
    });
    const guard = new AdminGuard(config);
    const ctx = createMockExecutionContext({
      id: 'u1',
      email: 'FOUNDER@example.com',
      tokenType: 'full',
    });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user is not admin, missing, or partial 2FA', () => {
    const config = createMockConfigService({
      ADMIN_EMAIL: 'founder@example.com',
    });
    const guard = new AdminGuard(config);

    expect(() =>
      guard.canActivate(
        createMockExecutionContext({ id: 'u2', email: 'user@example.com' }),
      ),
    ).toThrow(new ForbiddenException('Admin access required'));

    expect(() =>
      guard.canActivate(createMockExecutionContext(undefined)),
    ).toThrow(new ForbiddenException('Admin access required'));

    expect(() =>
      guard.canActivate(
        createMockExecutionContext({
          id: 'u1',
          email: 'founder@example.com',
          tokenType: 'partial',
        }),
      ),
    ).toThrow(new ForbiddenException('Admin access required'));
  });
});
