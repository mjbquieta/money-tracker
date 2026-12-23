import { randomUUID, createHash } from 'crypto';

export function createTestUser(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    email: `user-${Date.now()}@test.com`,
    name: 'Test User',
    username: `testuser_${Date.now()}`,
    password: 'StrongP@ss123',
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createTestCategory(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    userId: randomUUID(),
    parentId: null,
    name: `Category ${Date.now()}`,
    type: 'EXPENSE',
    color: '#34D399',
    icon: 'utensils',
    monthlyLimit: null,
    isDefault: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createTestTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    userId: randomUUID(),
    type: 'EXPENSE',
    name: 'Test Transaction',
    note: null,
    amount: 50.0,
    date: new Date('2026-12-18T00:00:00.000Z'),
    categoryId: randomUUID(),
    recurringRuleId: null,
    occurrenceDate: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createTestRecurringRule(
  overrides: Record<string, unknown> = {},
) {
  return {
    id: randomUUID(),
    userId: randomUUID(),
    type: 'EXPENSE',
    name: 'Monthly Rent',
    note: null,
    amount: 1500.0,
    categoryId: randomUUID(),
    frequency: 'MONTHLY',
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: null,
    nextRunDate: new Date('2026-01-01T00:00:00.000Z'),
    lastRunDate: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createTestRefreshToken(
  overrides: Record<string, unknown> = {},
) {
  const rawToken = randomUUID();
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  return {
    id: randomUUID(),
    tokenHash,
    rawToken,
    userId: randomUUID(),
    userAgent: 'Mozilla/5.0 Test',
    ipAddress: '127.0.0.1',
    isRevoked: false,
    expiresAt,
    lastUsedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

export function createTestFeatureRequest(
  overrides: Record<string, unknown> = {},
) {
  return {
    id: randomUUID(),
    title: 'Test Feature Request',
    description: 'Detailed description of a helpful Prospera feature.',
    status: 'REQUESTED',
    area: 'CORE',
    userId: randomUUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createTestFeatureVote(overrides: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    featureRequestId: randomUUID(),
    userId: randomUUID(),
    createdAt: new Date(),
    ...overrides,
  };
}
