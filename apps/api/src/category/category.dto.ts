import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransactionType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const MAX_MONTHLY_LIMIT = 9999999999.99;

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function parseOptionalNumber({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined || value === '') {
    return value === '' ? undefined : value;
  }
  return typeof value === 'number' ? value : Number(value);
}

export class CategoryQueryDto {
  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;
}

export class CreateCategoryDto {
  @ApiProperty({ example: 'Coffee' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;

  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiPropertyOptional({
    nullable: true,
    example: '11111111-1111-4111-8111-111111111111',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional({
    example: '#F59E0B',
    description:
      'Required for top-level categories; defaults to parent color for subcategories',
  })
  @ValidateIf((o: CreateCategoryDto) => !o.parentId || o.color !== undefined)
  @Transform(trimString)
  @IsString()
  @Matches(HEX_COLOR_REGEX, {
    message: 'color must be a valid 6-digit hex color (e.g. #34D399)',
  })
  color?: string;

  @ApiPropertyOptional({
    example: 'utensils',
    description:
      'Required for top-level categories; defaults to parent icon for subcategories',
  })
  @ValidateIf((o: CreateCategoryDto) => !o.parentId || o.icon !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  icon?: string;

  @ApiPropertyOptional({ nullable: true, example: 500 })
  @IsOptional()
  @Transform(parseOptionalNumber)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_MONTHLY_LIMIT)
  monthlyLimit?: number | null;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Dining Out' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name?: string;

  @ApiPropertyOptional({
    nullable: true,
    example: '11111111-1111-4111-8111-111111111111',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional({ example: '#34D399' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(HEX_COLOR_REGEX, {
    message: 'color must be a valid 6-digit hex color (e.g. #34D399)',
  })
  color?: string;

  @ApiPropertyOptional({ example: 'shopping-bag' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  icon?: string;

  @ApiPropertyOptional({ nullable: true, example: 300 })
  @IsOptional()
  @Transform(parseOptionalNumber)
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_MONTHLY_LIMIT)
  monthlyLimit?: number | null;
}
