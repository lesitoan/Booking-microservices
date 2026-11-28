import { Module } from '@nestjs/common';
import { OutboxInventoryAdapter } from '../../adapters/outbound/messaging/outbox-inventory.adapter';
import { PgInventoryUnitOfWorkAdapter } from '../../adapters/outbound/persistence/pg-inventory-uow.adapter';
import { PgReservationRepositoryAdapter } from '../../adapters/outbound/persistence/pg-reservation-repository.adapter';
import {
  INVENTORY_OUTBOX_PORT,
  type InventoryOutboxPort,
} from '../../application/ports/inventory-outbox.port';
import {
  RESERVATION_REPOSITORY_PORT,
  type ReservationRepositoryPort,
} from '../../application/ports/reservation-repository.port';
import {
  INVENTORY_UNIT_OF_WORK,
  type InventoryUnitOfWorkPort,
} from '../../application/ports/unit-of-work.port';
import { ExpireHoldsUseCase } from '../../application/use-cases/expire-holds.use-case';
import { HandleReservationCommandUseCase } from '../../application/use-cases/handle-reservation-command.use-case';
import { ReservationsService } from './reservations.service';

@Module({
  controllers: [],
  providers: [
    PgInventoryUnitOfWorkAdapter,
    { provide: INVENTORY_UNIT_OF_WORK, useExisting: PgInventoryUnitOfWorkAdapter },
    PgReservationRepositoryAdapter,
    { provide: RESERVATION_REPOSITORY_PORT, useExisting: PgReservationRepositoryAdapter },
    OutboxInventoryAdapter,
    { provide: INVENTORY_OUTBOX_PORT, useExisting: OutboxInventoryAdapter },
    {
      provide: HandleReservationCommandUseCase,
      inject: [RESERVATION_REPOSITORY_PORT, INVENTORY_OUTBOX_PORT, INVENTORY_UNIT_OF_WORK],
      useFactory: (
        reservations: ReservationRepositoryPort,
        outbox: InventoryOutboxPort,
        uow: InventoryUnitOfWorkPort,
      ) => new HandleReservationCommandUseCase(reservations, outbox, uow),
    },
    {
      provide: ExpireHoldsUseCase,
      inject: [RESERVATION_REPOSITORY_PORT, INVENTORY_UNIT_OF_WORK],
      useFactory: (reservations: ReservationRepositoryPort, uow: InventoryUnitOfWorkPort) =>
        new ExpireHoldsUseCase(reservations, uow),
    },
    ReservationsService,
  ],
  exports: [ReservationsService, HandleReservationCommandUseCase, ExpireHoldsUseCase],
})
export class ReservationsModule {}
