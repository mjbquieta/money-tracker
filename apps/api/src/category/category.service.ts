import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Category, Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decimalToNumber } from '../common/helpers/date.helper';
import { CreateCategoryDto, UpdateCategoryDto } from './category.dto';

export interface CategoryResponse {
  id: string;
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  monthlyLimit: number | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DefaultCategoryPreset {
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
}

const DEFAULT_CATEGORY_PRESETS: DefaultCategoryPreset[] = [
  {
    name: 'Food & Dining',
    type: 'EXPENSE',
    color: '#F59E0B',
    icon: 'utensils',
  },
  {
    name: 'Bills & Utilities',
    type: 'EXPENSE',
    color: '#60A5FA',
    icon: 'bolt',
  },
  { name: 'Transport', type: 'EXPENSE', color: '#38BDF8', icon: 'car' },
  { name: 'Shopping', type: 'EXPENSE', color: '#A78BFA', icon: 'shopping-bag' },
  { name: 'Entertainment', type: 'EXPENSE', color: '#FB7185', icon: 'film' },
  { name: 'Health', type: 'EXPENSE', color: '#34D399', icon: 'heart' },
  { name: 'Other', type: 'EXPENSE', color: '#94A3B8', icon: 'tag' },
  { name: 'Salary', type: 'INCOME', color: '#10B981', icon: 'banknotes' },
  { name: 'Freelance', type: 'INCOME', color: '#34D399', icon: 'briefcase' },
  { name: 'Investments', type: 'INCOME', color: '#2DD4BF', icon: 'chart-bar' },
  { name: 'Other', type: 'INCOME', color: '#94A3B8', icon: 'tag' },
];

const AUTO_CREATE_DEFAULTS: Record<
  TransactionType,
  { color: string; icon: string }
> = {
  EXPENSE: { color: '#94A3B8', icon: 'tag' },
  INCOME: { color: '#34D399', icon: 'banknotes' },
};

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeCategory(category: Category): CategoryResponse {
    return {
      id: category.id,
      userId: category.userId,
      name: category.name,
      type: category.type,
      color: category.color,
      icon: category.icon,
      monthlyLimit:
        category.monthlyLimit !== null && category.monthlyLimit !== undefined
          ? decimalToNumber(category.monthlyLimit)
          : null,
      isDefault: category.isDefault,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }

  private assertMonthlyLimitAllowed(
    type: TransactionType,
    monthlyLimit: number | null | undefined,
  ): void {
    if (
      type === 'INCOME' &&
      monthlyLimit !== undefined &&
      monthlyLimit !== null
    ) {
      throw new BadRequestException(
        'Monthly limit can only be set on EXPENSE categories',
      );
    }
  }

  async createDefaultCategories(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;

    await client.category.createMany({
      data: DEFAULT_CATEGORY_PRESETS.map((preset) => ({
        userId,
        name: preset.name,
        type: preset.type,
        color: preset.color,
        icon: preset.icon,
        monthlyLimit: null,
        isDefault: true,
      })),
    });
  }

  async findAll(
    userId: string,
    type?: TransactionType,
  ): Promise<CategoryResponse[]> {
    const categories = await this.prisma.category.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(type ? { type } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    return categories.map((category) => this.serializeCategory(category));
  }

  async create(
    userId: string,
    dto: CreateCategoryDto,
  ): Promise<CategoryResponse> {
    this.assertMonthlyLimitAllowed(dto.type, dto.monthlyLimit);

    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Category name cannot be empty');
    }

    const monthlyLimit =
      dto.type === 'EXPENSE' ? (dto.monthlyLimit ?? null) : null;

    const existing = await this.prisma.category.findUnique({
      where: {
        userId_name_type: {
          userId,
          name,
          type: dto.type,
        },
      },
    });

    if (existing) {
      if (!existing.deletedAt) {
        throw new ConflictException(
          'Category with this name and type already exists',
        );
      }

      const restored = await this.prisma.category.update({
        where: { id: existing.id },
        data: {
          name,
          color: dto.color,
          icon: dto.icon,
          monthlyLimit,
          deletedAt: null,
        },
      });

      return this.serializeCategory(restored);
    }

    const created = await this.prisma.category.create({
      data: {
        userId,
        name,
        type: dto.type,
        color: dto.color,
        icon: dto.icon,
        monthlyLimit,
        isDefault: false,
      },
    });

    return this.serializeCategory(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryResponse> {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    this.assertMonthlyLimitAllowed(category.type, dto.monthlyLimit);

    let trimmedName: string | undefined;
    let softDeletedConflictId: string | null = null;
    if (dto.name !== undefined) {
      trimmedName = dto.name.trim();
      if (!trimmedName) {
        throw new BadRequestException('Category name cannot be empty');
      }

      if (trimmedName !== category.name) {
        const conflicting = await this.prisma.category.findUnique({
          where: {
            userId_name_type: {
              userId,
              name: trimmedName,
              type: category.type,
            },
          },
        });

        if (conflicting && conflicting.id !== id) {
          if (!conflicting.deletedAt) {
            throw new ConflictException(
              'Category with this name and type already exists',
            );
          }

          const [txRefs, ruleRefs] = await Promise.all([
            this.prisma.transaction.count({
              where: { categoryId: conflicting.id },
            }),
            this.prisma.recurringRule.count({
              where: { categoryId: conflicting.id },
            }),
          ]);

          if (txRefs > 0 || ruleRefs > 0) {
            throw new ConflictException(
              'Cannot rename to this name because a deleted category with historical records already holds it',
            );
          }

          softDeletedConflictId = conflicting.id;
        }
      }
    }

    const updateData = {
      ...(trimmedName !== undefined ? { name: trimmedName } : {}),
      ...(dto.color !== undefined ? { color: dto.color } : {}),
      ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
      ...(dto.monthlyLimit !== undefined
        ? {
            monthlyLimit: category.type === 'EXPENSE' ? dto.monthlyLimit : null,
          }
        : {}),
    };

    try {
      const updated = softDeletedConflictId
        ? await this.prisma.$transaction(async (tx) => {
            await tx.category.delete({
              where: { id: softDeletedConflictId },
            });
            return tx.category.update({
              where: { id },
              data: updateData,
            });
          })
        : await this.prisma.category.update({
            where: { id },
            data: updateData,
          });

      return this.serializeCategory(updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Category with this name and type already exists',
        );
      }
      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    if (category.isDefault) {
      throw new BadRequestException('Default categories cannot be deleted');
    }

    const [transactionCount, recurringRuleCount] = await Promise.all([
      this.prisma.transaction.count({
        where: { categoryId: id, userId, deletedAt: null },
      }),
      this.prisma.recurringRule.count({
        where: { categoryId: id, userId, deletedAt: null },
      }),
    ]);

    if (transactionCount > 0 || recurringRuleCount > 0) {
      const references: string[] = [];
      if (transactionCount > 0) {
        references.push(
          `${transactionCount} active transaction${transactionCount === 1 ? '' : 's'}`,
        );
      }
      if (recurringRuleCount > 0) {
        references.push(
          `${recurringRuleCount} active recurring rule${recurringRuleCount === 1 ? '' : 's'}`,
        );
      }
      throw new ConflictException(
        `Cannot delete category because it is referenced by ${references.join(' and ')}`,
      );
    }

    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { deleted: true };
  }

  async findOrCreateByName(
    userId: string,
    name: string,
    type: TransactionType,
  ): Promise<{ category: CategoryResponse; created: boolean }> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new BadRequestException('Category name cannot be empty');
    }

    const existing = await this.prisma.category.findFirst({
      where: {
        userId,
        type,
        name: {
          equals: trimmedName,
          mode: 'insensitive',
        },
      },
    });

    if (existing) {
      if (!existing.deletedAt) {
        return {
          category: this.serializeCategory(existing),
          created: false,
        };
      }

      const restored = await this.prisma.category.update({
        where: { id: existing.id },
        data: { deletedAt: null },
      });

      return {
        category: this.serializeCategory(restored),
        created: true,
      };
    }

    const defaults = AUTO_CREATE_DEFAULTS[type];
    const created = await this.prisma.category.create({
      data: {
        userId,
        name: trimmedName,
        type,
        color: defaults.color,
        icon: defaults.icon,
        monthlyLimit: null,
        isDefault: false,
      },
    });

    return {
      category: this.serializeCategory(created),
      created: true,
    };
  }
}
