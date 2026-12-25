import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AdminCheckUser {
  id?: string;
  email?: string;
  tokenType?: string;
}

function parseCsvEnv(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function isAdminUser(
  user: AdminCheckUser | null | undefined,
  configService: ConfigService,
): boolean {
  if (!user || user.tokenType === 'partial') {
    return false;
  }

  const adminEmails = new Set<string>([
    ...parseCsvEnv(configService.get<string>('ADMIN_EMAILS')).map((email) =>
      email.toLowerCase(),
    ),
    ...parseCsvEnv(configService.get<string>('ADMIN_EMAIL')).map((email) =>
      email.toLowerCase(),
    ),
  ]);

  const adminUserIds = new Set<string>(
    parseCsvEnv(configService.get<string>('ADMIN_USER_IDS')),
  );

  if (adminEmails.size === 0 && adminUserIds.size === 0) {
    return false;
  }

  if (user.id && adminUserIds.has(user.id.trim())) {
    return true;
  }

  if (user.email && adminEmails.has(user.email.trim().toLowerCase())) {
    return true;
  }

  return false;
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AdminCheckUser }>();

    if (!isAdminUser(request.user, this.configService)) {
      throw new ForbiddenException('Admin access required');
    }

    return true;
  }
}
