import { Module } from '@nestjs/common';
import { ProgressCalculatorService } from './progress-calculator.service';
import { WorkItemsController } from './work-items.controller';
import { WorkItemsService } from './work-items.service';

@Module({
  controllers: [WorkItemsController],
  providers: [ProgressCalculatorService, WorkItemsService],
  exports: [ProgressCalculatorService, WorkItemsService],
})
export class WorkItemsModule {}
