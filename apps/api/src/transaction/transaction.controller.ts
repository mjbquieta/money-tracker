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
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import { TwoFactorAuthGuard } from '../auth/two-factor-auth.guard';
import { ClientTimezone } from '../common/decorators/timezone.decorator';
import { resolveLocalToday } from '../common/helpers/date.helper';
import {
  CreateTransactionDto,
  ExportTransactionsQueryDto,
  ImportTransactionsDto,
  SuggestionsQueryDto,
  SummaryQueryDto,
  TransactionQueryDto,
  UpdateTransactionDto,
} from './transaction.dto';
import { TransactionService } from './transaction.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('api/v1/transactions')
@UseGuards(TwoFactorAuthGuard)
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @Get()
  findAll(
    @CurrentUser('id') userId: string,
    @Query() query: TransactionQueryDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.transactionService.findAll(userId, query, localToday);
  }

  @Get('summary')
  getSummary(
    @CurrentUser('id') userId: string,
    @Query() query: SummaryQueryDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.transactionService.getSummary(userId, query.month, localToday);
  }

  @Get('suggestions')
  getSuggestions(
    @CurrentUser('id') userId: string,
    @Query() query: SuggestionsQueryDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.transactionService.getSuggestions(
      userId,
      query.type,
      localToday,
    );
  }

  @Get('category-insights/:categoryId')
  getCategoryInsights(
    @CurrentUser('id') userId: string,
    @Param('categoryId') categoryId: string,
    @Query() query: SummaryQueryDto,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    return this.transactionService.getCategoryInsights(
      userId,
      categoryId,
      query.month,
      localToday,
    );
  }

  @Get('export')
  async exportCsv(
    @CurrentUser('id') userId: string,
    @Query() query: ExportTransactionsQueryDto,
    @Res() res: Response,
    @ClientTimezone() timezone?: string,
  ) {
    const localToday = resolveLocalToday(timezone);
    const csv = await this.transactionService.exportCsv(
      userId,
      query,
      localToday,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="prospera-transactions.csv"',
    );
    res.send(csv);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  importCsv(
    @CurrentUser('id') userId: string,
    @Body() dto: ImportTransactionsDto,
  ) {
    return this.transactionService.importCsv(userId, dto.csvText);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() dto: CreateTransactionDto) {
    return this.transactionService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.transactionService.update(userId, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.transactionService.remove(userId, id);
  }
}
