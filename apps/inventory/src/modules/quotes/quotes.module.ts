import { Module } from '@nestjs/common';
import { PgInventoryUnitOfWorkAdapter } from '../../adapters/outbound/persistence/pg-inventory-uow.adapter';
import { TypeOrmQuoteRepositoryAdapter } from '../../adapters/outbound/persistence/typeorm-quote-repository.adapter';
import {
  QUOTE_REPOSITORY_PORT,
  type QuoteRepositoryPort,
} from '../../application/ports/quote-repository.port';
import {
  INVENTORY_UNIT_OF_WORK,
  type InventoryUnitOfWorkPort,
} from '../../application/ports/unit-of-work.port';
import { CreateQuoteUseCase, GetQuoteUseCase } from '../../application/use-cases/quote.use-case';
import { CatalogPersistenceModule } from '../catalog/catalog-persistence.module';
import { QuotesService } from './quotes.service';

@Module({
  imports: [CatalogPersistenceModule],
  providers: [
    PgInventoryUnitOfWorkAdapter,
    { provide: INVENTORY_UNIT_OF_WORK, useExisting: PgInventoryUnitOfWorkAdapter },
    TypeOrmQuoteRepositoryAdapter,
    { provide: QUOTE_REPOSITORY_PORT, useExisting: TypeOrmQuoteRepositoryAdapter },
    {
      provide: CreateQuoteUseCase,
      inject: [QUOTE_REPOSITORY_PORT, INVENTORY_UNIT_OF_WORK],
      useFactory: (quotes: QuoteRepositoryPort, uow: InventoryUnitOfWorkPort) =>
        new CreateQuoteUseCase(quotes, uow),
    },
    {
      provide: GetQuoteUseCase,
      inject: [QUOTE_REPOSITORY_PORT, INVENTORY_UNIT_OF_WORK],
      useFactory: (quotes: QuoteRepositoryPort, uow: InventoryUnitOfWorkPort) =>
        new GetQuoteUseCase(quotes, uow),
    },
    QuotesService,
  ],
  exports: [QuotesService, CreateQuoteUseCase, GetQuoteUseCase],
})
export class QuotesModule {}
