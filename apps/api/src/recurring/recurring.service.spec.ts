import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UUID } from 'crypto';
import { RecurringService } from './recurring.service';
import {
  CreateRecurringRuleDto,
  UpdateRecurringRuleDto,
} from './recurring.dto';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrismaService } from '../common/testing/prisma-mock.helper';
import {
  createTestCategory,
  createTestRecurringRule,
} from '../common/testing/test-factory';
import {
  formatCalendarDate,
  parseCalendarDate,
} from '../common/helpers/date.helper';

interface CreateManyTransactionRow {
  userId: string;
  type: string;
  name: string;
  note: string | null;
  amount: number;
  date: Date;
  categoryId: string;
  recurringRuleId: string;
  occurrenceDate: Date;
}

interface RuleUpdateCall {
  where: { id: string };
  data: {
    lastRunDate?: Date | null;
    nextRunDate?: Date;
    isActive?: boolean;
    endDate?: Date | null;
    deletedAt?: Date;
  };
}

interface RuleCreateCall {
  data: {
    userId: string;
    name: string;
    startDate: Date;
    nextRunDate: Date;
    endDate: Date | null;
    lastRunDate: Date | null;
    isActive: boolean;
  };
}

describe('RecurringService', () => {
  let service: RecurringService;
  let prisma: ReturnType<typeof createMockPrismaService>;
  const userId = '11111111-1111-1111-1111-111111111111' as UUID;

  beforeEach(async () => {
    prisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecurringService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<RecurringService>(RecurringService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('materializeDue', () => {
    it('returns createdCount 0 and performs no writes when no rules are due', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([]);

      const res = await service.materializeDue(userId, '2026-12-18');

      expect(res).toEqual({ createdCount: 0 });
      expect(prisma.transaction.createMany).not.toHaveBeenCalled();
      expect(prisma.recurringRule.update).not.toHaveBeenCalled();
    });

    it('materializes missed monthly occurrences with anchor-day clamping and skipDuplicates', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          userId,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-01-31'),
          nextRunDate: parseCalendarDate('2026-01-31'),
          endDate: null,
        }),
      ]);
      prisma.transaction.createMany.mockResolvedValue({ count: 3 });

      const res = await service.materializeDue(userId, '2026-03-31');
      expect(res.createdCount).toBe(3);

      const createManyCalls = prisma.transaction.createMany.mock.calls as Array<
        [{ data: CreateManyTransactionRow[]; skipDuplicates?: boolean }]
      >;
      const createdRows = createManyCalls[0][0].data;
      expect(
        createdRows.map((r) => formatCalendarDate(r.occurrenceDate)),
      ).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
      expect(createdRows.map((r) => formatCalendarDate(r.date))).toEqual([
        '2026-01-31',
        '2026-02-28',
        '2026-03-31',
      ]);
      expect(createManyCalls[0][0].skipDuplicates).toBe(true);

      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        lastRunDate: parseCalendarDate('2026-03-31'),
        nextRunDate: parseCalendarDate('2026-04-30'),
      });
    });

    it('caps catch-up at 100 occurrences per rule per pass', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          userId,
          frequency: 'DAILY',
          startDate: parseCalendarDate('2025-01-01'),
          nextRunDate: parseCalendarDate('2025-01-01'),
        }),
      ]);
      prisma.transaction.createMany.mockResolvedValue({ count: 100 });

      const res = await service.materializeDue(userId, '2026-12-18');
      expect(res.createdCount).toBe(100);
      const createManyCalls = prisma.transaction.createMany.mock.calls as Array<
        [{ data: CreateManyTransactionRow[]; skipDuplicates?: boolean }]
      >;
      expect(createManyCalls[0][0].data).toHaveLength(100);
      expect(
        formatCalendarDate(createManyCalls[0][0].data[0].occurrenceDate),
      ).toBe('2025-01-01');
      expect(
        formatCalendarDate(createManyCalls[0][0].data[99].occurrenceDate),
      ).toBe('2025-04-10');

      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        lastRunDate: parseCalendarDate('2025-04-10'),
        nextRunDate: parseCalendarDate('2025-04-11'),
      });
    });

    it('deactivates a rule once nextRunDate passes endDate', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          userId,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-11-01'),
          nextRunDate: parseCalendarDate('2026-12-01'),
          endDate: parseCalendarDate('2026-12-01'),
        }),
      ]);
      prisma.transaction.createMany.mockResolvedValue({ count: 1 });

      await service.materializeDue(userId, '2026-12-18');
      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        isActive: false,
        lastRunDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2027-01-01'),
      });
    });

    it('deactivates an active rule whose nextRunDate is already past endDate without inserting rows', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          id: 'rule-expired',
          userId,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-01-01'),
          nextRunDate: parseCalendarDate('2026-11-01'),
          endDate: parseCalendarDate('2026-10-01'),
        }),
      ]);

      const res = await service.materializeDue(userId, '2026-12-18');

      expect(res.createdCount).toBe(0);
      expect(prisma.transaction.createMany).not.toHaveBeenCalled();
      expect(prisma.recurringRule.update).toHaveBeenCalledWith({
        where: { id: 'rule-expired' },
        data: { isActive: false },
      });
    });

    it('accumulates createdCount across multiple due rules', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          id: 'rule-a',
          userId,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-11-01'),
          nextRunDate: parseCalendarDate('2026-11-01'),
        }),
        createTestRecurringRule({
          id: 'rule-b',
          userId,
          frequency: 'WEEKLY',
          startDate: parseCalendarDate('2026-12-04'),
          nextRunDate: parseCalendarDate('2026-12-04'),
        }),
      ]);
      prisma.transaction.createMany
        .mockResolvedValueOnce({ count: 2 })
        .mockResolvedValueOnce({ count: 3 });

      const res = await service.materializeDue(userId, '2026-12-18');

      expect(res.createdCount).toBe(5);
      expect(prisma.transaction.createMany).toHaveBeenCalledTimes(2);
      expect(prisma.recurringRule.update).toHaveBeenCalledTimes(2);
    });

    it('never respawns a soft-deleted auto-posted transaction because occurrenceDate stays unique and nextRunDate advances', async () => {
      prisma.recurringRule.findMany.mockResolvedValue([
        createTestRecurringRule({
          userId,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-12-01'),
          nextRunDate: parseCalendarDate('2026-12-01'),
        }),
      ]);
      // Postgres skips duplicate due to existing soft-deleted (recurringRuleId, occurrenceDate)
      prisma.transaction.createMany.mockResolvedValue({ count: 0 });

      const res = await service.materializeDue(userId, '2026-12-18');
      expect(res.createdCount).toBe(0);
      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        lastRunDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2027-01-01'),
      });
    });
  });

  describe('findAll', () => {
    it('materializes due rules and computes monthly equivalent totals for active rules only', async () => {
      const expenseCategory = createTestCategory({
        id: 'cat-exp',
        userId,
        name: 'Bills & Utilities',
        type: 'EXPENSE',
        color: '#60A5FA',
        icon: 'bolt',
      });
      const incomeCategory = createTestCategory({
        id: 'cat-inc',
        userId,
        name: 'Salary',
        type: 'INCOME',
        color: '#10B981',
        icon: 'banknotes',
      });

      // 1st findMany: materializeDue (none due)
      prisma.recurringRule.findMany.mockResolvedValueOnce([]);
      // 2nd findMany: list all rules
      prisma.recurringRule.findMany.mockResolvedValueOnce([
        // Active DAILY expense: 10 * 30 = 300
        createTestRecurringRule({
          userId,
          type: 'EXPENSE',
          amount: { toNumber: () => 10 },
          frequency: 'DAILY',
          isActive: true,
          categoryId: expenseCategory.id,
          category: expenseCategory,
        }),
        // Active WEEKLY expense: 100 * (52 / 12) = 433.3333...
        createTestRecurringRule({
          userId,
          type: 'EXPENSE',
          amount: 100,
          frequency: 'WEEKLY',
          isActive: true,
          categoryId: expenseCategory.id,
          category: expenseCategory,
        }),
        // Active YEARLY expense: 1200 / 12 = 100
        createTestRecurringRule({
          userId,
          type: 'EXPENSE',
          amount: 1200,
          frequency: 'YEARLY',
          isActive: true,
          categoryId: expenseCategory.id,
          category: expenseCategory,
        }),
        // Paused MONTHLY expense: excluded from totals
        createTestRecurringRule({
          userId,
          type: 'EXPENSE',
          amount: 999,
          frequency: 'MONTHLY',
          isActive: false,
          categoryId: expenseCategory.id,
          category: expenseCategory,
        }),
        // Active BIWEEKLY income: 2000 * (26 / 12) = 4333.3333...
        createTestRecurringRule({
          userId,
          type: 'INCOME',
          amount: 2000,
          frequency: 'BIWEEKLY',
          isActive: true,
          categoryId: incomeCategory.id,
          category: incomeCategory,
        }),
        // Active MONTHLY income: 500 * 1 = 500
        createTestRecurringRule({
          userId,
          type: 'INCOME',
          amount: 500,
          frequency: 'MONTHLY',
          isActive: true,
          categoryId: incomeCategory.id,
          category: incomeCategory,
        }),
      ]);

      const result = await service.findAll(userId, '2026-12-18');

      expect(result.items).toHaveLength(6);
      expect(result.items[0].startDate).toBe('2026-01-01');
      expect(result.items[0].amount).toBe(10);
      expect(result.items[0].category).toEqual({
        id: expenseCategory.id,
        name: expenseCategory.name,
        type: expenseCategory.type,
        color: expenseCategory.color,
        icon: expenseCategory.icon,
        parentId: null,
        parent: null,
      });
      // Expense total: 300 + 433.3333... + 100 = 833.33
      expect(result.monthlyExpenseTotal).toBe(833.33);
      // Income total: 4333.3333... + 500 = 4833.33
      expect(result.monthlyIncomeTotal).toBe(4833.33);
    });

    it('serializes subcategory parentId and parent summary on recurring rules', async () => {
      const subCategory = {
        ...createTestCategory({
          id: 'cat-sub',
          userId,
          parentId: 'cat-parent',
          name: 'Gasoline',
          type: 'EXPENSE',
          color: '#38BDF8',
          icon: 'car',
        }),
        parent: { id: 'cat-parent', name: 'Transport' },
      };

      prisma.recurringRule.findMany.mockResolvedValueOnce([]);
      prisma.recurringRule.findMany.mockResolvedValueOnce([
        createTestRecurringRule({
          userId,
          type: 'EXPENSE',
          amount: 100,
          frequency: 'MONTHLY',
          isActive: true,
          categoryId: subCategory.id,
          category: subCategory,
        }),
      ]);

      const result = await service.findAll(userId, '2026-12-18');

      expect(result.items[0].category).toEqual({
        id: 'cat-sub',
        name: 'Gasoline',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        parentId: 'cat-parent',
        parent: { id: 'cat-parent', name: 'Transport' },
      });
    });
  });

  describe('create', () => {
    it('rejects category/type mismatch on create with BadRequestException', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, type: 'EXPENSE' }),
      );
      await expect(
        service.create(
          userId,
          {
            type: 'INCOME',
            name: 'Salary',
            amount: 3000,
            categoryId: 'cat-1',
            frequency: 'MONTHLY',
            startDate: '2026-12-01',
          },
          '2026-12-18',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects missing category on create with NotFoundException', async () => {
      prisma.category.findFirst.mockResolvedValue(null);

      await expect(
        service.create(
          userId,
          {
            type: 'EXPENSE',
            name: 'Rent',
            amount: 1500,
            categoryId: 'missing-cat',
            frequency: 'MONTHLY',
            startDate: '2026-12-20',
          },
          '2026-12-18',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects endDate earlier than startDate with BadRequestException', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ id: 'cat-1', userId, type: 'EXPENSE' }),
      );

      await expect(
        service.create(
          userId,
          {
            type: 'EXPENSE',
            name: 'Gym',
            amount: 50,
            categoryId: 'cat-1',
            frequency: 'MONTHLY',
            startDate: '2026-12-18',
            endDate: '2026-12-01',
          },
          '2026-12-18',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates rule with nextRunDate = startDate and materializes immediately when startDate <= localToday', async () => {
      const cat = createTestCategory({
        id: 'cat-inc',
        userId,
        type: 'INCOME',
      });
      const createdRule = createTestRecurringRule({
        id: 'rule-new',
        userId,
        type: 'INCOME',
        name: 'Salary',
        amount: 3000,
        categoryId: 'cat-inc',
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2026-12-01'),
        lastRunDate: null,
        category: cat,
      });
      const materializedRule = {
        ...createdRule,
        lastRunDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2027-01-01'),
      };

      prisma.category.findFirst.mockResolvedValue(cat);
      prisma.recurringRule.create.mockResolvedValue(createdRule);
      prisma.recurringRule.findMany.mockResolvedValue([createdRule]);
      prisma.transaction.createMany.mockResolvedValue({ count: 1 });
      prisma.recurringRule.findFirst.mockResolvedValue(materializedRule);

      const res = await service.create(
        userId,
        {
          type: 'INCOME',
          name: '  Salary  ',
          amount: 3000,
          categoryId: 'cat-inc',
          frequency: 'MONTHLY',
          startDate: '2026-12-01',
        },
        '2026-12-18',
      );

      const createCalls = prisma.recurringRule.create.mock.calls as Array<
        [RuleCreateCall]
      >;
      expect(createCalls[0][0].data).toMatchObject({
        userId,
        name: 'Salary',
        startDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2026-12-01'),
      });
      expect(prisma.transaction.createMany).toHaveBeenCalledTimes(1);
      expect(res.lastRunDate).toBe('2026-12-01');
      expect(res.nextRunDate).toBe('2027-01-01');
    });

    it('skips materializeDue on create when startDate > localToday', async () => {
      const cat = createTestCategory({
        id: 'cat-exp',
        userId,
        type: 'EXPENSE',
      });
      const futureRule = createTestRecurringRule({
        id: 'rule-future',
        userId,
        type: 'EXPENSE',
        name: 'Rent',
        amount: 1500,
        categoryId: 'cat-exp',
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2027-01-01'),
        nextRunDate: parseCalendarDate('2027-01-01'),
        category: cat,
      });

      prisma.category.findFirst.mockResolvedValue(cat);
      prisma.recurringRule.create.mockResolvedValue(futureRule);

      const res = await service.create(
        userId,
        {
          type: 'EXPENSE',
          name: 'Rent',
          amount: 1500,
          categoryId: 'cat-exp',
          frequency: 'MONTHLY',
          startDate: '2027-01-01',
        },
        '2026-12-18',
      );

      expect(prisma.recurringRule.findMany).not.toHaveBeenCalled();
      expect(res.nextRunDate).toBe('2027-01-01');
    });
  });

  describe('update', () => {
    it('fast-forwards nextRunDate on resume without backfilling skipped paused occurrences', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(
        createTestRecurringRule({
          userId,
          isActive: false,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-01-10'),
          nextRunDate: parseCalendarDate('2026-03-10'),
        }),
      );
      prisma.recurringRule.update.mockImplementation(
        ({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({ ...createTestRecurringRule(), ...data }),
      );

      const res = await service.update(
        userId,
        'rule-1',
        { isActive: true },
        '2026-12-18',
      );
      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        isActive: true,
        nextRunDate: parseCalendarDate('2027-01-10'),
      });
      expect(res.nextRunDate).toBe('2027-01-10');
      expect(res.isActive).toBe(true);
    });

    it('rejects resuming a rule whose endDate has already passed', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(
        createTestRecurringRule({
          userId,
          isActive: false,
          frequency: 'MONTHLY',
          startDate: parseCalendarDate('2026-01-10'),
          nextRunDate: parseCalendarDate('2026-03-10'),
          endDate: parseCalendarDate('2026-06-10'),
        }),
      );

      await expect(
        service.update(userId, 'rule-1', { isActive: true }, '2026-12-18'),
      ).rejects.toThrow(BadRequestException);
    });

    it('auto-deactivates an active rule when endDate is shortened before nextRunDate', async () => {
      const existing = createTestRecurringRule({
        id: 'rule-1',
        userId,
        isActive: true,
        startDate: parseCalendarDate('2026-01-01'),
        nextRunDate: parseCalendarDate('2027-01-01'),
        lastRunDate: parseCalendarDate('2026-12-01'),
      });
      prisma.recurringRule.findFirst.mockResolvedValue(existing);
      prisma.recurringRule.update.mockResolvedValue({
        ...existing,
        endDate: parseCalendarDate('2026-12-15'),
        isActive: false,
      });

      const res = await service.update(
        userId,
        'rule-1',
        { endDate: '2026-12-15' },
        '2026-12-18',
      );

      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        endDate: parseCalendarDate('2026-12-15'),
        isActive: false,
      });
      expect(res.isActive).toBe(false);
    });

    it('throws NotFoundException when rule does not exist', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(null);

      await expect(
        service.update(userId, 'missing', { amount: 200 }, '2026-12-18'),
      ).rejects.toThrow(NotFoundException);
    });

    it('validates category/type match when updating categoryId', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(
        createTestRecurringRule({
          id: 'rule-1',
          userId,
          type: 'EXPENSE',
        }),
      );
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ id: 'cat-inc', userId, type: 'INCOME' }),
      );

      await expect(
        service.update(
          userId,
          'rule-1',
          { categoryId: 'cat-inc' },
          '2026-12-18',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows clearing endDate with null', async () => {
      const existing = createTestRecurringRule({
        id: 'rule-1',
        userId,
        endDate: parseCalendarDate('2026-12-31'),
      });
      prisma.recurringRule.findFirst.mockResolvedValue(existing);
      prisma.recurringRule.update.mockResolvedValue({
        ...existing,
        endDate: null,
      });

      const res = await service.update(
        userId,
        'rule-1',
        { endDate: null },
        '2026-12-18',
      );

      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].where).toEqual({ id: 'rule-1' });
      expect(updateCalls[0][0].data).toMatchObject({ endDate: null });
      expect(res.endDate).toBeNull();
    });
  });

  describe('remove', () => {
    it('soft-deletes a recurring rule and sets isActive false without deleting historical transactions', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(
        createTestRecurringRule({ id: 'rule-1', userId }),
      );
      prisma.recurringRule.update.mockResolvedValue(
        createTestRecurringRule({
          id: 'rule-1',
          userId,
          isActive: false,
          deletedAt: new Date(),
        }),
      );

      const res = await service.remove(userId, 'rule-1');

      expect(res).toEqual({ deleted: true });
      const updateCalls = prisma.recurringRule.update.mock.calls as Array<
        [RuleUpdateCall]
      >;
      expect(updateCalls[0][0].where).toEqual({ id: 'rule-1' });
      expect(updateCalls[0][0].data.deletedAt).toBeInstanceOf(Date);
      expect(updateCalls[0][0].data.isActive).toBe(false);
      expect(prisma.transaction.deleteMany).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when rule does not exist', async () => {
      prisma.recurringRule.findFirst.mockResolvedValue(null);

      await expect(service.remove(userId, 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('DTO validation', () => {
    it('validates CreateRecurringRuleDto fields including calendar dates and positive amount', async () => {
      const valid = plainToInstance(CreateRecurringRuleDto, {
        type: 'EXPENSE',
        name: 'Netflix',
        amount: 15.99,
        categoryId: '11111111-1111-4111-8111-111111111111',
        frequency: 'MONTHLY',
        startDate: '2026-12-01',
        endDate: '2027-12-01',
        note: 'Standard plan',
      });
      expect(await validate(valid)).toHaveLength(0);

      const invalid = plainToInstance(CreateRecurringRuleDto, {
        type: 'EXPENSE',
        name: '   ',
        amount: -5,
        categoryId: 'not-a-uuid',
        frequency: 'QUARTERLY',
        startDate: '2026-02-30',
        endDate: '2026-13-01',
      });
      const errors = await validate(invalid);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining([
          'name',
          'amount',
          'categoryId',
          'frequency',
          'startDate',
          'endDate',
        ]),
      );
    });

    it('allows clearing endDate and note with null in UpdateRecurringRuleDto', async () => {
      const dto = plainToInstance(UpdateRecurringRuleDto, {
        endDate: null,
        note: null,
        isActive: false,
      });
      expect(dto.endDate).toBeNull();
      expect(dto.note).toBeNull();
      expect(await validate(dto)).toHaveLength(0);
    });
  });
});
