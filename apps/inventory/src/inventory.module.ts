import { InventoryRuntime } from './bootstrap/inventory-runtime.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DATABASE } from '../../../packages/technical/database';
import { TypeOrmDatabase, typeOrmOptions } from '../../../packages/technical/typeorm-database';
import { inventoryEntities } from './data/entities';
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
  imports: [HttpModule, TypeOrmModule.forRootAsync({ useFactory: () => ({ ...typeOrmOptions('inventory'), entities: inventoryEntities }) })],
  controllers: [
    CatalogController,
    CatalogAdminController,
    InventoryInternalController,
    HealthController,
  ],
  providers: [
    TypeOrmDatabase,
    { provide: DATABASE, useExisting: TypeOrmDatabase },
    Catalog,
    Reservations,
    CatalogService,
    InventoryRuntime,
    { provide: SERVICE_RUNTIME, useExisting: InventoryRuntime },
  ],
})
export class InventoryModule {}
