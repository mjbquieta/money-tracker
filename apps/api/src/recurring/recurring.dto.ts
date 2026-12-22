import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RecurrenceFrequency, TransactionType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  ValidateIf,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';
import {
  formatCalendarDate,
  parseCalendarDate,
} from '../common/helpers/date.helper';

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DECIMAL_AMOUNT = 9999999999.99;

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

function emptyStringToNull({ value }: { value: unknown }): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  return typeof value === 'string' ? value.trim() : value;
}

function parseNumber({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined || value === '') {
    return value === '' ? undefined : value;
  }
  return typeof value === 'number' ? value : Number(value);
}

export class CreateRecurringRuleDto {
  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({ example: 'Monthly Rent' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ nullable: true, example: 'Apartment lease' })
  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiProperty({ example: 1500 })
  @Transform(parseNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_DECIMAL_AMOUNT)
  amount: number;

  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  categoryId: string;

  @ApiProperty({
    enum: RecurrenceFrequency,
    example: RecurrenceFrequency.MONTHLY,
  })
  @IsEnum(RecurrenceFrequency)
  frequency: RecurrenceFrequency;

  @ApiProperty({ example: '2026-12-01' })
  @Transform(trimString)
  @IsString()
  @IsCalendarDate()
  startDate: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-01' })
  @IsOptional()
  @Transform(emptyStringToNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @IsCalendarDate()
  endDate?: string | null;
}

export class UpdateRecurringRuleDto {
  @ApiPropertyOptional({
    enum: TransactionType,
    example: TransactionType.EXPENSE,
  })
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @ApiPropertyOptional({ example: 'Updated Rent' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true, example: 'Includes parking' })
  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional({ example: 1600 })
  @IsOptional()
  @Transform(parseNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_DECIMAL_AMOUNT)
  amount?: number;

  @ApiPropertyOptional({ example: '11111111-1111-4111-8111-111111111111' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({
    enum: RecurrenceFrequency,
    example: RecurrenceFrequency.MONTHLY,
  })
  @IsOptional()
  @IsEnum(RecurrenceFrequency)
  frequency?: RecurrenceFrequency;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsCalendarDate()
  startDate?: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-01' })
  @IsOptional()
  @Transform(emptyStringToNull)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @IsCalendarDate()
  endDate?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
