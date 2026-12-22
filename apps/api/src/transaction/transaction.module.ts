import { Module } from '@nestjs/common';
import { CategoryModule } from '../category/category.module';
import { RecurringModule } from '../recurring/recurring.module';
import { TransactionController } from './transaction.controller';
import { TransactionService } from './transaction.service';

@Module({
  imports: [CategoryModule, RecurringModule],
  controllers: [TransactionController],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class TransactionModule {}
