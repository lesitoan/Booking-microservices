import { Module } from '@nestjs/common';
import { TestPaymentsService } from './test-payments.service';
import { TestPaymentController, TestPaymentGuard } from './test-payment.controller';
@Module({
  controllers: [TestPaymentController],
  providers: [TestPaymentsService, TestPaymentGuard],
  exports: [],
})
export class TestingModule {}
