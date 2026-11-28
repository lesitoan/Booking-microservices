import type { ReservationRepositoryPort } from '../ports/reservation-repository.port';
import type { InventoryUnitOfWorkPort } from '../ports/unit-of-work.port';

export class ExpireHoldsUseCase {
  constructor(
    private readonly reservations: ReservationRepositoryPort,
    private readonly uow: InventoryUnitOfWorkPort,
  ) {}

  async execute(batchLimit = 30): Promise<void> {
    const roomIds = await this.reservations.findRoomsWithExpiredHolds(batchLimit);
    for (const roomId of roomIds) {
      if (await this.uow.isExpiryPaused(roomId)) continue;
      await this.uow.runInTransaction(async (tx) => {
        await this.reservations.lockRoomContext(tx, roomId);
        await this.reservations.closeExpiredHolds(tx, roomId, await this.uow.now(tx));
      });
    }
  }
}
