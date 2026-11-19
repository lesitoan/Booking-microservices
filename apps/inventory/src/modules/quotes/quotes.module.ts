import { Module } from '@nestjs/common';
import { CatalogPersistenceModule } from '../catalog/catalog-persistence.module';
import { QuotesService } from './quotes.service';
@Module({
  imports: [CatalogPersistenceModule],
  providers: [QuotesService],
  exports: [QuotesService],
})
export class QuotesModule {}
