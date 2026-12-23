import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeatureRequestArea, FeatureRequestStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const ROADMAP_SORT_OPTIONS = ['votes', 'newest'] as const;
export type RoadmapSortOption = (typeof ROADMAP_SORT_OPTIONS)[number];

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class RoadmapQueryDto {
  @ApiPropertyOptional({ enum: FeatureRequestStatus })
  @IsOptional()
  @IsEnum(FeatureRequestStatus)
  status?: FeatureRequestStatus;

  @ApiPropertyOptional({ enum: FeatureRequestArea })
  @IsOptional()
  @IsEnum(FeatureRequestArea)
  area?: FeatureRequestArea;

  @ApiPropertyOptional({ enum: ROADMAP_SORT_OPTIONS, default: 'votes' })
  @IsOptional()
  @IsIn(ROADMAP_SORT_OPTIONS)
  sort?: RoadmapSortOption;
}

export class CreateFeatureRequestDto {
  @ApiProperty({ example: 'Bank CSV Format Presets' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(120)
  title: string;

  @ApiProperty({
    example:
      'Add one-click presets for common bank CSV export formats so imports map columns automatically.',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(1000)
  description: string;

  @ApiPropertyOptional({
    enum: FeatureRequestArea,
    default: FeatureRequestArea.CORE,
  })
  @IsOptional()
  @IsEnum(FeatureRequestArea)
  area?: FeatureRequestArea;

  @ApiPropertyOptional({
    enum: FeatureRequestStatus,
    description: 'Admin only when set to a status other than REQUESTED',
  })
  @IsOptional()
  @IsEnum(FeatureRequestStatus)
  status?: FeatureRequestStatus;
}

export class UpdateFeatureRequestDto {
  @ApiPropertyOptional({ example: 'Bank CSV Format Presets' })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({
    example:
      'Add one-click presets for common bank CSV export formats so imports map columns automatically.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ enum: FeatureRequestArea })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(FeatureRequestArea)
  area?: FeatureRequestArea;

  @ApiPropertyOptional({ enum: FeatureRequestStatus })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(FeatureRequestStatus)
  status?: FeatureRequestStatus;
}

export interface RoadmapItemResponse {
  id: string;
  title: string;
  description: string;
  status: FeatureRequestStatus;
  area: FeatureRequestArea;
  voteCount: number;
  hasVoted: boolean;
  isAuthor: boolean;
  authorName: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoadmapListResponse {
  isAdmin: boolean;
  items: RoadmapItemResponse[];
}

export interface RoadmapVoteResponse {
  id: string;
  voteCount: number;
  hasVoted: boolean;
}
