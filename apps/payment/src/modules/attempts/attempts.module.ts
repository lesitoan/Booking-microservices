import { Module } from '@nestjs/common';
import { PaymentReader } from './payment-reader.service';
import { PaymentController } from './payment-attempts.controller';
@Module({ controllers: [PaymentController], providers: [PaymentReader] })
export class AttemptsModule {}
