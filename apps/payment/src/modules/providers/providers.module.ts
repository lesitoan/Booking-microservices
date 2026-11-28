import { Global, Module } from '@nestjs/common';
import { OutboxPaymentAdapter } from '../../adapters/outbound/messaging/outbox-payment.adapter';
import { PgPaymentCommandRepositoryAdapter } from '../../adapters/outbound/persistence/pg-payment-command.repository';
import { PgPaymentUnitOfWorkAdapter } from '../../adapters/outbound/persistence/pg-payment-uow.adapter';
import { normalizeSePayWebhookPayload } from '../../adapters/outbound/providers/payment-gateway.adapters';
import {
  PAYMENT_COMMAND_REPOSITORY_PORT,
  PAYMENT_OUTBOX_PORT,
  PAYMENT_WEBHOOK_DECODER_PORT,
  type PaymentCommandRepositoryPort,
  type PaymentOutboxPort,
  type WebhookDecoderPort,
} from '../../application/ports/payment-command.port';
import {
  type PaymentGatewayPort,
  type PaymentProviderApiPort,
} from '../../application/ports/payment-provider.port';
import {
  PAYMENT_UNIT_OF_WORK,
  type PaymentUnitOfWorkPort,
} from '../../application/ports/unit-of-work.port';
import { HandlePaymentCommandUseCase } from '../../application/use-cases/handle-payment-command.use-case';
import { ManagePaymentOperationsUseCase } from '../../application/use-cases/manage-payment-operations.use-case';
import { ProcessWebhookUseCase } from '../../application/use-cases/process-webhook.use-case';
import { DATABASE, type Database } from '../../platform/database';
import { Reconciler } from '../reconciliation/reconciliation.worker';
import { Refunds } from '../refunds/refunds.worker';
import { TestProvider } from '../testing/test-provider';
import { PAYMENT_PROVIDER, PAYMENT_PROVIDER_API } from './provider.tokens';
import { SePayApi } from './sepay-api';
import { providerSetup } from './sepay-provider';

@Global()
@Module({
  providers: [
    PgPaymentUnitOfWorkAdapter,
    { provide: PAYMENT_UNIT_OF_WORK, useExisting: PgPaymentUnitOfWorkAdapter },
    PgPaymentCommandRepositoryAdapter,
    { provide: PAYMENT_COMMAND_REPOSITORY_PORT, useExisting: PgPaymentCommandRepositoryAdapter },
    OutboxPaymentAdapter,
    { provide: PAYMENT_OUTBOX_PORT, useExisting: OutboxPaymentAdapter },
    { provide: PAYMENT_WEBHOOK_DECODER_PORT, useValue: normalizeSePayWebhookPayload },
    { provide: PAYMENT_PROVIDER, useFactory: providerSetup },
    {
      provide: PAYMENT_PROVIDER_API,
      inject: [DATABASE, PAYMENT_PROVIDER],
      useFactory: (pool: Database, provider: PaymentGatewayPort): PaymentProviderApiPort | null =>
        provider.mode === 'sandbox'
          ? new SePayApi(provider)
          : provider.mode === 'test'
            ? new TestProvider(pool)
            : null,
    },
    {
      provide: HandlePaymentCommandUseCase,
      inject: [
        PAYMENT_COMMAND_REPOSITORY_PORT,
        PAYMENT_OUTBOX_PORT,
        PAYMENT_PROVIDER,
        PAYMENT_UNIT_OF_WORK,
      ],
      useFactory: (
        repository: PaymentCommandRepositoryPort,
        outbox: PaymentOutboxPort,
        gateway: PaymentGatewayPort,
        uow: PaymentUnitOfWorkPort,
      ) => new HandlePaymentCommandUseCase(repository, outbox, gateway, uow),
    },
    {
      provide: ManagePaymentOperationsUseCase,
      inject: [PAYMENT_COMMAND_REPOSITORY_PORT, PAYMENT_PROVIDER_API, PAYMENT_UNIT_OF_WORK],
      useFactory: (
        repository: PaymentCommandRepositoryPort,
        providerApi: PaymentProviderApiPort | null,
        uow: PaymentUnitOfWorkPort,
      ) => new ManagePaymentOperationsUseCase(repository, providerApi, uow),
    },
    {
      provide: ProcessWebhookUseCase,
      inject: [
        PAYMENT_PROVIDER,
        PAYMENT_WEBHOOK_DECODER_PORT,
        PAYMENT_COMMAND_REPOSITORY_PORT,
        PAYMENT_UNIT_OF_WORK,
      ],
      useFactory: (
        gateway: PaymentGatewayPort,
        decoder: WebhookDecoderPort,
        repository: PaymentCommandRepositoryPort,
        uow: PaymentUnitOfWorkPort,
      ) => new ProcessWebhookUseCase(gateway, decoder, repository, uow),
    },
    {
      provide: Reconciler,
      inject: [DATABASE, PAYMENT_PROVIDER, PAYMENT_PROVIDER_API],
      useFactory: (
        pool: Database,
        provider: PaymentGatewayPort,
        api: PaymentProviderApiPort | null,
      ) => (api ? new Reconciler(pool, provider, api) : null),
    },
    {
      provide: Refunds,
      inject: [DATABASE, PAYMENT_PROVIDER_API],
      useFactory: (pool: Database, api: PaymentProviderApiPort | null) =>
        api ? new Refunds(pool, api) : null,
    },
  ],
  exports: [
    PAYMENT_PROVIDER,
    PAYMENT_PROVIDER_API,
    PAYMENT_UNIT_OF_WORK,
    PAYMENT_COMMAND_REPOSITORY_PORT,
    PAYMENT_OUTBOX_PORT,
    HandlePaymentCommandUseCase,
    ManagePaymentOperationsUseCase,
    ProcessWebhookUseCase,
    Reconciler,
    Refunds,
  ],
})
export class ProvidersModule {}
