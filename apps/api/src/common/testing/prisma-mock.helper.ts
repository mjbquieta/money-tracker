import { PrismaService } from '../../prisma/prisma.service';

type MockPrismaModel = {
  findFirst: jest.Mock;
  findMany: jest.Mock;
  findUnique: jest.Mock;
  create: jest.Mock;
  createMany: jest.Mock;
  update: jest.Mock;
  updateMany: jest.Mock;
  delete: jest.Mock;
  deleteMany: jest.Mock;
  count: jest.Mock;
  aggregate: jest.Mock;
  groupBy: jest.Mock;
};

function createMockModel(): MockPrismaModel {
  return {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    createMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
    count: jest.fn(),
    aggregate: jest.fn(),
    groupBy: jest.fn(),
  };
}

export type MockPrismaService = {
  [K in keyof PrismaService]: K extends '$transaction'
    ? jest.Mock
    : K extends '$connect' | '$disconnect'
      ? jest.Mock
      : MockPrismaModel;
};

export function createMockPrismaService(): MockPrismaService {
  const mock = {
    user: createMockModel(),
    settings: createMockModel(),
    category: createMockModel(),
    transaction: createMockModel(),
    recurringRule: createMockModel(),
    refreshToken: createMockModel(),
    twoFactorBackupCode: createMockModel(),
    featureRequest: createMockModel(),
    featureVote: createMockModel(),
    $transaction: jest.fn(),
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  } as unknown as MockPrismaService;

  mock.$transaction.mockImplementation(
    (
      fn: ((tx: MockPrismaService) => Promise<unknown>) | Promise<unknown>[],
    ) => {
      if (typeof fn === 'function') {
        return fn(mock);
      }
      return Promise.all(fn);
    },
  );

  return mock;
}
