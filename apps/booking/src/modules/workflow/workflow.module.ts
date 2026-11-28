import { Module } from '@nestjs/common';
import { OutboxCommandAdapter } from '../../adapters/outbound/messaging/outbox-command.adapter';
import { PgUnitOfWorkAdapter } from '../../adapters/outbound/persistence/pg-unit-of-work.adapter';
import { SqlCancellationRepositoryAdapter } from '../../adapters/outbound/persistence/sql-cancellation.repository';
import { SqlRecoveryRepositoryAdapter } from '../../adapters/outbound/persistence/sql-recovery.repository';
import { TypeOrmBookingRepositoryAdapter } from '../../adapters/outbound/persistence/typeorm-booking.repository';
import { TypeOrmSagaRepositoryAdapter } from '../../adapters/outbound/persistence/typeorm-saga.repository';
import {
  BOOKING_REPOSITORY_PORT,
  type BookingRepositoryPort,
} from '../../application/ports/booking-repository.port';
import {
  CANCELLATION_REPOSITORY_PORT,
  type CancellationRepositoryPort,
} from '../../application/ports/cancellation-repository.port';
import {
  COMMAND_OUTBOX_PORT,
  type CommandOutboxPort,
} from '../../application/ports/command-outbox.port';
import { INVENTORY_PORT, type InventoryPort } from '../../application/ports/inventory.port';
import {
  RECOVERY_REPOSITORY_PORT,
  type RecoveryRepositoryPort,
} from '../../application/ports/recovery-repository.port';
import {
  SAGA_REPOSITORY_PORT,
  type SagaRepositoryPort,
} from '../../application/ports/saga-repository.port';
import {
  UNIT_OF_WORK_PORT,
  type UnitOfWorkPort,
} from '../../application/ports/unit-of-work.port';
import { BookingCompensationService } from '../../application/saga/booking-compensation.service';
import { BookingRecoveryService } from '../../application/saga/booking-recovery.service';
import { BookingSagaCoordinator } from '../../application/saga/booking-saga.coordinator';
import { CancelBookingUseCase } from '../../application/use-cases/cancel-booking.use-case';
import { CreateBookingUseCase } from '../../application/use-cases/create-booking.use-case';
import { PayBookingUseCase } from '../../application/use-cases/pay-booking.use-case';
import { QueryBookingsUseCase } from '../../application/use-cases/query-bookings.use-case';
import { StayOperationsUseCase } from '../../application/use-cases/stay-operations.use-case';
import { ParticipantsModule } from '../participants/participants.module';
import { BookingWorkflowService } from './booking-workflow.service';

@Module({
  imports: [ParticipantsModule],
  providers: [
    PgUnitOfWorkAdapter,
    { provide: UNIT_OF_WORK_PORT, useExisting: PgUnitOfWorkAdapter },
    TypeOrmBookingRepositoryAdapter,
    { provide: BOOKING_REPOSITORY_PORT, useExisting: TypeOrmBookingRepositoryAdapter },
    TypeOrmSagaRepositoryAdapter,
    { provide: SAGA_REPOSITORY_PORT, useExisting: TypeOrmSagaRepositoryAdapter },
    SqlCancellationRepositoryAdapter,
    { provide: CANCELLATION_REPOSITORY_PORT, useExisting: SqlCancellationRepositoryAdapter },
    SqlRecoveryRepositoryAdapter,
    { provide: RECOVERY_REPOSITORY_PORT, useExisting: SqlRecoveryRepositoryAdapter },
    OutboxCommandAdapter,
    { provide: COMMAND_OUTBOX_PORT, useExisting: OutboxCommandAdapter },
    {
      provide: BookingCompensationService,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        CANCELLATION_REPOSITORY_PORT,
        RECOVERY_REPOSITORY_PORT,
        COMMAND_OUTBOX_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        cancellations: CancellationRepositoryPort,
        recoveries: RecoveryRepositoryPort,
        outbox: CommandOutboxPort,
      ) => new BookingCompensationService(bookings, sagas, cancellations, recoveries, outbox),
    },
    {
      provide: CreateBookingUseCase,
      inject: [
        INVENTORY_PORT,
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        COMMAND_OUTBOX_PORT,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        inventory: InventoryPort,
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        outbox: CommandOutboxPort,
        uow: UnitOfWorkPort,
      ) => new CreateBookingUseCase(inventory, bookings, sagas, outbox, uow),
    },
    {
      provide: PayBookingUseCase,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        COMMAND_OUTBOX_PORT,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        outbox: CommandOutboxPort,
        uow: UnitOfWorkPort,
      ) => new PayBookingUseCase(bookings, sagas, outbox, uow),
    },
    {
      provide: CancelBookingUseCase,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        BookingCompensationService,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        compensation: BookingCompensationService,
        uow: UnitOfWorkPort,
      ) => new CancelBookingUseCase(bookings, sagas, compensation, uow),
    },
    {
      provide: QueryBookingsUseCase,
      inject: [
        BOOKING_REPOSITORY_PORT,
        RECOVERY_REPOSITORY_PORT,
        CANCELLATION_REPOSITORY_PORT,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        recoveries: RecoveryRepositoryPort,
        cancellations: CancellationRepositoryPort,
        uow: UnitOfWorkPort,
      ) => new QueryBookingsUseCase(bookings, recoveries, cancellations, uow),
    },
    {
      provide: StayOperationsUseCase,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        CANCELLATION_REPOSITORY_PORT,
        BookingCompensationService,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        cancellations: CancellationRepositoryPort,
        compensation: BookingCompensationService,
        uow: UnitOfWorkPort,
      ) => new StayOperationsUseCase(bookings, sagas, cancellations, compensation, uow),
    },
    {
      provide: BookingSagaCoordinator,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        RECOVERY_REPOSITORY_PORT,
        COMMAND_OUTBOX_PORT,
        BookingCompensationService,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        recoveries: RecoveryRepositoryPort,
        outbox: CommandOutboxPort,
        compensation: BookingCompensationService,
        uow: UnitOfWorkPort,
      ) => new BookingSagaCoordinator(bookings, sagas, recoveries, outbox, compensation, uow),
    },
    {
      provide: BookingRecoveryService,
      inject: [
        BOOKING_REPOSITORY_PORT,
        SAGA_REPOSITORY_PORT,
        INVENTORY_PORT,
        COMMAND_OUTBOX_PORT,
        BookingCompensationService,
        UNIT_OF_WORK_PORT,
      ],
      useFactory: (
        bookings: BookingRepositoryPort,
        sagas: SagaRepositoryPort,
        inventory: InventoryPort,
        outbox: CommandOutboxPort,
        compensation: BookingCompensationService,
        uow: UnitOfWorkPort,
      ) => new BookingRecoveryService(bookings, sagas, inventory, outbox, compensation, uow),
    },
    BookingWorkflowService,
  ],
  exports: [
    CreateBookingUseCase,
    PayBookingUseCase,
    CancelBookingUseCase,
    QueryBookingsUseCase,
    StayOperationsUseCase,
    BookingCompensationService,
    BookingSagaCoordinator,
    BookingRecoveryService,
    BookingWorkflowService,
  ],
})
export class WorkflowModule {}
