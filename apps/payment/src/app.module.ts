import { Module } from '@nestjs/common';
import { profile } from './platform/config';
import { HttpModule, HealthController, SERVICE_RUNTIME } from './platform/nest-http';
import { DatabaseModule } from './modules/database/database.module';
import { ProvidersModule } from './modules/providers/providers.module';
import { AttemptsModule } from './modules/attempts/attempts.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { OperationsModule } from './modules/operations/operations.module';
import { TestingModule } from './modules/testing/testing.module';
import { PaymentRuntime } from './modules/health/runtime.service';
@Module({
  imports: [
    HttpModule,
    DatabaseModule,
    ProvidersModule,
    AttemptsModule,
    WebhooksModule,
    OperationsModule,
    ...(profile() === 'test' && process.env.PAYMENT_ADAPTER === 'test' ? [TestingModule] : []),
  ],
  controllers: [HealthController],
  providers: [PaymentRuntime, { provide: SERVICE_RUNTIME, useExisting: PaymentRuntime }],
})
export class PaymentModule {}
