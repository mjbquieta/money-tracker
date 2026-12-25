import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Transaction, TransactionType } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { PrismaService } from '../prisma/prisma.service';
import { RecurringService } from '../recurring/recurring.service';
import {
  CategoryResponse,
  CategoryService,
} from '../category/category.service';
import {
  decimalToNumber,
  formatCalendarDate,
  getMonthBounds,
  getPreviousMonth,
  parseCalendarDate,
} from '../common/helpers/date.helper';
import {
  CreateTransactionDto,
  ExportTransactionsQueryDto,
  MAX_TRANSACTION_AMOUNT,
  TransactionQueryDto,
  UpdateTransactionDto,
  isValidCalendarDate,
} from './transaction.dto';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 50;
const CSV_EXPORT_HEADER = 'date,type,name,category,amount,note';

const CATEGORY_SUMMARY_SELECT = {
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
} as const;

export interface TransactionCategorySummary {
  id: string;
  parentId: string | null;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  parent?: {
    id: string;
    name: string;
  } | null;
}

export interface TransactionResponse {
  id: string;
  userId: string;
  type: TransactionType;
  name: string;
  note: string | null;
  amount: number;
  date: string;
  categoryId: string;
  category?: TransactionCategorySummary;
  recurringRuleId: string | null;
  occurrenceDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionListResponse {
  items: TransactionResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
  totals: {
    income: number;
    expenses: number;
    net: number;
  };
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export interface CategoryBudgetSummary {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  spent: number;
  prevMonthSpent: number;
  deltaPercent: number | null;
  subcategoryCount: number;
  monthlyLimit: number | null;
  percentUsed: number | null;
  remaining: number | null;
}

export interface CategoryInsightsCategory {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  monthlyLimit: number | null;
}

export interface CategoryInsightsTrendPoint {
  month: string;
  label: string;
  spent: number;
}

export interface CategoryInsightsBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  isDirectParent: boolean;
  spent: number;
  sharePercent: number;
  transactionCount: number;
}

export interface CategoryInsightsResponse {
  category: CategoryInsightsCategory;
  month: string;
  totalSpent: number;
  prevMonthSpent: number;
  deltaPercent: number | null;
  monthlyLimit: number | null;
  percentUsed: number | null;
  remaining: number | null;
  trend: CategoryInsightsTrendPoint[];
  breakdown: CategoryInsightsBreakdownItem[];
  transactions: TransactionResponse[];
}

export interface TransactionSuggestion {
  name: string;
  amount: number;
  categoryId: string;
  category: TransactionCategorySummary;
  count: number;
}

export interface TransactionSummaryResponse {
  month: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  dailyAvgSpend: number;
  daysElapsed: number;
  daysInMonth: number;
  netDeltaPercent: number | null;
  trend: MonthlyTrendPoint[];
  categories: CategoryBudgetSummary[];
  recentTransactions: TransactionResponse[];
}

export interface CsvImportSkippedRow {
  row: number;
  reason: string;
}

export interface CsvImportResult {
  importedCount: number;
  categoriesCreated: number;
  skippedRows: CsvImportSkippedRow[];
}

type TransactionWithOptionalCategory = Transaction & {
  category?: Partial<TransactionCategorySummary> | null;
};

interface ParsedCsvRecordWithInfo {
  record: Record<string, string | undefined>;
  info: {
    lines: number;
  };
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatMonthShortLabel(month: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(parseCalendarDate(`${month}-01`));
}

@Injectable()
export class TransactionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recurringService: RecurringService,
    private readonly categoryService: CategoryService,
  ) {}

  private serializeCategorySummary(
    category: Partial<TransactionCategorySummary> | null | undefined,
  ): TransactionCategorySummary | undefined {
    if (!category || !category.id || !category.name) {
      return undefined;
    }

    return {
      id: category.id,
      parentId: category.parentId ?? null,
      name: category.name,
      type: category.type as TransactionType,
      color: category.color ?? '#94A3B8',
      icon: category.icon ?? 'tag',
      parent: category.parent
        ? {
            id: category.parent.id,
            name: category.parent.name,
          }
        : null,
    };
  }

  private serializeTransaction(
    tx: TransactionWithOptionalCategory,
  ): TransactionResponse {
    const category = this.serializeCategorySummary(tx.category);
    return {
      id: tx.id,
      userId: tx.userId,
      type: tx.type,
      name: tx.name,
      note: tx.note ?? null,
      amount: decimalToNumber(tx.amount),
      date: formatCalendarDate(tx.date),
      categoryId: tx.categoryId,
      ...(category ? { category } : {}),
      recurringRuleId: tx.recurringRuleId ?? null,
      occurrenceDate: tx.occurrenceDate
        ? formatCalendarDate(tx.occurrenceDate)
        : null,
      createdAt: tx.createdAt,
      updatedAt: tx.updatedAt,
    };
  }

  private async validateCategoryMatch(
    userId: string,
    categoryId: string,
    type: TransactionType,
  ): Promise<void> {
    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        userId,
        deletedAt: null,
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    if (category.type !== type) {
      throw new BadRequestException(
        `Category type (${category.type}) does not match transaction type (${type})`,
      );
    }
  }

  private async buildWhereClause(
    userId: string,
    query: ExportTransactionsQueryDto,
  ): Promise<Prisma.TransactionWhereInput> {
    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
    };

    if (query.month) {
      const bounds = getMonthBounds(query.month);
      where.date = {
        gte: bounds.start,
        lte: bounds.end,
      };
    } else if (query.startDate || query.endDate) {
      if (query.startDate && query.endDate && query.endDate < query.startDate) {
        throw new BadRequestException(
          'endDate cannot be earlier than startDate',
        );
      }

      where.date = {
        ...(query.startDate ? { gte: parseCalendarDate(query.startDate) } : {}),
        ...(query.endDate ? { lte: parseCalendarDate(query.endDate) } : {}),
      };
    }

    if (query.type) {
      where.type = query.type;
    }

    if (query.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: {
          id: query.categoryId,
          userId,
        },
        select: {
          id: true,
          parentId: true,
        },
      });

      if (category && category.parentId === null) {
        const childCategories = await this.prisma.category.findMany({
          where: {
            userId,
            parentId: query.categoryId,
          },
          select: {
            id: true,
          },
        });
        where.categoryId = {
          in: [query.categoryId, ...childCategories.map((child) => child.id)],
        };
      } else {
        where.categoryId = query.categoryId;
      }
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { note: { contains: search, mode: 'insensitive' } },
        { category: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    return where;
  }

  async findAll(
    userId: string,
    query: TransactionQueryDto,
    localToday: string,
  ): Promise<TransactionListResponse> {
    const where = await this.buildWhereClause(userId, query);
    await this.recurringService.materializeDue(userId, localToday);

    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_LIMIT;
    const skip = (page - 1) * limit;

    const [items, total, groupedTotals] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: {
          category: {
            select: CATEGORY_SUMMARY_SELECT,
          },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where,
        _sum: { amount: true },
      }),
    ]);

    let income = 0;
    let expenses = 0;

    for (const row of groupedTotals) {
      const sum = decimalToNumber(row._sum?.amount ?? 0);
      if (row.type === 'INCOME') {
        income = sum;
      } else if (row.type === 'EXPENSE') {
        expenses = sum;
      }
    }

    const net = decimalToNumber(income - expenses);

    return {
      items: items.map((item) => this.serializeTransaction(item)),
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total,
      },
      totals: {
        income,
        expenses,
        net,
      },
    };
  }

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    const trimmedName = dto.name.trim();
    if (!trimmedName) {
      throw new BadRequestException('Transaction name cannot be empty');
    }

    await this.validateCategoryMatch(userId, dto.categoryId, dto.type);

    const created = await this.prisma.transaction.create({
      data: {
        userId,
        type: dto.type,
        name: trimmedName,
        note: dto.note ?? null,
        amount: dto.amount,
        date: parseCalendarDate(dto.date),
        categoryId: dto.categoryId,
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
    });

    return this.serializeTransaction(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const existing = await this.prisma.transaction.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException('Transaction not found');
    }

    let trimmedName: string | undefined;
    if (dto.name !== undefined) {
      trimmedName = dto.name.trim();
      if (!trimmedName) {
        throw new BadRequestException('Transaction name cannot be empty');
      }
    }

    const effectiveType = dto.type ?? existing.type;
    const effectiveCategoryId = dto.categoryId ?? existing.categoryId;
    if (dto.type !== undefined || dto.categoryId !== undefined) {
      await this.validateCategoryMatch(
        userId,
        effectiveCategoryId,
        effectiveType,
      );
    }

    const updated = await this.prisma.transaction.update({
      where: { id },
      data: {
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(trimmedName !== undefined ? { name: trimmedName } : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
        ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
        ...(dto.date !== undefined
          ? { date: parseCalendarDate(dto.date) }
          : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
    });

    return this.serializeTransaction(updated);
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.transaction.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException('Transaction not found');
    }

    await this.prisma.transaction.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { deleted: true };
  }

  async getSummary(
    userId: string,
    month: string | undefined,
    localToday: string,
  ): Promise<TransactionSummaryResponse> {
    await this.recurringService.materializeDue(userId, localToday);

    const currentLocalMonth = localToday.slice(0, 7);
    const targetMonth = month ?? currentLocalMonth;
    const targetBounds = getMonthBounds(targetMonth);
    const trendMonths = [5, 4, 3, 2, 1, 0].map((offset) =>
      getPreviousMonth(targetMonth, offset),
    );
    const trendStart = getMonthBounds(trendMonths[0]).start;

    const [windowTransactions, allExpenseCategories, recentTransactionsRaw] =
      await Promise.all([
        this.prisma.transaction.findMany({
          where: {
            userId,
            deletedAt: null,
            date: {
              gte: trendStart,
              lte: targetBounds.end,
            },
          },
          select: {
            type: true,
            amount: true,
            date: true,
            categoryId: true,
          },
        }),
        this.prisma.category.findMany({
          where: {
            userId,
            type: 'EXPENSE',
          },
          orderBy: { name: 'asc' },
        }),
        this.prisma.transaction.findMany({
          where: {
            userId,
            deletedAt: null,
            date: {
              gte: targetBounds.start,
              lte: targetBounds.end,
            },
          },
          include: {
            category: {
              select: CATEGORY_SUMMARY_SELECT,
            },
          },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 5,
        }),
      ]);

    const rootParentByCategoryId = new Map<string, string>();
    const subcategoryCountByParentId = new Map<string, number>();

    for (const cat of allExpenseCategories) {
      rootParentByCategoryId.set(cat.id, cat.parentId ?? cat.id);
      if (!cat.deletedAt && cat.parentId) {
        subcategoryCountByParentId.set(
          cat.parentId,
          (subcategoryCountByParentId.get(cat.parentId) ?? 0) + 1,
        );
      }
    }

    const prevMonth = trendMonths[trendMonths.length - 2];
    const monthlyBuckets = new Map<
      string,
      { income: number; expenses: number }
    >(trendMonths.map((m) => [m, { income: 0, expenses: 0 }]));
    const categorySpend = new Map<string, number>();
    const prevCategorySpend = new Map<string, number>();

    for (const tx of windowTransactions) {
      const txMonth = formatCalendarDate(tx.date).slice(0, 7);
      const bucket = monthlyBuckets.get(txMonth);
      const amount = decimalToNumber(tx.amount);

      if (bucket) {
        if (tx.type === 'INCOME') {
          bucket.income += amount;
        } else {
          bucket.expenses += amount;
        }
      }

      if (tx.type === 'EXPENSE') {
        const rootCategoryId =
          rootParentByCategoryId.get(tx.categoryId) ?? tx.categoryId;
        if (txMonth === targetMonth) {
          categorySpend.set(
            rootCategoryId,
            (categorySpend.get(rootCategoryId) ?? 0) + amount,
          );
        } else if (txMonth === prevMonth) {
          prevCategorySpend.set(
            rootCategoryId,
            (prevCategorySpend.get(rootCategoryId) ?? 0) + amount,
          );
        }
      }
    }

    const trend: MonthlyTrendPoint[] = trendMonths.map((m) => {
      const bucket = monthlyBuckets.get(m)!;
      const inc = decimalToNumber(bucket.income);
      const exp = decimalToNumber(bucket.expenses);
      return {
        month: m,
        label: formatMonthShortLabel(m),
        income: inc,
        expenses: exp,
        net: decimalToNumber(inc - exp),
      };
    });

    const currentPoint = trend[trend.length - 1];
    const prevPoint = trend[trend.length - 2];
    const income = currentPoint.income;
    const expenses = currentPoint.expenses;
    const net = currentPoint.net;
    const prevNet = prevPoint.net;

    const savingsRate = income > 0 ? decimalToNumber((net / income) * 100) : 0;

    const daysInMonth = targetBounds.daysInMonth;
    let daysElapsed: number;
    if (targetMonth < currentLocalMonth) {
      daysElapsed = daysInMonth;
    } else if (targetMonth > currentLocalMonth) {
      daysElapsed = 0;
    } else {
      const localDay = Number(localToday.slice(8, 10));
      daysElapsed = Math.min(Math.max(localDay, 0), daysInMonth);
    }

    const dailyAvgSpend =
      daysElapsed > 0 ? decimalToNumber(expenses / daysElapsed) : 0;

    const netDeltaPercent =
      prevNet === 0
        ? null
        : decimalToNumber(((net - prevNet) / Math.abs(prevNet)) * 100);

    const activeTopLevelExpenseCategories = allExpenseCategories.filter(
      (cat) => !cat.deletedAt && !cat.parentId,
    );

    const categories: CategoryBudgetSummary[] = activeTopLevelExpenseCategories
      .map((cat) => {
        const spent = decimalToNumber(categorySpend.get(cat.id) ?? 0);
        const prevMonthSpent = decimalToNumber(
          prevCategorySpend.get(cat.id) ?? 0,
        );
        const deltaPercent =
          prevMonthSpent === 0
            ? null
            : decimalToNumber(
                ((spent - prevMonthSpent) / prevMonthSpent) * 100,
              );
        const subcategoryCount = subcategoryCountByParentId.get(cat.id) ?? 0;
        const monthlyLimit =
          cat.monthlyLimit !== null && cat.monthlyLimit !== undefined
            ? decimalToNumber(cat.monthlyLimit)
            : null;
        const percentUsed =
          monthlyLimit !== null && monthlyLimit > 0
            ? decimalToNumber((spent / monthlyLimit) * 100)
            : null;
        const remaining =
          monthlyLimit !== null ? decimalToNumber(monthlyLimit - spent) : null;

        return {
          categoryId: cat.id,
          name: cat.name,
          color: cat.color,
          icon: cat.icon,
          spent,
          prevMonthSpent,
          deltaPercent,
          subcategoryCount,
          monthlyLimit,
          percentUsed,
          remaining,
        };
      })
      .sort((a, b) => {
        const aHasLimit = a.percentUsed !== null;
        const bHasLimit = b.percentUsed !== null;
        if (aHasLimit && bHasLimit) {
          if (b.percentUsed! !== a.percentUsed!) {
            return b.percentUsed! - a.percentUsed!;
          }
          if (b.spent !== a.spent) {
            return b.spent - a.spent;
          }
          return a.name.localeCompare(b.name);
        }
        if (aHasLimit !== bHasLimit) {
          return aHasLimit ? -1 : 1;
        }
        if (b.spent !== a.spent) {
          return b.spent - a.spent;
        }
        return a.name.localeCompare(b.name);
      });

    return {
      month: targetMonth,
      income,
      expenses,
      net,
      savingsRate,
      dailyAvgSpend,
      daysElapsed,
      daysInMonth,
      netDeltaPercent,
      trend,
      categories,
      recentTransactions: recentTransactionsRaw.map((tx) =>
        this.serializeTransaction(tx),
      ),
    };
  }

  async getCategoryInsights(
    userId: string,
    categoryId: string,
    month: string | undefined,
    localToday: string,
  ): Promise<CategoryInsightsResponse> {
    await this.recurringService.materializeDue(userId, localToday);

    const requestedCategory = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        userId,
      },
      include: {
        parent: true,
      },
    });

    if (!requestedCategory) {
      throw new NotFoundException('Category not found');
    }

    let rootCategory = requestedCategory;
    if (requestedCategory.parentId) {
      const parent =
        requestedCategory.parent ??
        (await this.prisma.category.findFirst({
          where: {
            id: requestedCategory.parentId,
            userId,
          },
        }));
      if (!parent || parent.userId !== userId) {
        throw new NotFoundException('Category not found');
      }
      rootCategory = { ...parent, parent: null };
    }

    const targetMonth = month ?? localToday.slice(0, 7);
    const targetBounds = getMonthBounds(targetMonth);
    const trendMonths = [5, 4, 3, 2, 1, 0].map((offset) =>
      getPreviousMonth(targetMonth, offset),
    );
    const trendStart = getMonthBounds(trendMonths[0]).start;

    const children = await this.prisma.category.findMany({
      where: {
        userId,
        parentId: rootCategory.id,
      },
      orderBy: { name: 'asc' },
    });

    const allCategoryIds = [rootCategory.id, ...children.map((c) => c.id)];

    const windowTransactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        categoryId: { in: allCategoryIds },
        date: {
          gte: trendStart,
          lte: targetBounds.end,
        },
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    const monthlySpend = new Map<string, number>(
      trendMonths.map((m) => [m, 0]),
    );
    const breakdownStats = new Map<string, { spent: number; count: number }>();
    const monthTransactions: TransactionWithOptionalCategory[] = [];

    for (const tx of windowTransactions) {
      const txMonth = formatCalendarDate(tx.date).slice(0, 7);
      const amount = decimalToNumber(tx.amount);

      if (monthlySpend.has(txMonth)) {
        monthlySpend.set(txMonth, (monthlySpend.get(txMonth) ?? 0) + amount);
      }

      if (txMonth === targetMonth) {
        monthTransactions.push(tx);
        const existing = breakdownStats.get(tx.categoryId) ?? {
          spent: 0,
          count: 0,
        };
        breakdownStats.set(tx.categoryId, {
          spent: existing.spent + amount,
          count: existing.count + 1,
        });
      }
    }

    const trend: CategoryInsightsTrendPoint[] = trendMonths.map((m) => ({
      month: m,
      label: formatMonthShortLabel(m),
      spent: decimalToNumber(monthlySpend.get(m) ?? 0),
    }));

    const totalSpent = trend[trend.length - 1].spent;
    const prevMonthSpent = trend[trend.length - 2].spent;
    const deltaPercent =
      prevMonthSpent === 0
        ? null
        : decimalToNumber(
            ((totalSpent - prevMonthSpent) / prevMonthSpent) * 100,
          );

    const monthlyLimit =
      rootCategory.monthlyLimit !== null &&
      rootCategory.monthlyLimit !== undefined
        ? decimalToNumber(rootCategory.monthlyLimit)
        : null;
    const percentUsed =
      rootCategory.type === 'EXPENSE' &&
      monthlyLimit !== null &&
      monthlyLimit > 0
        ? decimalToNumber((totalSpent / monthlyLimit) * 100)
        : null;
    const remaining =
      rootCategory.type === 'EXPENSE' && monthlyLimit !== null
        ? decimalToNumber(monthlyLimit - totalSpent)
        : null;

    const breakdown: CategoryInsightsBreakdownItem[] = [];

    const directStats = breakdownStats.get(rootCategory.id);
    const directSpent = decimalToNumber(directStats?.spent ?? 0);
    if (directSpent > 0) {
      breakdown.push({
        categoryId: rootCategory.id,
        name: rootCategory.name,
        color: rootCategory.color,
        icon: rootCategory.icon,
        isDirectParent: true,
        spent: directSpent,
        sharePercent:
          totalSpent > 0
            ? decimalToNumber((directSpent / totalSpent) * 100)
            : 0,
        transactionCount: directStats?.count ?? 0,
      });
    }

    for (const child of children) {
      const childStats = breakdownStats.get(child.id);
      const childSpent = decimalToNumber(childStats?.spent ?? 0);
      if (!child.deletedAt || childSpent > 0) {
        breakdown.push({
          categoryId: child.id,
          name: child.name,
          color: child.color,
          icon: child.icon,
          isDirectParent: false,
          spent: childSpent,
          sharePercent:
            totalSpent > 0
              ? decimalToNumber((childSpent / totalSpent) * 100)
              : 0,
          transactionCount: childStats?.count ?? 0,
        });
      }
    }

    breakdown.sort((a, b) => {
      if (b.spent !== a.spent) {
        return b.spent - a.spent;
      }
      return a.name.localeCompare(b.name);
    });

    return {
      category: {
        id: rootCategory.id,
        name: rootCategory.name,
        type: rootCategory.type,
        color: rootCategory.color,
        icon: rootCategory.icon,
        monthlyLimit,
      },
      month: targetMonth,
      totalSpent,
      prevMonthSpent,
      deltaPercent,
      monthlyLimit,
      percentUsed,
      remaining,
      trend,
      breakdown,
      transactions: monthTransactions.map((tx) =>
        this.serializeTransaction(tx),
      ),
    };
  }

  async getSuggestions(
    userId: string,
    type: TransactionType,
    localToday: string,
  ): Promise<TransactionSuggestion[]> {
    const endDate = parseCalendarDate(localToday);
    const startDate = new Date(endDate.getTime());
    startDate.setUTCDate(startDate.getUTCDate() - 90);

    const recentManualTransactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        type,
        deletedAt: null,
        recurringRuleId: null,
        category: {
          deletedAt: null,
        },
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    const grouped = new Map<
      string,
      TransactionSuggestion & {
        latestDateMs: number;
        latestCreatedAtMs: number;
      }
    >();

    for (const tx of recentManualTransactions) {
      const category = this.serializeCategorySummary(tx.category);
      if (!category) {
        continue;
      }

      const trimmedName = tx.name.trim();
      const key = `${trimmedName.toLowerCase()}::${tx.categoryId}`;
      const txDateMs = tx.date.getTime();
      const txCreatedAtMs = tx.createdAt.getTime();
      const existing = grouped.get(key);

      if (!existing) {
        grouped.set(key, {
          name: trimmedName,
          amount: decimalToNumber(tx.amount),
          categoryId: tx.categoryId,
          category,
          count: 1,
          latestDateMs: txDateMs,
          latestCreatedAtMs: txCreatedAtMs,
        });
      } else {
        existing.count += 1;
        if (
          txDateMs > existing.latestDateMs ||
          (txDateMs === existing.latestDateMs &&
            txCreatedAtMs > existing.latestCreatedAtMs)
        ) {
          existing.name = trimmedName;
          existing.amount = decimalToNumber(tx.amount);
          existing.category = category;
          existing.latestDateMs = txDateMs;
          existing.latestCreatedAtMs = txCreatedAtMs;
        }
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => {
        if (b.count !== a.count) {
          return b.count - a.count;
        }
        if (b.latestDateMs !== a.latestDateMs) {
          return b.latestDateMs - a.latestDateMs;
        }
        return b.latestCreatedAtMs - a.latestCreatedAtMs;
      })
      .slice(0, 6)
      .map(({ name, amount, categoryId, category, count }) => ({
        name,
        amount,
        categoryId,
        category,
        count,
      }));
  }

  async exportCsv(
    userId: string,
    query: ExportTransactionsQueryDto = {},
    localToday?: string,
  ): Promise<string> {
    const where = await this.buildWhereClause(userId, query);
    if (localToday) {
      await this.recurringService.materializeDue(userId, localToday);
    }

    const transactions = await this.prisma.transaction.findMany({
      where,
      include: {
        category: {
          select: {
            name: true,
          },
        },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    const lines = [CSV_EXPORT_HEADER];
    for (const tx of transactions) {
      const row = [
        formatCalendarDate(tx.date),
        tx.type,
        tx.name,
        tx.category?.name ?? '',
        decimalToNumber(tx.amount).toFixed(2),
        tx.note ?? '',
      ].map(escapeCsvField);
      lines.push(row.join(','));
    }

    return `${lines.join('\n')}\n`;
  }

  async importCsv(userId: string, csvText: string): Promise<CsvImportResult> {
    if (!csvText || !csvText.trim()) {
      throw new BadRequestException('CSV content cannot be empty');
    }

    let parsedRecords: ParsedCsvRecordWithInfo[];
    try {
      parsedRecords = parse<ParsedCsvRecordWithInfo>(csvText, {
        columns: (header: string[]) =>
          header.map((column) => column.trim().toLowerCase()),
        skip_empty_lines: true,
        trim: true,
        bom: true,
        relax_column_count: true,
        info: true,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to parse CSV content';
      throw new BadRequestException(`Invalid CSV format: ${message}`);
    }

    const skippedRows: CsvImportSkippedRow[] = [];
    const categoryCache = new Map<string, CategoryResponse>();
    let categoriesCreated = 0;
    const rowsToInsert: Prisma.TransactionCreateManyInput[] = [];

    for (let i = 0; i < parsedRecords.length; i++) {
      const entry = parsedRecords[i];
      const rowNumber = entry.info?.lines ?? i + 2;
      const record = entry.record;

      const rawDate = (record.date ?? '').trim();
      const rawType = (record.type ?? '').trim().toUpperCase();
      const rawName = (record.name ?? '').trim();
      const rawAmount = (record.amount ?? '').trim();
      const rawCategory = (record.category ?? '').trim();
      const rawNote = (record.note ?? '').trim();

      const reasons: string[] = [];

      if (!isValidCalendarDate(rawDate)) {
        reasons.push('Invalid date (expected YYYY-MM-DD)');
      }

      if (rawType !== 'INCOME' && rawType !== 'EXPENSE') {
        reasons.push('Invalid type (expected INCOME or EXPENSE)');
      }

      if (!rawName) {
        reasons.push('Name is required');
      } else if (rawName.length > 100) {
        reasons.push('Name exceeds 100 characters');
      }

      const parsedAmount = Number(rawAmount);
      const normalizedAmount =
        rawAmount.length > 0 && Number.isFinite(parsedAmount)
          ? decimalToNumber(parsedAmount)
          : NaN;
      if (
        !Number.isFinite(normalizedAmount) ||
        normalizedAmount <= 0 ||
        normalizedAmount > MAX_TRANSACTION_AMOUNT
      ) {
        reasons.push('Amount must be a positive number');
      }

      if (!rawCategory) {
        reasons.push('Category is required');
      } else if (rawCategory.length > 50) {
        reasons.push('Category exceeds 50 characters');
      }

      if (rawNote.length > 500) {
        reasons.push('Note exceeds 500 characters');
      }

      if (reasons.length > 0) {
        skippedRows.push({
          row: rowNumber,
          reason: reasons.join('; '),
        });
        continue;
      }

      const txType = rawType as TransactionType;
      const cacheKey = `${txType}:${rawCategory.toLowerCase()}`;
      let category = categoryCache.get(cacheKey);
      if (!category) {
        const resolved = await this.categoryService.findOrCreateByName(
          userId,
          rawCategory,
          txType,
        );
        category = resolved.category;
        categoryCache.set(cacheKey, category);
        if (resolved.created) {
          categoriesCreated++;
        }
      }

      rowsToInsert.push({
        userId,
        type: txType,
        name: rawName,
        note: rawNote.length > 0 ? rawNote : null,
        amount: normalizedAmount,
        date: parseCalendarDate(rawDate),
        categoryId: category.id,
      });
    }

    let importedCount = 0;
    if (rowsToInsert.length > 0) {
      const result = await this.prisma.transaction.createMany({
        data: rowsToInsert,
      });
      importedCount = result.count;
    }

    return {
      importedCount,
      categoriesCreated,
      skippedRows,
    };
  }
}
