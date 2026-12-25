import { Injectable } from '@nestjs/common';
import { AuthGuard } from './auth.guard';

export interface OptionalAuthUser {
  id: string;
  email: string;
  username?: string;
  tokenType?: 'full' | 'partial';
}

@Injectable()
export class OptionalTwoFactorAuthGuard extends AuthGuard {
  handleRequest<TUser = OptionalAuthUser | null>(
    err: unknown,
    user: unknown,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _info?: unknown,
  ): TUser {
    if (err || !user || typeof user !== 'object') {
      return null as TUser;
    }

    const candidate = user as { tokenType?: string };
    if (candidate.tokenType === 'partial') {
      return null as TUser;
    }

    return user as TUser;
  }
}
