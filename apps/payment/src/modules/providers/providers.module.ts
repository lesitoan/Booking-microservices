import { Module, Global } from '@nestjs/common';
import type { Database } from '../../platform/database';
import { DATABASE } from '../../platform/database';
import { profile } from '../../platform/config';
import { providerSetup, type ProviderSetup } from './sepay-provider';
import { SePayApi } from './sepay-api';
import { Reconciler } from '../reconciliation/reconciliation.worker';
import { Refunds } from '../refunds/refunds.worker';
import { TestProvider } from '../testing/test-provider';
import { PAYMENT_PROVIDER, PAYMENT_PROVIDER_API, type PaymentProviderApi } from './provider.tokens';
@Global()
@Module({
  providers: [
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
  ],
  exports: [PAYMENT_PROVIDER, PAYMENT_PROVIDER_API, Reconciler, Refunds],
})
export class ProvidersModule {}
