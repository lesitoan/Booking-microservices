import { InventoryRuntime } from './bootstrap/inventory-runtime.service';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../packages/technical/database.module';
import {
  HealthController,
  HttpModule,
  SERVICE_RUNTIME,
} from '../../../packages/technical/nest-http';
import { Catalog } from './data/catalog';
import { Reservations } from './data/reservations';
import { CatalogService } from './application/catalog.service';
import { CatalogController } from './entrypoints/catalog.controller';
import { CatalogAdminController } from './entrypoints/catalog-admin.controller';
import { InventoryInternalController } from './entrypoints/inventory-internal.controller';

@Module({
  imports: [HttpModule, DatabaseModule.forService('inventory')],
  controllers: [
    CatalogController,
    CatalogAdminController,
    InventoryInternalController,
    HealthController,
  ],
  providers: [
    Catalog,
    Reservations,
    CatalogService,
    InventoryRuntime,
    { provide: SERVICE_RUNTIME, useExisting: InventoryRuntime },
  ],
})
export class InventoryModule {}
