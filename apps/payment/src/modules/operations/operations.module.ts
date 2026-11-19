import { Module } from '@nestjs/common';
import { PaymentQueries } from './payment-queries.repository';
import { PaymentOperationsService } from './payment-operations.service';
import { PaymentAdminController } from './payment-admin.controller';
import { PaymentOperationsController } from './payment-operations.controller';
@Module({
  controllers: [PaymentAdminController, PaymentOperationsController],
  providers: [PaymentQueries, PaymentOperationsService],
  exports: [],
})
export class OperationsModule {}
