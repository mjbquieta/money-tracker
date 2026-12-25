import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UUID } from 'crypto';
import { TransactionService } from './transaction.service';
import {
  CreateTransactionDto,
  SuggestionsQueryDto,
  TransactionQueryDto,
  UpdateTransactionDto,
} from './transaction.dto';
import { PrismaService } from '../prisma/prisma.service';
import { RecurringService } from '../recurring/recurring.service';
import { CategoryService } from '../category/category.service';
import { createMockPrismaService } from '../common/testing/prisma-mock.helper';
import {
  createTestCategory,
  createTestTransaction,
} from '../common/testing/test-factory';
import { parseCalendarDate } from '../common/helpers/date.helper';

describe('TransactionService', () => {
  let service: TransactionService;
  let prisma: ReturnType<typeof createMockPrismaService>;
  let recurringService: { materializeDue: jest.Mock };
  let categoryService: { findOrCreateByName: jest.Mock };
  const userId = '11111111-1111-1111-1111-111111111111' as UUID;

  beforeEach(async () => {
    prisma = createMockPrismaService();
    recurringService = {
      materializeDue: jest.fn().mockResolvedValue({ createdCount: 0 }),
    };
    categoryService = {
      findOrCreateByName: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        { provide: PrismaService, useValue: prisma },
        { provide: RecurringService, useValue: recurringService },
        { provide: CategoryService, useValue: categoryService },
      ],
    }).compile();

    service = module.get<TransactionService>(TransactionService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  async function runSummaryWithTotals(params: {
    month: string;
    localToday: string;
    income: number;
    expenses: number;
    prevNet: number;
  }) {
    const windowRows: Array<{
      type: 'INCOME' | 'EXPENSE';
      amount: number;
      date: Date;
      categoryId: string;
    }> = [];

    if (params.income > 0) {
      windowRows.push({
        type: 'INCOME',
        amount: params.income,
        date: parseCalendarDate(`${params.month}-05`),
        categoryId: 'cat-income',
      });
    }
    if (params.expenses > 0) {
      windowRows.push({
        type: 'EXPENSE',
        amount: params.expenses,
        date: parseCalendarDate(`${params.month}-10`),
        categoryId: 'cat-food',
      });
    }

    const [year, monthNum] = params.month.split('-').map(Number);
    const prevDate = new Date(Date.UTC(year, monthNum - 2, 10));
    if (params.prevNet > 0) {
      windowRows.push({
        type: 'INCOME',
        amount: params.prevNet,
        date: prevDate,
        categoryId: 'cat-income',
      });
    } else if (params.prevNet < 0) {
      windowRows.push({
        type: 'EXPENSE',
        amount: Math.abs(params.prevNet),
        date: prevDate,
        categoryId: 'cat-food',
      });
    }

    prisma.transaction.findMany
      .mockResolvedValueOnce(windowRows)
      .mockResolvedValueOnce([]);
    prisma.category.findMany.mockResolvedValueOnce([]);

    return service.getSummary(userId, params.month, params.localToday);
  }

  describe('findAll', () => {
    it('calls recurringService.materializeDue before listing transactions and returns aggregates', async () => {
      prisma.transaction.findMany.mockResolvedValue([
        createTestTransaction({
          userId,
          type: 'EXPENSE',
          amount: 50,
          date: parseCalendarDate('2026-12-18'),
        }),
      ]);
      prisma.transaction.count.mockResolvedValue(1);
      prisma.transaction.groupBy.mockResolvedValue([
        { type: 'EXPENSE', _sum: { amount: 50 } },
      ]);

      const res = await service.findAll(
        userId,
        { month: '2026-12' },
        '2026-12-18',
      );

      expect(recurringService.materializeDue).toHaveBeenCalledWith(
        userId,
        '2026-12-18',
      );
      expect(res.totals).toEqual({ income: 0, expenses: 50, net: -50 });
      expect(res.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 1,
        hasMore: false,
      });
      expect(res.items).toHaveLength(1);
      expect(res.items[0].date).toBe('2026-12-18');
      expect(res.items[0].amount).toBe(50);
    });

    it('supports pagination, search, type, categoryId, and custom date range filters', async () => {
      const cat = createTestCategory({
        id: 'cat-food',
        userId,
        name: 'Food & Dining',
        type: 'EXPENSE',
      });
      prisma.transaction.findMany.mockResolvedValue([
        createTestTransaction({
          userId,
          type: 'EXPENSE',
          name: 'Whole Foods',
          amount: { toNumber: () => 42.5 },
          date: parseCalendarDate('2026-12-12'),
          categoryId: cat.id,
          category: cat,
        }),
      ]);
      prisma.transaction.count.mockResolvedValue(3);
      prisma.transaction.groupBy.mockResolvedValue([
        { type: 'INCOME', _sum: { amount: 200 } },
        { type: 'EXPENSE', _sum: { amount: 120.25 } },
      ]);

      const res = await service.findAll(
        userId,
        {
          startDate: '2026-12-01',
          endDate: '2026-12-15',
          type: 'EXPENSE',
          categoryId: cat.id,
          search: 'Whole',
          page: 1,
          limit: 2,
        },
        '2026-12-18',
      );

      expect(res.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        hasMore: true,
      });
      expect(res.totals).toEqual({
        income: 200,
        expenses: 120.25,
        net: 79.75,
      });
      expect(res.items[0].category).toEqual({
        id: cat.id,
        parentId: null,
        name: cat.name,
        type: cat.type,
        color: cat.color,
        icon: cat.icon,
        parent: null,
      });
      const findManyCalls = prisma.transaction.findMany.mock.calls as Array<
        [
          {
            skip: number;
            take: number;
            orderBy: Array<Record<string, string>>;
            where: {
              userId: string;
              deletedAt: null;
              type: string;
              categoryId: string;
              date: { gte: Date; lte: Date };
              OR: unknown[];
            };
          },
        ]
      >;
      expect(findManyCalls[0][0]).toMatchObject({
        skip: 0,
        take: 2,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          categoryId: cat.id,
          date: {
            gte: parseCalendarDate('2026-12-01'),
            lte: parseCalendarDate('2026-12-15'),
          },
        },
      });
    });

    it('rejects custom date range when endDate is earlier than startDate', async () => {
      await expect(
        service.findAll(
          userId,
          { startDate: '2026-12-20', endDate: '2026-12-10' },
          '2026-12-18',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('create', () => {
    it('rejects transaction when category.type does not match transaction type', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, type: 'INCOME' }),
      );
      await expect(
        service.create(userId, {
          type: 'EXPENSE',
          name: 'Coffee',
          amount: 5,
          date: '2026-12-18',
          categoryId: 'cat-1',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects transaction when category is not found', async () => {
      prisma.category.findFirst.mockResolvedValue(null);

      await expect(
        service.create(userId, {
          type: 'EXPENSE',
          name: 'Coffee',
          amount: 5,
          date: '2026-12-18',
          categoryId: 'missing-cat',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('creates a transaction with trimmed name and returns serialized response', async () => {
      const cat = createTestCategory({
        id: 'cat-food',
        userId,
        name: 'Food & Dining',
        type: 'EXPENSE',
      });
      prisma.category.findFirst.mockResolvedValue(cat);
      prisma.transaction.create.mockResolvedValue(
        createTestTransaction({
          id: 'tx-1',
          userId,
          type: 'EXPENSE',
          name: 'Coffee',
          note: 'Oat latte',
          amount: { toNumber: () => 5.75 },
          date: parseCalendarDate('2026-12-18'),
          categoryId: cat.id,
          category: cat,
        }),
      );

      const res = await service.create(userId, {
        type: 'EXPENSE',
        name: '  Coffee  ',
        note: 'Oat latte',
        amount: 5.75,
        date: '2026-12-18',
        categoryId: cat.id,
      });

      expect(res.id).toBe('tx-1');
      expect(res.name).toBe('Coffee');
      expect(res.amount).toBe(5.75);
      expect(res.date).toBe('2026-12-18');
      expect(res.occurrenceDate).toBeNull();
      const createCalls = prisma.transaction.create.mock.calls as Array<
        [
          {
            data: {
              userId: string;
              type: string;
              name: string;
              note: string | null;
              amount: number;
              date: Date;
              categoryId: string;
            };
          },
        ]
      >;
      expect(createCalls[0][0].data).toMatchObject({
        userId,
        type: 'EXPENSE',
        name: 'Coffee',
        note: 'Oat latte',
        amount: 5.75,
        date: parseCalendarDate('2026-12-18'),
        categoryId: cat.id,
      });
    });
  });

  describe('update', () => {
    it('throws NotFoundException when transaction does not exist', async () => {
      prisma.transaction.findFirst.mockResolvedValue(null);

      await expect(
        service.update(userId, 'missing', { amount: 20 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('re-validates category type match when type or categoryId changes', async () => {
      prisma.transaction.findFirst.mockResolvedValue(
        createTestTransaction({
          id: 'tx-1',
          userId,
          type: 'EXPENSE',
          categoryId: 'cat-exp',
        }),
      );
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ id: 'cat-inc', userId, type: 'INCOME' }),
      );

      await expect(
        service.update(userId, 'tx-1', { categoryId: 'cat-inc' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates transaction fields including clearing note with null', async () => {
      const existing = createTestTransaction({
        id: 'tx-1',
        userId,
        type: 'EXPENSE',
        name: 'Old Name',
        note: 'Old Note',
        amount: 10,
        date: parseCalendarDate('2026-12-10'),
      });
      prisma.transaction.findFirst.mockResolvedValue(existing);
      prisma.transaction.update.mockResolvedValue({
        ...existing,
        name: 'New Name',
        note: null,
        amount: 25.5,
        date: parseCalendarDate('2026-12-15'),
      });

      const res = await service.update(userId, 'tx-1', {
        name: '  New Name  ',
        note: null,
        amount: 25.5,
        date: '2026-12-15',
      });

      expect(res.name).toBe('New Name');
      expect(res.note).toBeNull();
      expect(res.amount).toBe(25.5);
      expect(res.date).toBe('2026-12-15');
    });
  });

  describe('remove', () => {
    it('soft-deletes an existing transaction and returns { deleted: true }', async () => {
      prisma.transaction.findFirst.mockResolvedValue(
        createTestTransaction({ id: 'tx-1', userId }),
      );
      prisma.transaction.update.mockResolvedValue(
        createTestTransaction({ id: 'tx-1', userId, deletedAt: new Date() }),
      );

      const res = await service.remove(userId, 'tx-1');

      expect(res).toEqual({ deleted: true });
      const updateCalls = prisma.transaction.update.mock.calls as Array<
        [{ where: { id: string }; data: { deletedAt: Date } }]
      >;
      expect(updateCalls[0][0].where).toEqual({ id: 'tx-1' });
      expect(updateCalls[0][0].data.deletedAt).toBeInstanceOf(Date);
    });

    it('throws NotFoundException when transaction does not exist', async () => {
      prisma.transaction.findFirst.mockResolvedValue(null);

      await expect(service.remove(userId, 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getSummary', () => {
    it('computes summary dailyAvgSpend using elapsed local days for current month, 0 for future month, and null netDeltaPercent when prev net is 0', async () => {
      // Current month (Dec 18 -> 18 elapsed days)
      const current = await runSummaryWithTotals({
        month: '2026-12',
        localToday: '2026-12-18',
        income: 1000,
        expenses: 360,
        prevNet: 0,
      });
      expect(current.dailyAvgSpend).toBe(20);
      expect(current.daysElapsed).toBe(18);
      expect(current.daysInMonth).toBe(31);
      expect(current.netDeltaPercent).toBeNull();
      expect(current.savingsRate).toBe(64);
      expect(recurringService.materializeDue).toHaveBeenCalledWith(
        userId,
        '2026-12-18',
      );

      // Future month -> 0 elapsed days, dailyAvgSpend = 0
      const future = await runSummaryWithTotals({
        month: '2027-01',
        localToday: '2026-12-18',
        income: 0,
        expenses: 0,
        prevNet: 500,
      });
      expect(future.dailyAvgSpend).toBe(0);
      expect(future.daysElapsed).toBe(0);
      expect(future.daysInMonth).toBe(31);
      expect(future.netDeltaPercent).toBe(-100);
    });

    it('computes full-month dailyAvgSpend for past month, 6-month trend, sorted category budgets, and recentTransactions', async () => {
      const catFood = createTestCategory({
        id: 'cat-food',
        userId,
        name: 'Food & Dining',
        type: 'EXPENSE',
        color: '#F59E0B',
        icon: 'utensils',
        monthlyLimit: 500,
      });
      const catRent = createTestCategory({
        id: 'cat-rent',
        userId,
        name: 'Bills & Utilities',
        type: 'EXPENSE',
        color: '#60A5FA',
        icon: 'bolt',
        monthlyLimit: 1000,
      });
      const catOther = createTestCategory({
        id: 'cat-other',
        userId,
        name: 'Other',
        type: 'EXPENSE',
        color: '#94A3B8',
        icon: 'tag',
        monthlyLimit: null,
      });

      const windowRows = [
        // Previous month (2026-10): net = 1000
        {
          type: 'INCOME',
          amount: 2000,
          date: parseCalendarDate('2026-10-05'),
          categoryId: 'cat-inc',
        },
        {
          type: 'EXPENSE',
          amount: 1000,
          date: parseCalendarDate('2026-10-12'),
          categoryId: catRent.id,
        },
        // Requested past month (2026-11, 30 days): income 3000, expenses 1500, net 1500 (+50% vs prev)
        {
          type: 'INCOME',
          amount: 3000,
          date: parseCalendarDate('2026-11-01'),
          categoryId: 'cat-inc',
        },
        {
          type: 'EXPENSE',
          amount: 600, // 120% of 500 limit -> over budget
          date: parseCalendarDate('2026-11-10'),
          categoryId: catFood.id,
        },
        {
          type: 'EXPENSE',
          amount: 700, // 70% of 1000 limit
          date: parseCalendarDate('2026-11-12'),
          categoryId: catRent.id,
        },
        {
          type: 'EXPENSE',
          amount: 200, // unbudgeted
          date: parseCalendarDate('2026-11-15'),
          categoryId: catOther.id,
        },
      ];

      const recentTx = createTestTransaction({
        id: 'tx-recent',
        userId,
        type: 'EXPENSE',
        name: 'Whole Foods',
        amount: 600,
        date: parseCalendarDate('2026-11-10'),
        categoryId: catFood.id,
        category: catFood,
      });

      prisma.transaction.findMany
        .mockResolvedValueOnce(windowRows)
        .mockResolvedValueOnce([recentTx]);
      prisma.category.findMany.mockResolvedValueOnce([
        catRent,
        catFood,
        catOther,
      ]);

      const summary = await service.getSummary(userId, '2026-11', '2026-12-18');

      expect(summary.month).toBe('2026-11');
      expect(summary.income).toBe(3000);
      expect(summary.expenses).toBe(1500);
      expect(summary.net).toBe(1500);
      expect(summary.savingsRate).toBe(50);
      expect(summary.daysInMonth).toBe(30);
      expect(summary.daysElapsed).toBe(30);
      expect(summary.dailyAvgSpend).toBe(50);
      expect(summary.netDeltaPercent).toBe(50);

      expect(summary.trend).toHaveLength(6);
      expect(summary.trend.map((t) => t.month)).toEqual([
        '2026-06',
        '2026-07',
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
      ]);
      expect(summary.trend[4]).toEqual({
        month: '2026-10',
        label: 'Oct',
        income: 2000,
        expenses: 1000,
        net: 1000,
      });
      expect(summary.trend[5]).toEqual({
        month: '2026-11',
        label: 'Nov',
        income: 3000,
        expenses: 1500,
        net: 1500,
      });

      expect(summary.categories).toEqual([
        {
          categoryId: catFood.id,
          name: 'Food & Dining',
          color: '#F59E0B',
          icon: 'utensils',
          spent: 600,
          prevMonthSpent: 0,
          deltaPercent: null,
          subcategoryCount: 0,
          monthlyLimit: 500,
          percentUsed: 120,
          remaining: -100,
        },
        {
          categoryId: catRent.id,
          name: 'Bills & Utilities',
          color: '#60A5FA',
          icon: 'bolt',
          spent: 700,
          prevMonthSpent: 1000,
          deltaPercent: -30,
          subcategoryCount: 0,
          monthlyLimit: 1000,
          percentUsed: 70,
          remaining: 300,
        },
        {
          categoryId: catOther.id,
          name: 'Other',
          color: '#94A3B8',
          icon: 'tag',
          spent: 200,
          prevMonthSpent: 0,
          deltaPercent: null,
          subcategoryCount: 0,
          monthlyLimit: null,
          percentUsed: null,
          remaining: null,
        },
      ]);

      expect(summary.recentTransactions).toHaveLength(1);
      expect(summary.recentTransactions[0].id).toBe('tx-recent');
      expect(summary.recentTransactions[0].date).toBe('2026-11-10');
    });

    it('defaults to current local month when month parameter is omitted', async () => {
      prisma.transaction.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      prisma.category.findMany.mockResolvedValueOnce([]);

      const summary = await service.getSummary(userId, undefined, '2026-12-18');
      expect(summary.month).toBe('2026-12');
      expect(summary.daysElapsed).toBe(18);
    });
  });

  describe('importCsv', () => {
    it('imports valid CSV rows, auto-creates missing categories, and reports skipped invalid rows without failing the batch', async () => {
      const csv = [
        'date,type,name,amount,category,note',
        '2026-12-15,EXPENSE,Whole Foods,84.20,Groceries,Weekly shop',
        'bad-date,EXPENSE,Broken,-5,Food,',
        '2026-12-16,INCOME,Freelance Gig,500,Freelance,',
      ].join('\n');

      categoryService.findOrCreateByName
        .mockResolvedValueOnce({
          category: createTestCategory({ name: 'Groceries', type: 'EXPENSE' }),
          created: true,
        })
        .mockResolvedValueOnce({
          category: createTestCategory({ name: 'Freelance', type: 'INCOME' }),
          created: false,
        });
      prisma.transaction.createMany.mockResolvedValue({ count: 2 });

      const res = await service.importCsv(userId, csv);
      expect(res.importedCount).toBe(2);
      expect(res.categoriesCreated).toBe(1);
      expect(res.skippedRows).toHaveLength(1);
      expect(res.skippedRows[0].row).toBe(3);
    });

    it('supports case-insensitive types, caches duplicate category lookups, and handles export column order', async () => {
      const csv = [
        'date,type,name,category,amount,note',
        '2026-12-10,expense,Coffee,Groceries,4.50,',
        '2026-12-11,EXPENSE,Lunch,groceries,12.00,With team',
      ].join('\n');

      const groceriesCat = createTestCategory({
        id: 'cat-groc',
        name: 'Groceries',
        type: 'EXPENSE',
      });
      categoryService.findOrCreateByName.mockResolvedValueOnce({
        category: groceriesCat,
        created: true,
      });
      prisma.transaction.createMany.mockResolvedValue({ count: 2 });

      const res = await service.importCsv(userId, csv);

      expect(res).toEqual({
        importedCount: 2,
        categoriesCreated: 1,
        skippedRows: [],
      });
      expect(categoryService.findOrCreateByName).toHaveBeenCalledTimes(1);
      expect(categoryService.findOrCreateByName).toHaveBeenCalledWith(
        userId,
        'Groceries',
        'EXPENSE',
      );
    });

    it('skips invalid calendar dates and avoids createMany when no valid rows exist', async () => {
      const csv = [
        'date,type,name,amount,category,note',
        '2026-02-30,EXPENSE,Bad Calendar Date,10,Food,',
        '2026-12-15,TRANSFER,Wrong Type,10,Food,',
        '2026-12-15,EXPENSE,,10,Food,',
        '2026-12-15,EXPENSE,Missing Cat,10,,',
      ].join('\n');

      const res = await service.importCsv(userId, csv);

      expect(res.importedCount).toBe(0);
      expect(res.categoriesCreated).toBe(0);
      expect(res.skippedRows).toHaveLength(4);
      expect(res.skippedRows.map((s) => s.row)).toEqual([2, 3, 4, 5]);
      expect(prisma.transaction.createMany).not.toHaveBeenCalled();
    });

    it('throws BadRequestException on empty CSV text', async () => {
      await expect(service.importCsv(userId, '   ')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('exportCsv', () => {
    it('exports CSV with header date,type,name,category,amount,note and escapes commas/quotes', async () => {
      prisma.transaction.findMany.mockResolvedValue([
        createTestTransaction({
          date: parseCalendarDate('2026-12-18'),
          type: 'EXPENSE',
          name: 'Cafe, "Downtown"',
          amount: 12.5,
          note: 'Lunch',
          category: { name: 'Food & Dining' },
        }),
      ]);

      const csv = await service.exportCsv(userId, { month: '2026-12' });
      expect(csv).toContain('date,type,name,category,amount,note');
      expect(csv).toContain(
        '2026-12-18,EXPENSE,"Cafe, ""Downtown""",Food & Dining,12.50,Lunch',
      );
    });

    it('materializes due recurring rules when localToday is provided to exportCsv', async () => {
      prisma.transaction.findMany.mockResolvedValue([]);

      const csv = await service.exportCsv(
        userId,
        { startDate: '2026-12-01', endDate: '2026-12-31' },
        '2026-12-18',
      );

      expect(recurringService.materializeDue).toHaveBeenCalledWith(
        userId,
        '2026-12-18',
      );
      expect(csv).toBe('date,type,name,category,amount,note\n');
    });
  });

  describe('DTO validation', () => {
    it('validates CreateTransactionDto calendar date, positive amount, and required fields', async () => {
      const valid = plainToInstance(CreateTransactionDto, {
        type: 'EXPENSE',
        name: 'Coffee',
        amount: 5.5,
        date: '2026-12-18',
        categoryId: '11111111-1111-4111-8111-111111111111',
        note: 'Morning brew',
      });
      expect(await validate(valid)).toHaveLength(0);

      const invalid = plainToInstance(CreateTransactionDto, {
        type: 'EXPENSE',
        name: '   ',
        amount: 0,
        date: '2026-02-30',
        categoryId: 'not-a-uuid',
      });
      const errors = await validate(invalid);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['name', 'amount', 'date', 'categoryId']),
      );
    });

    it('validates TransactionQueryDto month and pagination bounds', async () => {
      const valid = plainToInstance(TransactionQueryDto, {
        month: '2026-12',
        page: '2',
        limit: '25',
      });
      expect(await validate(valid)).toHaveLength(0);
      expect(valid.page).toBe(2);
      expect(valid.limit).toBe(25);

      const invalid = plainToInstance(TransactionQueryDto, {
        month: '2026-13',
        page: '0',
        limit: '500',
      });
      const errors = await validate(invalid);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['month', 'page', 'limit']),
      );
    });

    it('allows clearing note with null in UpdateTransactionDto', async () => {
      const dto = plainToInstance(UpdateTransactionDto, {
        note: null,
      });
      expect(dto.note).toBeNull();
      expect(await validate(dto)).toHaveLength(0);
    });

    it('validates SuggestionsQueryDto type enum', async () => {
      const valid = plainToInstance(SuggestionsQueryDto, {
        type: 'EXPENSE',
      });
      expect(await validate(valid)).toHaveLength(0);

      const invalid = plainToInstance(SuggestionsQueryDto, {
        type: 'TRANSFER',
      });
      const errors = await validate(invalid);
      expect(errors.map((e) => e.property)).toEqual(['type']);
    });
  });

  describe('subcategories rollup, insights & suggestions', () => {
    it('filters by parent categoryId including direct parent and child subcategory transactions (even soft-deleted children)', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({
          id: 'parent-1',
          userId,
          parentId: null,
          name: 'Transport',
        }),
      );
      prisma.category.findMany.mockResolvedValue([
        { id: 'child-1' },
        { id: 'child-2' },
      ]);
      prisma.transaction.findMany.mockResolvedValue([
        createTestTransaction({
          id: 'tx-sub',
          userId,
          type: 'EXPENSE',
          name: 'Shell Gas',
          amount: 1500,
          date: parseCalendarDate('2026-12-20'),
          categoryId: 'child-1',
          category: {
            id: 'child-1',
            parentId: 'parent-1',
            name: 'Gasoline',
            type: 'EXPENSE',
            color: '#38BDF8',
            icon: 'car',
            parent: { id: 'parent-1', name: 'Transport' },
          },
        }),
      ]);
      prisma.transaction.count.mockResolvedValue(1);
      prisma.transaction.groupBy.mockResolvedValue([
        { type: 'EXPENSE', _sum: { amount: 1500 } },
      ]);

      const res = await service.findAll(
        userId,
        { categoryId: 'parent-1' },
        '2026-12-23',
      );

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { userId, parentId: 'parent-1' },
        select: { id: true },
      });
      const findManyCalls = prisma.transaction.findMany.mock.calls as Array<
        [{ where: { categoryId: { in: string[] } } }]
      >;
      expect(findManyCalls[0][0].where.categoryId).toEqual({
        in: ['parent-1', 'child-1', 'child-2'],
      });
      expect(res.items[0].category).toEqual({
        id: 'child-1',
        parentId: 'parent-1',
        name: 'Gasoline',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        parent: { id: 'parent-1', name: 'Transport' },
      });
    });

    it('filters by exact subcategoryId without expanding children when category has a parentId', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({
          id: 'child-1',
          userId,
          parentId: 'parent-1',
          name: 'Gasoline',
        }),
      );
      prisma.transaction.findMany.mockResolvedValue([]);
      prisma.transaction.count.mockResolvedValue(0);
      prisma.transaction.groupBy.mockResolvedValue([]);

      await service.findAll(userId, { categoryId: 'child-1' }, '2026-12-23');

      expect(prisma.category.findMany).not.toHaveBeenCalled();
      const findManyCalls = prisma.transaction.findMany.mock.calls as Array<
        [{ where: { categoryId: string } }]
      >;
      expect(findManyCalls[0][0].where.categoryId).toBe('child-1');
    });

    it('rolls up child subcategory spend (including soft-deleted children) into parent in getSummary and computes prevMonthSpent, deltaPercent, and subcategoryCount', async () => {
      const parentTransport = createTestCategory({
        id: 'parent-1',
        userId,
        parentId: null,
        name: 'Transport',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: 8000,
        deletedAt: null,
      });
      const childGas = createTestCategory({
        id: 'child-1',
        userId,
        parentId: 'parent-1',
        name: 'Gasoline',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: null,
        deletedAt: null,
      });
      const childDeletedToll = createTestCategory({
        id: 'child-deleted',
        userId,
        parentId: 'parent-1',
        name: 'Old Toll',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: null,
        deletedAt: new Date('2026-12-01T00:00:00.000Z'),
      });

      const windowRows = [
        // Prev month (2026-11): Gasoline 2000
        {
          type: 'EXPENSE',
          amount: 2000,
          date: parseCalendarDate('2026-11-15'),
          categoryId: childGas.id,
        },
        // Target month (2026-12): Transport direct 500 + Gasoline 3000 + Old Toll (soft-deleted) 500 = 4000
        {
          type: 'EXPENSE',
          amount: 500,
          date: parseCalendarDate('2026-12-05'),
          categoryId: parentTransport.id,
        },
        {
          type: 'EXPENSE',
          amount: 3000,
          date: parseCalendarDate('2026-12-10'),
          categoryId: childGas.id,
        },
        {
          type: 'EXPENSE',
          amount: 500,
          date: parseCalendarDate('2026-12-12'),
          categoryId: childDeletedToll.id,
        },
      ];

      prisma.transaction.findMany
        .mockResolvedValueOnce(windowRows)
        .mockResolvedValueOnce([]);
      prisma.category.findMany.mockResolvedValueOnce([
        parentTransport,
        childGas,
        childDeletedToll,
      ]);

      const summary = await service.getSummary(userId, '2026-12', '2026-12-23');

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { userId, type: 'EXPENSE' },
        orderBy: { name: 'asc' },
      });
      expect(summary.categories).toEqual([
        {
          categoryId: 'parent-1',
          name: 'Transport',
          color: '#38BDF8',
          icon: 'car',
          spent: 4000,
          prevMonthSpent: 2000,
          deltaPercent: 100,
          subcategoryCount: 1,
          monthlyLimit: 8000,
          percentUsed: 50,
          remaining: 4000,
        },
      ]);
    });

    it('returns 6-month trend, subcategory breakdown, and month transactions in getCategoryInsights and resolves child ID to parent', async () => {
      const parentTransport = createTestCategory({
        id: 'parent-1',
        userId,
        parentId: null,
        name: 'Transport',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: 8000,
        deletedAt: null,
      });
      const childGas = createTestCategory({
        id: 'child-1',
        userId,
        parentId: 'parent-1',
        name: 'Gasoline',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        deletedAt: null,
      });
      const childPms = createTestCategory({
        id: 'child-2',
        userId,
        parentId: 'parent-1',
        name: 'Car PMS',
        type: 'EXPENSE',
        color: '#60A5FA',
        icon: 'wrench',
        deletedAt: null,
      });
      const childDeletedWithSpend = createTestCategory({
        id: 'child-deleted-spent',
        userId,
        parentId: 'parent-1',
        name: 'Archived Toll',
        type: 'EXPENSE',
        color: '#94A3B8',
        icon: 'tag',
        deletedAt: new Date('2026-12-10T00:00:00.000Z'),
      });
      const childDeletedNoSpend = createTestCategory({
        id: 'child-deleted-zero',
        userId,
        parentId: 'parent-1',
        name: 'Unused Old',
        type: 'EXPENSE',
        color: '#94A3B8',
        icon: 'tag',
        deletedAt: new Date('2026-10-10T00:00:00.000Z'),
      });

      // Passing child-1 resolves to parent-1 via included parent
      prisma.category.findFirst.mockResolvedValueOnce({
        ...childGas,
        parent: parentTransport,
      });
      prisma.category.findMany.mockResolvedValueOnce([
        childGas,
        childPms,
        childDeletedWithSpend,
        childDeletedNoSpend,
      ]);

      const txDecGas = createTestTransaction({
        id: 'tx-dec-gas',
        userId,
        type: 'EXPENSE',
        name: 'Shell Gas',
        amount: 3000,
        date: parseCalendarDate('2026-12-20'),
        categoryId: childGas.id,
        category: {
          id: childGas.id,
          parentId: parentTransport.id,
          name: childGas.name,
          type: 'EXPENSE',
          color: childGas.color,
          icon: childGas.icon,
          parent: { id: parentTransport.id, name: parentTransport.name },
        },
      });
      const txDecDirect = createTestTransaction({
        id: 'tx-dec-direct',
        userId,
        type: 'EXPENSE',
        name: 'Parking',
        amount: 750,
        date: parseCalendarDate('2026-12-15'),
        categoryId: parentTransport.id,
        category: {
          id: parentTransport.id,
          parentId: null,
          name: parentTransport.name,
          type: 'EXPENSE',
          color: parentTransport.color,
          icon: parentTransport.icon,
          parent: null,
        },
      });
      const txDecDeletedChild = createTestTransaction({
        id: 'tx-dec-archived',
        userId,
        type: 'EXPENSE',
        name: 'RFID Load',
        amount: 250,
        date: parseCalendarDate('2026-12-08'),
        categoryId: childDeletedWithSpend.id,
        category: {
          id: childDeletedWithSpend.id,
          parentId: parentTransport.id,
          name: childDeletedWithSpend.name,
          type: 'EXPENSE',
          color: childDeletedWithSpend.color,
          icon: childDeletedWithSpend.icon,
          parent: { id: parentTransport.id, name: parentTransport.name },
        },
      });
      const txOctGas = createTestTransaction({
        id: 'tx-oct-gas',
        userId,
        type: 'EXPENSE',
        name: 'Petron',
        amount: 1200,
        date: parseCalendarDate('2026-10-05'),
        categoryId: childGas.id,
      });

      prisma.transaction.findMany.mockResolvedValueOnce([
        txDecGas,
        txDecDirect,
        txDecDeletedChild,
        txOctGas,
      ]);

      const insights = await service.getCategoryInsights(
        userId,
        childGas.id,
        '2026-12',
        '2026-12-23',
      );

      expect(recurringService.materializeDue).toHaveBeenCalledWith(
        userId,
        '2026-12-23',
      );
      expect(insights.category).toEqual({
        id: parentTransport.id,
        name: 'Transport',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: 8000,
      });
      expect(insights.month).toBe('2026-12');
      expect(insights.totalSpent).toBe(4000);
      expect(insights.prevMonthSpent).toBe(0);
      expect(insights.deltaPercent).toBeNull();
      expect(insights.monthlyLimit).toBe(8000);
      expect(insights.percentUsed).toBe(50);
      expect(insights.remaining).toBe(4000);
      expect(insights.trend).toEqual([
        { month: '2026-07', label: 'Jul', spent: 0 },
        { month: '2026-08', label: 'Aug', spent: 0 },
        { month: '2026-09', label: 'Sep', spent: 0 },
        { month: '2026-10', label: 'Oct', spent: 1200 },
        { month: '2026-11', label: 'Nov', spent: 0 },
        { month: '2026-12', label: 'Dec', spent: 4000 },
      ]);
      expect(insights.breakdown).toEqual([
        {
          categoryId: childGas.id,
          name: 'Gasoline',
          color: '#38BDF8',
          icon: 'car',
          isDirectParent: false,
          spent: 3000,
          sharePercent: 75,
          transactionCount: 1,
        },
        {
          categoryId: parentTransport.id,
          name: 'Transport',
          color: '#38BDF8',
          icon: 'car',
          isDirectParent: true,
          spent: 750,
          sharePercent: 18.75,
          transactionCount: 1,
        },
        {
          categoryId: childDeletedWithSpend.id,
          name: 'Archived Toll',
          color: '#94A3B8',
          icon: 'tag',
          isDirectParent: false,
          spent: 250,
          sharePercent: 6.25,
          transactionCount: 1,
        },
        {
          categoryId: childPms.id,
          name: 'Car PMS',
          color: '#60A5FA',
          icon: 'wrench',
          isDirectParent: false,
          spent: 0,
          sharePercent: 0,
          transactionCount: 0,
        },
      ]);
      expect(insights.transactions.map((t) => t.id)).toEqual([
        'tx-dec-gas',
        'tx-dec-direct',
        'tx-dec-archived',
      ]);
      expect(insights.transactions[0].category?.parent).toEqual({
        id: parentTransport.id,
        name: 'Transport',
      });
    });

    it('throws NotFoundException in getCategoryInsights when category does not exist', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.getCategoryInsights(
          userId,
          'missing-id',
          '2026-12',
          '2026-12-23',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException in getCategoryInsights when child category parent is missing', async () => {
      prisma.category.findFirst
        .mockResolvedValueOnce({
          ...createTestCategory({
            id: 'orphan-child',
            userId,
            parentId: 'missing-parent',
          }),
          parent: null,
        })
        .mockResolvedValueOnce(null);

      await expect(
        service.getCategoryInsights(
          userId,
          'orphan-child',
          '2026-12',
          '2026-12-23',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('omits direct parent from breakdown when directSpent is 0 and computes non-null deltaPercent in getCategoryInsights', async () => {
      const parentTransport = createTestCategory({
        id: 'parent-1',
        userId,
        parentId: null,
        name: 'Transport',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
        monthlyLimit: 5000,
      });
      const childGas = createTestCategory({
        id: 'child-1',
        userId,
        parentId: 'parent-1',
        name: 'Gasoline',
        type: 'EXPENSE',
        color: '#38BDF8',
        icon: 'car',
      });

      prisma.category.findFirst.mockResolvedValueOnce({
        ...parentTransport,
        parent: null,
      });
      prisma.category.findMany.mockResolvedValueOnce([childGas]);
      prisma.transaction.findMany.mockResolvedValueOnce([
        createTestTransaction({
          id: 'tx-dec',
          userId,
          type: 'EXPENSE',
          name: 'Shell',
          amount: 3000,
          date: parseCalendarDate('2026-12-10'),
          categoryId: childGas.id,
        }),
        createTestTransaction({
          id: 'tx-nov',
          userId,
          type: 'EXPENSE',
          name: 'Shell',
          amount: 2000,
          date: parseCalendarDate('2026-11-10'),
          categoryId: childGas.id,
        }),
      ]);

      const insights = await service.getCategoryInsights(
        userId,
        parentTransport.id,
        undefined,
        '2026-12-23',
      );

      expect(insights.month).toBe('2026-12');
      expect(insights.totalSpent).toBe(3000);
      expect(insights.prevMonthSpent).toBe(2000);
      expect(insights.deltaPercent).toBe(50);
      expect(insights.breakdown).toHaveLength(1);
      expect(insights.breakdown[0]).toMatchObject({
        categoryId: childGas.id,
        isDirectParent: false,
        spent: 3000,
        sharePercent: 100,
        transactionCount: 1,
      });
    });

    it('returns top 6 manual transaction suggestions from last 90 days ranked by frequency then recency', async () => {
      const gasCat = {
        id: 'child-gas',
        parentId: 'parent-transport',
        name: 'Gasoline',
        type: 'EXPENSE' as const,
        color: '#38BDF8',
        icon: 'car',
        parent: { id: 'parent-transport', name: 'Transport' },
      };
      const foodCat = {
        id: 'cat-food',
        parentId: null,
        name: 'Food & Dining',
        type: 'EXPENSE' as const,
        color: '#F59E0B',
        icon: 'utensils',
        parent: null,
      };

      const rows = [
        // Group A: "Shell Gas" (count 3, latest 2026-12-22, latest amount 1600, latest casing "Shell Gas")
        createTestTransaction({
          name: 'Shell Gas',
          amount: 1600,
          date: parseCalendarDate('2026-12-22'),
          createdAt: new Date('2026-12-22T10:00:00.000Z'),
          categoryId: gasCat.id,
          category: gasCat,
        }),
        createTestTransaction({
          name: '  shell gas ',
          amount: 1400,
          date: parseCalendarDate('2026-12-10'),
          createdAt: new Date('2026-12-10T10:00:00.000Z'),
          categoryId: gasCat.id,
          category: gasCat,
        }),
        createTestTransaction({
          name: 'SHELL GAS',
          amount: 1500,
          date: parseCalendarDate('2026-11-28'),
          createdAt: new Date('2026-11-28T10:00:00.000Z'),
          categoryId: gasCat.id,
          category: gasCat,
        }),
        // Group B: "Coffee" (count 2, latest 2026-12-21)
        createTestTransaction({
          name: 'Coffee',
          amount: 180,
          date: parseCalendarDate('2026-12-21'),
          createdAt: new Date('2026-12-21T08:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'coffee',
          amount: 150,
          date: parseCalendarDate('2026-12-01'),
          createdAt: new Date('2026-12-01T08:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        // Group C: "Lunch" (count 2, latest 2026-12-19) -> behind Coffee by recency
        createTestTransaction({
          name: 'Lunch',
          amount: 250,
          date: parseCalendarDate('2026-12-19'),
          createdAt: new Date('2026-12-19T12:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'Lunch',
          amount: 220,
          date: parseCalendarDate('2026-12-02'),
          createdAt: new Date('2026-12-02T12:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        // 5 single-occurrence entries to verify top-6 cap & recency tiebreak
        createTestTransaction({
          name: 'Dinner',
          amount: 500,
          date: parseCalendarDate('2026-12-23'),
          createdAt: new Date('2026-12-23T18:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'Snacks',
          amount: 95,
          date: parseCalendarDate('2026-12-20'),
          createdAt: new Date('2026-12-20T15:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'Breakfast',
          amount: 120,
          date: parseCalendarDate('2026-12-18'),
          createdAt: new Date('2026-12-18T09:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'Bakery',
          amount: 85,
          date: parseCalendarDate('2026-12-17'),
          createdAt: new Date('2026-12-17T09:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
        createTestTransaction({
          name: 'Old Entry',
          amount: 60,
          date: parseCalendarDate('2026-10-01'),
          createdAt: new Date('2026-10-01T09:00:00.000Z'),
          categoryId: foodCat.id,
          category: foodCat,
        }),
      ];

      prisma.transaction.findMany.mockResolvedValueOnce(rows);

      const suggestions = await service.getSuggestions(
        userId,
        'EXPENSE',
        '2026-12-23',
      );

      expect(prisma.transaction.findMany).toHaveBeenCalledWith({
        where: {
          userId,
          type: 'EXPENSE',
          deletedAt: null,
          recurringRuleId: null,
          category: {
            deletedAt: null,
          },
          date: {
            gte: parseCalendarDate('2026-09-24'),
            lte: parseCalendarDate('2026-12-23'),
          },
        },
        include: {
          category: {
            select: {
              id: true,
              parentId: true,
              name: true,
              type: true,
              color: true,
              icon: true,
              parent: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      });

      expect(suggestions).toHaveLength(6);
      expect(
        suggestions.map((s) => ({
          name: s.name,
          count: s.count,
          amount: s.amount,
        })),
      ).toEqual([
        { name: 'Shell Gas', count: 3, amount: 1600 },
        { name: 'Coffee', count: 2, amount: 180 },
        { name: 'Lunch', count: 2, amount: 250 },
        { name: 'Dinner', count: 1, amount: 500 },
        { name: 'Snacks', count: 1, amount: 95 },
        { name: 'Breakfast', count: 1, amount: 120 },
      ]);
      expect(suggestions[0].category).toEqual(gasCat);
    });
  });
});
