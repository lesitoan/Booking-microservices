import { Module } from '@nestjs/common';
import { WorkflowModule } from '../workflow/workflow.module';
import { SagaRepository } from './sagas.repository';
import { SagaOperationsService } from './saga-operations.service';
import { SagaOperationsController } from './saga-operations.controller';
@Module({
  imports: [WorkflowModule],
  controllers: [SagaOperationsController],
  providers: [SagaRepository, SagaOperationsService],
})
export class SagasModule {}
