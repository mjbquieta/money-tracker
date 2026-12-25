import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  RecurrenceFrequency,
  RecurringRule,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  advanceRecurrenceDate,
  decimalToNumber,
  formatCalendarDate,
  parseCalendarDate,
} from '../common/helpers/date.helper';
import {
  CreateRecurringRuleDto,
  UpdateRecurringRuleDto,
} from './recurring.dto';

const MAX_OCCURRENCES_PER_PASS = 100;

const MONTHLY_MULTIPLIERS: Record<RecurrenceFrequency, number> = {
  DAILY: 30,
  WEEKLY: 52 / 12,
  BIWEEKLY: 26 / 12,
  MONTHLY: 1,
  YEARLY: 1 / 12,
};

const CATEGORY_SUMMARY_SELECT = {
  id: true,
  name: true,
  type: true,
  color: true,
  icon: true,
  parentId: true,
  parent: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

export interface RecurringRuleCategorySummary {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  parentId: string | null;
  parent?: { id: string; name: string } | null;
}

export interface RecurringRuleResponse {
  id: string;
  userId: string;
  type: TransactionType;
  name: string;
  note: string | null;
  amount: number;
  categoryId: string;
  category?: RecurringRuleCategorySummary;
  frequency: RecurrenceFrequency;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  lastRunDate: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecurringRuleListResponse {
  items: RecurringRuleResponse[];
  monthlyIncomeTotal: number;
  monthlyExpenseTotal: number;
}

type RecurringRuleWithOptionalCategory = RecurringRule & {
  category?: RecurringRuleCategorySummary | null;
};

@Injectable()
export class RecurringService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeRule(
    rule: RecurringRuleWithOptionalCategory,
  ): RecurringRuleResponse {
    return {
      id: rule.id,
      userId: rule.userId,
      type: rule.type,
      name: rule.name,
      note: rule.note ?? null,
      amount: decimalToNumber(rule.amount),
      categoryId: rule.categoryId,
      ...(rule.category
        ? {
            category: {
              id: rule.category.id,
              name: rule.category.name,
              type: rule.category.type,
              color: rule.category.color,
              icon: rule.category.icon,
              parentId: rule.category.parentId ?? null,
              parent: rule.category.parent
                ? {
                    id: rule.category.parent.id,
                    name: rule.category.parent.name,
                  }
                : null,
            },
          }
        : {}),
      frequency: rule.frequency,
      startDate: formatCalendarDate(rule.startDate),
      endDate: rule.endDate ? formatCalendarDate(rule.endDate) : null,
      nextRunDate: formatCalendarDate(rule.nextRunDate),
      lastRunDate: rule.lastRunDate
        ? formatCalendarDate(rule.lastRunDate)
        : null,
      isActive: rule.isActive,
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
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
        `Category type (${category.type}) does not match recurring rule type (${type})`,
      );
    }
  }

  async materializeDue(
    userId: string,
    localToday: string,
  ): Promise<{ createdCount: number }> {
    const localTodayDate = parseCalendarDate(localToday);

    const dueRules = await this.prisma.recurringRule.findMany({
      where: {
        userId,
        isActive: true,
        deletedAt: null,
        nextRunDate: { lte: localTodayDate },
      },
      orderBy: { nextRunDate: 'asc' },
    });

    if (dueRules.length === 0) {
      return { createdCount: 0 };
    }

    let createdCount = 0;

    for (const rule of dueRules) {
      const anchorDateStr = formatCalendarDate(rule.startDate);
      const endDateStr = rule.endDate ? formatCalendarDate(rule.endDate) : null;
      let currentStr = formatCalendarDate(rule.nextRunDate);

      if (endDateStr !== null && currentStr > endDateStr) {
        await this.prisma.recurringRule.update({
          where: { id: rule.id },
          data: { isActive: false },
        });
        continue;
      }

      const cutoffStr =
        endDateStr !== null && endDateStr < localToday
          ? endDateStr
          : localToday;

      const occurrences: string[] = [];
      while (
        currentStr <= cutoffStr &&
        occurrences.length < MAX_OCCURRENCES_PER_PASS
      ) {
        occurrences.push(currentStr);
        currentStr = advanceRecurrenceDate(
          currentStr,
          anchorDateStr,
          rule.frequency,
        );
      }

      if (occurrences.length === 0) {
        continue;
      }

      const lastOccurrenceStr = occurrences[occurrences.length - 1];
      const shouldDeactivate = endDateStr !== null && currentStr > endDateStr;
      const amount = decimalToNumber(rule.amount);

      const inserted = await this.prisma.$transaction(async (tx) => {
        const result = await tx.transaction.createMany({
          data: occurrences.map((occStr) => {
            const occDate = parseCalendarDate(occStr);
            return {
              userId: rule.userId,
              type: rule.type,
              name: rule.name,
              note: rule.note,
              amount,
              date: occDate,
              categoryId: rule.categoryId,
              recurringRuleId: rule.id,
              occurrenceDate: occDate,
            };
          }),
          skipDuplicates: true,
        });

        await tx.recurringRule.update({
          where: { id: rule.id },
          data: {
            lastRunDate: parseCalendarDate(lastOccurrenceStr),
            nextRunDate: parseCalendarDate(currentStr),
            ...(shouldDeactivate ? { isActive: false } : {}),
          },
        });

        return result.count;
      });

      createdCount += inserted;
    }

    return { createdCount };
  }

  async findAll(
    userId: string,
    localToday: string,
  ): Promise<RecurringRuleListResponse> {
    await this.materializeDue(userId, localToday);

    const rules = await this.prisma.recurringRule.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
      orderBy: [{ isActive: 'desc' }, { nextRunDate: 'asc' }, { name: 'asc' }],
    });

    let rawIncomeTotal = 0;
    let rawExpenseTotal = 0;

    for (const rule of rules) {
      if (!rule.isActive) {
        continue;
      }
      const monthlyEquivalent =
        decimalToNumber(rule.amount) * MONTHLY_MULTIPLIERS[rule.frequency];
      if (rule.type === 'INCOME') {
        rawIncomeTotal += monthlyEquivalent;
      } else {
        rawExpenseTotal += monthlyEquivalent;
      }
    }

    return {
      items: rules.map((rule) => this.serializeRule(rule)),
      monthlyIncomeTotal: decimalToNumber(rawIncomeTotal),
      monthlyExpenseTotal: decimalToNumber(rawExpenseTotal),
    };
  }

  async create(
    userId: string,
    dto: CreateRecurringRuleDto,
    localToday: string,
  ): Promise<RecurringRuleResponse> {
    const trimmedName = dto.name.trim();
    if (!trimmedName) {
      throw new BadRequestException('Recurring rule name cannot be empty');
    }

    await this.validateCategoryMatch(userId, dto.categoryId, dto.type);

    if (
      dto.endDate !== undefined &&
      dto.endDate !== null &&
      dto.endDate < dto.startDate
    ) {
      throw new BadRequestException('endDate cannot be earlier than startDate');
    }

    const startDate = parseCalendarDate(dto.startDate);
    const endDate =
      dto.endDate !== undefined && dto.endDate !== null
        ? parseCalendarDate(dto.endDate)
        : null;

    const created = await this.prisma.recurringRule.create({
      data: {
        userId,
        type: dto.type,
        name: trimmedName,
        note: dto.note ?? null,
        amount: dto.amount,
        categoryId: dto.categoryId,
        frequency: dto.frequency,
        startDate,
        endDate,
        nextRunDate: startDate,
        lastRunDate: null,
        isActive: true,
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
    });

    if (dto.startDate <= localToday) {
      await this.materializeDue(userId, localToday);
      const refreshed = await this.prisma.recurringRule.findFirst({
        where: {
          id: created.id,
          userId,
          deletedAt: null,
        },
        include: {
          category: {
            select: CATEGORY_SUMMARY_SELECT,
          },
        },
      });
      return this.serializeRule(refreshed ?? created);
    }

    return this.serializeRule(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateRecurringRuleDto,
    localToday: string,
  ): Promise<RecurringRuleResponse> {
    const existing = await this.prisma.recurringRule.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException('Recurring rule not found');
    }

    let trimmedName: string | undefined;
    if (dto.name !== undefined) {
      trimmedName = dto.name.trim();
      if (!trimmedName) {
        throw new BadRequestException('Recurring rule name cannot be empty');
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

    const effectiveStartDateStr =
      dto.startDate ?? formatCalendarDate(existing.startDate);
    const effectiveEndDateStr =
      dto.endDate !== undefined
        ? dto.endDate
        : existing.endDate
          ? formatCalendarDate(existing.endDate)
          : null;

    if (
      effectiveEndDateStr !== null &&
      effectiveEndDateStr < effectiveStartDateStr
    ) {
      throw new BadRequestException('endDate cannot be earlier than startDate');
    }

    const effectiveFrequency = dto.frequency ?? existing.frequency;
    const isResuming = !existing.isActive && dto.isActive === true;

    let nextRunDateUpdate: Date | undefined;
    let effectiveNextRunStr = formatCalendarDate(existing.nextRunDate);
    if (isResuming) {
      let nextRunStr =
        dto.startDate !== undefined && !existing.lastRunDate
          ? dto.startDate
          : formatCalendarDate(existing.nextRunDate);

      while (nextRunStr < localToday) {
        nextRunStr = advanceRecurrenceDate(
          nextRunStr,
          effectiveStartDateStr,
          effectiveFrequency,
        );
      }

      if (effectiveEndDateStr !== null && nextRunStr > effectiveEndDateStr) {
        throw new BadRequestException(
          'Cannot resume a recurring rule whose endDate has already passed',
        );
      }

      effectiveNextRunStr = nextRunStr;
      nextRunDateUpdate = parseCalendarDate(nextRunStr);
    } else if (dto.startDate !== undefined && !existing.lastRunDate) {
      effectiveNextRunStr = dto.startDate;
      nextRunDateUpdate = parseCalendarDate(dto.startDate);
    }

    const willBeActive = dto.isActive ?? existing.isActive;
    const shouldAutoDeactivate =
      willBeActive &&
      effectiveEndDateStr !== null &&
      effectiveNextRunStr > effectiveEndDateStr;
    const isActiveUpdate = shouldAutoDeactivate ? false : dto.isActive;

    const updated = await this.prisma.recurringRule.update({
      where: { id },
      data: {
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(trimmedName !== undefined ? { name: trimmedName } : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
        ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        ...(dto.startDate !== undefined
          ? { startDate: parseCalendarDate(dto.startDate) }
          : {}),
        ...(dto.endDate !== undefined
          ? {
              endDate:
                dto.endDate !== null ? parseCalendarDate(dto.endDate) : null,
            }
          : {}),
        ...(isActiveUpdate !== undefined ? { isActive: isActiveUpdate } : {}),
        ...(nextRunDateUpdate !== undefined
          ? { nextRunDate: nextRunDateUpdate }
          : {}),
      },
      include: {
        category: {
          select: CATEGORY_SUMMARY_SELECT,
        },
      },
    });

    return this.serializeRule(updated);
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.recurringRule.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw new NotFoundException('Recurring rule not found');
    }

    await this.prisma.recurringRule.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    return { deleted: true };
  }
}
