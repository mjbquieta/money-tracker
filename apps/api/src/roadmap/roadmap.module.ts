import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminGuard } from './admin.guard';
import { OptionalTwoFactorAuthGuard } from '../auth/optional-two-factor-auth.guard';
import { RoadmapController } from './roadmap.controller';
import { RoadmapService } from './roadmap.service';

@Module({
  imports: [PrismaModule, ConfigModule],
  controllers: [RoadmapController],
  providers: [RoadmapService, AdminGuard, OptionalTwoFactorAuthGuard],
  exports: [RoadmapService],
})
export class RoadmapModule {}
