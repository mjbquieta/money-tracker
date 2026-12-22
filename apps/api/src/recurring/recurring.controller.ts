import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { TwoFactorAuthGuard } from '../auth/two-factor-auth.guard';
import { ClientTimezone } from '../common/decorators/timezone.decorator';
import { resolveLocalToday } from '../common/helpers/date.helper';
import {
  CreateRecurringRuleDto,
  UpdateRecurringRuleDto,
} from './recurring.dto';
import { RecurringService } from './recurring.service';

@ApiTags('Recurring')
@ApiBearerAuth()
@Controller('api/v1/recurring')
@UseGuards(TwoFactorAuthGuard)
export class RecurringController {
  constructor(private readonly recurringService: RecurringService) {}

  @Get()
  findAll(
    @CurrentUser('id') userId: string,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.recurringService.findAll(userId, localToday);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateRecurringRuleDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.recurringService.create(userId, dto, localToday);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateRecurringRuleDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.recurringService.update(userId, id, dto, localToday);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.recurringService.remove(userId, id);
  }
}
