import { PaymentRuntime } from './bootstrap/payment-runtime.service';
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { DatabaseModule, DATABASE_POOL } from '../../../packages/technical/database.module';
import {
  HealthController,
  HttpModule,
  SERVICE_RUNTIME,
} from '../../../packages/technical/nest-http';
import { profile } from '../../../packages/technical/config';
import { providerSetup, type ProviderSetup } from './data/provider';
import { Reconciler } from './data/reconcile';
import { Refunds } from './data/refunds';
import { SePayApi } from './data/sepay-api';
import { TestProvider } from './data/test-provider';
import { PaymentQueries } from './data/payment-queries';
import { PaymentService } from './application/payment.service';
import { PaymentOperationsService } from './application/payment-operations.service';
import { TestPaymentsService } from './application/test-payments.service';
import { PaymentController } from './entrypoints/payment.controller';
import { PaymentAdminController } from './entrypoints/payment-admin.controller';
import { PaymentOperationsController } from './entrypoints/payment-operations.controller';
import { TestPaymentController, TestPaymentGuard } from './entrypoints/test-payment.controller';
import { PAYMENT_PROVIDER, PAYMENT_PROVIDER_API, type PaymentProviderApi } from './payment.tokens';

const testControllers =
  profile() === 'test' && process.env.PAYMENT_ADAPTER === 'test' ? [TestPaymentController] : [];

@Module({
  imports: [HttpModule, DatabaseModule.forService('payment')],
  controllers: [
    PaymentController,
    PaymentAdminController,
    PaymentOperationsController,
    HealthController,
    ...testControllers,
  ],
  providers: [
    PaymentService,
    PaymentOperationsService,
    PaymentQueries,
    PaymentRuntime,
    ...(testControllers.length ? [TestPaymentsService, TestPaymentGuard] : []),
    { provide: PAYMENT_PROVIDER, useFactory: providerSetup },
    {
      provide: PAYMENT_PROVIDER_API,
      inject: [DATABASE_POOL, PAYMENT_PROVIDER],
      useFactory: (pool: Pool, provider: ProviderSetup): PaymentProviderApi | null =>
        provider.mode === 'sandbox'
          ? new SePayApi(provider)
          : provider.mode === 'test'
            ? new TestProvider(pool)
            : null,
    },
    {
      provide: Reconciler,
      inject: [DATABASE_POOL, PAYMENT_PROVIDER, PAYMENT_PROVIDER_API],
      useFactory: (pool: Pool, provider: ProviderSetup, api: PaymentProviderApi | null) =>
        api ? new Reconciler(pool, provider, api) : null,
    },
    {
      provide: Refunds,
      inject: [DATABASE_POOL, PAYMENT_PROVIDER_API],
      useFactory: (pool: Pool, api: PaymentProviderApi | null) =>
        api ? new Refunds(pool, api) : null,
    },
    { provide: SERVICE_RUNTIME, useExisting: PaymentRuntime },
  ],
})
export class PaymentModule {}
