import { OptionalTwoFactorAuthGuard } from './optional-two-factor-auth.guard';

describe('OptionalTwoFactorAuthGuard', () => {
  let guard: OptionalTwoFactorAuthGuard;

  beforeEach(() => {
    guard = new OptionalTwoFactorAuthGuard();
  });

  it('returns null on missing or invalid JWT', () => {
    expect(guard.handleRequest(null, false)).toBeNull();
    expect(guard.handleRequest(null, null)).toBeNull();
    expect(guard.handleRequest(null, undefined)).toBeNull();
    expect(guard.handleRequest(new Error('expired'), null)).toBeNull();
    expect(
      guard.handleRequest(new Error('invalid signature'), {
        id: 'u1',
        email: 'a@b.com',
      }),
    ).toBeNull();
  });

  it('returns null on partial 2FA token', () => {
    expect(
      guard.handleRequest(null, {
        id: 'u1',
        email: 'a@b.com',
        tokenType: 'partial',
      }),
    ).toBeNull();
  });

  it('returns user on valid full JWT', () => {
    const userWithoutTokenType = { id: 'u1', email: 'a@b.com' };
    const fullUser = {
      id: 'u2',
      email: 'full@b.com',
      username: 'fulluser',
      tokenType: 'full' as const,
    };

    expect(guard.handleRequest(null, userWithoutTokenType)).toEqual(
      userWithoutTokenType,
    );
    expect(guard.handleRequest(null, fullUser)).toEqual(fullUser);
  });
});
