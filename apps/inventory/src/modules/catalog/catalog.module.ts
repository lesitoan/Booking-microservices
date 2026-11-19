import { Module } from '@nestjs/common';
import { CatalogPersistenceModule } from './catalog-persistence.module';
import { QuotesModule } from '../quotes/quotes.module';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';
import { CatalogAdminController } from './catalog-admin.controller';
@Module({
  imports: [CatalogPersistenceModule, QuotesModule],
  providers: [CatalogService],
  controllers: [CatalogController, CatalogAdminController],
  exports: [CatalogService],
})
export class CatalogModule {}
