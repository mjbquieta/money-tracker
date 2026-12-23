import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransactionType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';
import {
  formatCalendarDate,
  parseCalendarDate,
} from '../common/helpers/date.helper';

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const MAX_TRANSACTION_AMOUNT = 9999999999.99;

export function isValidCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !CALENDAR_DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = parseCalendarDate(value);
  return (
    !Number.isNaN(parsed.getTime()) && formatCalendarDate(parsed) === value
  );
}

export function IsCalendarDate(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isCalendarDate',
      target: object.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be a valid calendar date in YYYY-MM-DD format`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          return isValidCalendarDate(value);
        },
      },
    });
  };
}

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function emptyStringToUndefined({ value }: { value: unknown }): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }
  return value;
}

function trimNullableString({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  return value;
}

function parseNumber({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined || value === '') {
    return value === '' ? undefined : value;
  }
  return typeof value === 'number' ? value : Number(value);
}

export class CreateTransactionDto {
  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({ example: 'Whole Foods' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ nullable: true, example: 'Weekly groceries' })
  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiProperty({ example: 84.2 })
  @Transform(parseNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_TRANSACTION_AMOUNT)
  amount: number;

  @ApiProperty({ example: '2026-12-18' })
  @Transform(trimString)
  @IsString()
  @Matches(CALENDAR_DATE_REGEX, {
    message: 'date must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  date: string;

  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  categoryId: string;
}

export class UpdateTransactionDto {
  @ApiPropertyOptional({
    enum: TransactionType,
    example: TransactionType.EXPENSE,
  })
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @ApiPropertyOptional({ example: 'Trader Joes' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true, example: 'Snacks' })
  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional({ example: 42.5 })
  @IsOptional()
  @Transform(parseNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_TRANSACTION_AMOUNT)
  amount?: number;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(CALENDAR_DATE_REGEX, {
    message: 'date must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  date?: string;

  @ApiPropertyOptional({ example: '11111111-1111-4111-8111-111111111111' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;
}

export class ExportTransactionsQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Matches(MONTH_REGEX, { message: 'month must be in YYYY-MM format' })
  month?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Matches(CALENDAR_DATE_REGEX, {
    message: 'startDate must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Matches(CALENDAR_DATE_REGEX, {
    message: 'endDate must be in YYYY-MM-DD format',
  })
  @IsCalendarDate()
  endDate?: string;

  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEnum(TransactionType)
  type?: TransactionType;

  @ApiPropertyOptional({ example: '11111111-1111-4111-8111-111111111111' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: 'Whole Foods' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class TransactionQueryDto extends ExportTransactionsQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Transform(parseNumber)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 50, default: 50 })
  @IsOptional()
  @Transform(parseNumber)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Matches(MONTH_REGEX, { message: 'month must be in YYYY-MM format' })
  month?: string;
}

export class SuggestionsQueryDto {
  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;
}

export class ImportTransactionsDto {
  @ApiProperty({
    example:
      'date,type,name,amount,category,note\n2026-12-18,EXPENSE,Coffee,5.50,Food & Dining,Morning latte',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5 * 1024 * 1024)
  csvText: string;
}
