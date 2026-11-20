import { AvailabilityModule } from './modules/availability/availability.module';
import { Module } from '@nestjs/common';
import { HttpModule, HealthController, SERVICE_RUNTIME } from './platform/nest-http';
import { DatabaseModule } from './modules/database/database.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { InternalApiModule } from './modules/internal-api/internal-api.module';
import { InventoryRuntime } from './modules/health/runtime.service';
@Module({
  imports: [HttpModule, DatabaseModule, CatalogModule, AvailabilityModule, ReservationsModule, InternalApiModule],
  controllers: [HealthController],
  providers: [InventoryRuntime, { provide: SERVICE_RUNTIME, useExisting: InventoryRuntime }],
})
export class InventoryModule {}
