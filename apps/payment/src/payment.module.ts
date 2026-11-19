import type { Database } from '../../../packages/technical/database';
import { PaymentRuntime } from './bootstrap/payment-runtime.service';
import { Module } from '@nestjs/common';
import { DATABASE } from '../../../packages/technical/database';
import { PaymentDatabase } from './data/payment-database';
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
import { PaymentReader } from './data/payment-reader';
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
  imports: [HttpModule],
  controllers: [
    PaymentController,
    PaymentAdminController,
    PaymentOperationsController,
    HealthController,
    ...testControllers,
  ],
  providers: [
    PaymentDatabase,
    { provide: DATABASE, useExisting: PaymentDatabase },
    PaymentService,
    PaymentOperationsService,
    PaymentQueries,
    PaymentReader,
    PaymentRuntime,
    ...(testControllers.length ? [TestPaymentsService, TestPaymentGuard] : []),
    { provide: PAYMENT_PROVIDER, useFactory: providerSetup },
    {
      provide: PAYMENT_PROVIDER_API,
      inject: [DATABASE, PAYMENT_PROVIDER],
      useFactory: (pool: Database, provider: ProviderSetup): PaymentProviderApi | null =>
        provider.mode === 'sandbox'
          ? new SePayApi(provider)
          : provider.mode === 'test'
            ? new TestProvider(pool)
            : null,
    },
    {
      provide: Reconciler,
      inject: [DATABASE, PAYMENT_PROVIDER, PAYMENT_PROVIDER_API],
      useFactory: (pool: Database, provider: ProviderSetup, api: PaymentProviderApi | null) =>
        api ? new Reconciler(pool, provider, api) : null,
    },
    {
      provide: Refunds,
      inject: [DATABASE, PAYMENT_PROVIDER_API],
      useFactory: (pool: Database, api: PaymentProviderApi | null) =>
        api ? new Refunds(pool, api) : null,
    },
    { provide: SERVICE_RUNTIME, useExisting: PaymentRuntime },
  ],
})
export class PaymentModule {}
