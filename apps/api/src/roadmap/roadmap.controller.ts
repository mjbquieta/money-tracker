import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import {
  OptionalAuthUser,
  OptionalTwoFactorAuthGuard,
} from '../auth/optional-two-factor-auth.guard';
import { TwoFactorAuthGuard } from '../auth/two-factor-auth.guard';
import { AdminGuard } from './admin.guard';
import {
  CreateFeatureRequestDto,
  RoadmapQueryDto,
  UpdateFeatureRequestDto,
} from './roadmap.dto';
import { RoadmapService, RoadmapUser } from './roadmap.service';

@ApiTags('Roadmap')
@Controller('api/v1/roadmap')
export class RoadmapController {
  constructor(private readonly roadmapService: RoadmapService) {}

  @Get()
  @UseGuards(OptionalTwoFactorAuthGuard)
  findAll(
    @CurrentUser() user: OptionalAuthUser | null | undefined,
    @Query() query: RoadmapQueryDto,
  ) {
    return this.roadmapService.findAll(user, query);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(TwoFactorAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  create(
    @CurrentUser() user: RoadmapUser,
    @Body() dto: CreateFeatureRequestDto,
  ) {
    return this.roadmapService.create(user, dto);
  }

  @Post(':id/vote')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(TwoFactorAuthGuard)
  toggleVote(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.roadmapService.toggleVote(userId, id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(TwoFactorAuthGuard, AdminGuard)
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateFeatureRequestDto,
  ) {
    return this.roadmapService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(TwoFactorAuthGuard)
  remove(@CurrentUser() user: RoadmapUser, @Param('id') id: string) {
    return this.roadmapService.remove(user, id);
  }
}
