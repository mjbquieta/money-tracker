import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UUID } from 'crypto';
import { CategoryService } from './category.service';
import { CreateCategoryDto, UpdateCategoryDto } from './category.dto';
import { PrismaService } from '../prisma/prisma.service';
import { createMockPrismaService } from '../common/testing/prisma-mock.helper';
import { createTestCategory } from '../common/testing/test-factory';

interface CreateManyCategoryRow {
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  monthlyLimit: number | null;
  isDefault: boolean;
}

describe('CategoryService', () => {
  let service: CategoryService;
  let prisma: ReturnType<typeof createMockPrismaService>;
  const userId = '11111111-1111-1111-1111-111111111111' as UUID;

  beforeEach(async () => {
    prisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<CategoryService>(CategoryService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createDefaultCategories', () => {
    it('seeds 7 default EXPENSE and 4 default INCOME categories on registration', async () => {
      prisma.category.createMany.mockResolvedValue({ count: 11 });

      await service.createDefaultCategories(userId);

      const calls = prisma.category.createMany.mock.calls as Array<
        [{ data: CreateManyCategoryRow[] }]
      >;
      const call = calls[0][0];
      expect(call.data).toHaveLength(11);
      expect(call.data.filter((c) => c.type === 'EXPENSE')).toHaveLength(7);
      expect(call.data.filter((c) => c.type === 'INCOME')).toHaveLength(4);
      expect(call.data.every((c) => c.isDefault)).toBe(true);
      expect(
        call.data.filter((c) => c.type === 'EXPENSE').map((c) => c.name),
      ).toEqual([
        'Food & Dining',
        'Bills & Utilities',
        'Transport',
        'Shopping',
        'Entertainment',
        'Health',
        'Other',
      ]);
      expect(
        call.data.filter((c) => c.type === 'INCOME').map((c) => c.name),
      ).toEqual(['Salary', 'Freelance', 'Investments', 'Other']);
    });

    it('uses provided transaction client when passed', async () => {
      const txMock = createMockPrismaService();
      txMock.category.createMany.mockResolvedValue({ count: 11 });

      await service.createDefaultCategories(
        userId,
        txMock as unknown as Prisma.TransactionClient,
      );

      expect(txMock.category.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.category.createMany).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns active categories with monthlyLimit serialized via decimalToNumber', async () => {
      const decimalLike = { toNumber: () => 450.5 };
      prisma.category.findMany.mockResolvedValue([
        createTestCategory({
          userId,
          name: 'Food & Dining',
          type: 'EXPENSE',
          monthlyLimit: decimalLike,
        }),
        createTestCategory({
          userId,
          name: 'Salary',
          type: 'INCOME',
          monthlyLimit: null,
        }),
      ]);

      const result = await service.findAll(userId);

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { userId, deletedAt: null },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
      expect(result).toHaveLength(2);
      expect(result[0].monthlyLimit).toBe(450.5);
      expect(result[1].monthlyLimit).toBeNull();
    });

    it('filters by TransactionType when provided', async () => {
      prisma.category.findMany.mockResolvedValue([]);

      await service.findAll(userId, 'INCOME');

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { userId, deletedAt: null, type: 'INCOME' },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
    });
  });

  describe('create', () => {
    it('creates a new EXPENSE category with serialized monthlyLimit', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue(
        createTestCategory({
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          color: '#F59E0B',
          icon: 'utensils',
          monthlyLimit: { toNumber: () => 75 },
        }),
      );

      const result = await service.create(userId, {
        name: '  Coffee  ',
        type: 'EXPENSE',
        color: '#F59E0B',
        icon: 'utensils',
        monthlyLimit: 75,
      });

      expect(prisma.category.create).toHaveBeenCalledWith({
        data: {
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          color: '#F59E0B',
          icon: 'utensils',
          monthlyLimit: 75,
          isDefault: false,
        },
      });
      expect(result.monthlyLimit).toBe(75);
    });

    it('rejects setting monthlyLimit on an INCOME category with BadRequestException', async () => {
      await expect(
        service.create(userId, {
          name: 'Bonus',
          type: 'INCOME',
          color: '#34D399',
          icon: 'banknotes',
          monthlyLimit: 500,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException when an active category with the same name and type exists', async () => {
      prisma.category.findUnique.mockResolvedValue(
        createTestCategory({
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          deletedAt: null,
        }),
      );

      await expect(
        service.create(userId, {
          name: 'Coffee',
          type: 'EXPENSE',
          color: '#F59E0B',
          icon: 'utensils',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('restores a soft-deleted category when recreated with the same name and type', async () => {
      prisma.category.findUnique.mockResolvedValue(
        createTestCategory({
          id: 'cat-old',
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          deletedAt: new Date(),
        }),
      );
      prisma.category.update.mockResolvedValue(
        createTestCategory({
          id: 'cat-old',
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          color: '#F59E0B',
          icon: 'shopping-bag',
          deletedAt: null,
        }),
      );

      const result = await service.create(userId, {
        name: 'Coffee',
        type: 'EXPENSE',
        color: '#F59E0B',
        icon: 'shopping-bag',
      });

      const updateCalls = prisma.category.update.mock.calls as Array<
        [{ where: { id: string }; data: Record<string, unknown> }]
      >;
      expect(updateCalls[0][0].where).toEqual({ id: 'cat-old' });
      expect(updateCalls[0][0].data).toMatchObject({
        deletedAt: null,
        color: '#F59E0B',
        icon: 'shopping-bag',
      });
      expect(result.name).toBe('Coffee');
    });
  });

  describe('update', () => {
    it('updates a category and allows clearing monthlyLimit with null', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-1',
          userId,
          name: 'Food & Dining',
          type: 'EXPENSE',
          isDefault: true,
          monthlyLimit: 500,
        }),
      );
      prisma.category.findUnique.mockResolvedValueOnce(null);
      prisma.category.update.mockResolvedValue(
        createTestCategory({
          id: 'cat-1',
          userId,
          name: 'Dining Out',
          type: 'EXPENSE',
          isDefault: true,
          monthlyLimit: null,
        }),
      );

      const result = await service.update(userId, 'cat-1', {
        name: 'Dining Out',
        monthlyLimit: null,
      });

      expect(result.name).toBe('Dining Out');
      expect(result.monthlyLimit).toBeNull();
    });

    it('rejects setting monthlyLimit on an INCOME category during update', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ id: 'cat-1', userId, type: 'INCOME' }),
      );

      await expect(
        service.update(userId, 'cat-1', { monthlyLimit: 250 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when category does not exist', async () => {
      prisma.category.findFirst.mockResolvedValue(null);

      await expect(
        service.update(userId, 'missing-id', { name: 'Test' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException when renaming to an existing active category name of same type', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-1',
          userId,
          name: 'Old',
          type: 'EXPENSE',
        }),
      );
      prisma.category.findUnique.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-2',
          userId,
          name: 'Transport',
          type: 'EXPENSE',
          deletedAt: null,
        }),
      );

      await expect(
        service.update(userId, 'cat-1', { name: 'Transport' }),
      ).rejects.toThrow(ConflictException);
    });

    it('hard-deletes an unreferenced soft-deleted category holding the target name before renaming', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-cafe',
          userId,
          name: 'Cafe',
          type: 'EXPENSE',
        }),
      );
      prisma.category.findUnique.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-coffee-deleted',
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          deletedAt: new Date(),
        }),
      );
      prisma.transaction.count.mockResolvedValueOnce(0);
      prisma.recurringRule.count.mockResolvedValueOnce(0);
      prisma.category.delete.mockResolvedValueOnce(
        createTestCategory({ id: 'cat-coffee-deleted' }),
      );
      prisma.category.update.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-cafe',
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
        }),
      );

      const result = await service.update(userId, 'cat-cafe', {
        name: 'Coffee',
      });

      expect(prisma.category.delete).toHaveBeenCalledWith({
        where: { id: 'cat-coffee-deleted' },
      });
      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'cat-cafe' },
        data: { name: 'Coffee' },
      });
      expect(result.name).toBe('Coffee');
    });

    it('throws ConflictException when renaming to a soft-deleted category name that still has historical references', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-cafe',
          userId,
          name: 'Cafe',
          type: 'EXPENSE',
        }),
      );
      prisma.category.findUnique.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-coffee-deleted',
          userId,
          name: 'Coffee',
          type: 'EXPENSE',
          deletedAt: new Date(),
        }),
      );
      prisma.transaction.count.mockResolvedValueOnce(2);
      prisma.recurringRule.count.mockResolvedValueOnce(0);

      await expect(
        service.update(userId, 'cat-cafe', { name: 'Coffee' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.category.delete).not.toHaveBeenCalled();
    });

    it('maps Prisma P2002 unique constraint error on update to ConflictException', async () => {
      prisma.category.findFirst.mockResolvedValueOnce(
        createTestCategory({
          id: 'cat-1',
          userId,
          name: 'Cafe',
          type: 'EXPENSE',
        }),
      );
      prisma.category.findUnique.mockResolvedValueOnce(null);
      prisma.category.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '7.2.0',
        }),
      );

      await expect(
        service.update(userId, 'cat-1', { name: 'Coffee' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('blocks deleting a default category with BadRequestException', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, isDefault: true }),
      );
      await expect(service.remove(userId, 'cat-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('blocks deleting a category referenced by active transactions or recurring rules with ConflictException', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, isDefault: false }),
      );
      prisma.transaction.count.mockResolvedValue(3);
      prisma.recurringRule.count.mockResolvedValue(0);
      await expect(service.remove(userId, 'cat-1')).rejects.toThrow(
        ConflictException,
      );
    });

    it('blocks deleting a category referenced only by recurring rules with ConflictException', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, isDefault: false }),
      );
      prisma.transaction.count.mockResolvedValue(0);
      prisma.recurringRule.count.mockResolvedValue(2);
      await expect(service.remove(userId, 'cat-1')).rejects.toThrow(
        ConflictException,
      );
    });

    it('soft-deletes an unused custom category', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({ userId, isDefault: false }),
      );
      prisma.transaction.count.mockResolvedValue(0);
      prisma.recurringRule.count.mockResolvedValue(0);
      prisma.category.update.mockResolvedValue(
        createTestCategory({ id: 'cat-1', deletedAt: new Date() }),
      );

      const res = await service.remove(userId, 'cat-1');

      const updateCalls = prisma.category.update.mock.calls as Array<
        [{ where: { id: string }; data: { deletedAt?: Date } }]
      >;
      expect(updateCalls[0][0].where).toEqual({ id: 'cat-1' });
      expect(updateCalls[0][0].data.deletedAt).toBeInstanceOf(Date);
      expect(res).toEqual({ deleted: true });
    });

    it('throws NotFoundException when category is not found', async () => {
      prisma.category.findFirst.mockResolvedValue(null);
      await expect(service.remove(userId, 'cat-missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findOrCreateByName', () => {
    it('returns existing active category with created=false', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({
          userId,
          name: 'Groceries',
          type: 'EXPENSE',
          deletedAt: null,
        }),
      );

      const res = await service.findOrCreateByName(
        userId,
        'Groceries',
        'EXPENSE',
      );

      expect(res.created).toBe(false);
      expect(res.category.name).toBe('Groceries');
      expect(prisma.category.create).not.toHaveBeenCalled();
    });

    it('restores soft-deleted category with created=true', async () => {
      prisma.category.findFirst.mockResolvedValue(
        createTestCategory({
          id: 'cat-deleted',
          userId,
          name: 'Groceries',
          type: 'EXPENSE',
          deletedAt: new Date(),
        }),
      );
      prisma.category.update.mockResolvedValue(
        createTestCategory({
          id: 'cat-deleted',
          userId,
          name: 'Groceries',
          type: 'EXPENSE',
          deletedAt: null,
        }),
      );

      const res = await service.findOrCreateByName(
        userId,
        'Groceries',
        'EXPENSE',
      );

      expect(res.created).toBe(true);
      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 'cat-deleted' },
        data: { deletedAt: null },
      });
    });

    it('creates a new category when missing with created=true', async () => {
      prisma.category.findFirst.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue(
        createTestCategory({
          userId,
          name: 'Side Hustle',
          type: 'INCOME',
          color: '#34D399',
          icon: 'banknotes',
        }),
      );

      const res = await service.findOrCreateByName(
        userId,
        'Side Hustle',
        'INCOME',
      );

      expect(res.created).toBe(true);
      expect(res.category.name).toBe('Side Hustle');
      expect(prisma.category.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('DTO validation', () => {
    it('validates CreateCategoryDto hex color and positive monthlyLimit', async () => {
      const validDto = plainToInstance(CreateCategoryDto, {
        name: 'Coffee',
        type: 'EXPENSE',
        color: '#F59E0B',
        icon: 'utensils',
        monthlyLimit: 100,
      });
      expect(await validate(validDto)).toHaveLength(0);

      const invalidDto = plainToInstance(CreateCategoryDto, {
        name: 'Coffee',
        type: 'EXPENSE',
        color: 'orange',
        icon: 'utensils',
        monthlyLimit: 0,
      });
      const errors = await validate(invalidDto);
      expect(errors.map((e) => e.property)).toEqual(
        expect.arrayContaining(['color', 'monthlyLimit']),
      );
    });

    it('allows null monthlyLimit in UpdateCategoryDto to clear budget cap', async () => {
      const dto = plainToInstance(UpdateCategoryDto, {
        monthlyLimit: null,
      });
      expect(dto.monthlyLimit).toBeNull();
      expect(await validate(dto)).toHaveLength(0);
    });

    it('enforces max 2 decimal places and Decimal(12, 2) ceiling on monthlyLimit', async () => {
      const validCreate = plainToInstance(CreateCategoryDto, {
        name: 'Housing',
        type: 'EXPENSE',
        color: '#34D399',
        icon: 'home',
        monthlyLimit: 9999999999.99,
      });
      expect(await validate(validCreate)).toHaveLength(0);

      const tooManyDecimalsCreate = plainToInstance(CreateCategoryDto, {
        name: 'Coffee',
        type: 'EXPENSE',
        color: '#F59E0B',
        icon: 'utensils',
        monthlyLimit: 125.123,
      });
      expect(
        (await validate(tooManyDecimalsCreate)).map((e) => e.property),
      ).toContain('monthlyLimit');

      const overflowCreate = plainToInstance(CreateCategoryDto, {
        name: 'Housing',
        type: 'EXPENSE',
        color: '#34D399',
        icon: 'home',
        monthlyLimit: 10000000000,
      });
      expect(
        (await validate(overflowCreate)).map((e) => e.property),
      ).toContain('monthlyLimit');

      const tooManyDecimalsUpdate = plainToInstance(UpdateCategoryDto, {
        monthlyLimit: 49.999,
      });
      expect(
        (await validate(tooManyDecimalsUpdate)).map((e) => e.property),
      ).toContain('monthlyLimit');

      const overflowUpdate = plainToInstance(UpdateCategoryDto, {
        monthlyLimit: 10000000000,
      });
      expect(
        (await validate(overflowUpdate)).map((e) => e.property),
      ).toContain('monthlyLimit');
    });
  });
});
