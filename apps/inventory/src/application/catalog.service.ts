import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type {
  createRoom,
  roomQuote,
  roomSearch,
  updateRoom,
  updateProperty,
  dateRange,
  updatePrices,
} from '../../../../packages/contracts/inventory';
import { transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { idempotent, type MutationContext } from '../../../../packages/technical/idempotency';
import { adminRangeMaxNights, daysBetween } from '../core/catalog';
import { Catalog, property, room } from '../data/catalog';
import { Reservations } from '../data/reservations';

function validateRange(range: { fromDate: string; toDate: string }): void {
  const length = daysBetween(range.fromDate, range.toDate);
  if (length < 1 || length > adminRangeMaxNights)
    throw new ApiError(422, 'INVALID_STAY', 'Expected a range of 1 to 90 days.');
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly catalog: Catalog,
    private readonly reservations: Reservations,
  ) {}
  property() {
    return property(this.catalog.pool);
  }
  rooms(query: z.infer<typeof roomSearch>) {
    return this.catalog.listRooms(query);
  }
  room(id: string, includeArchived = false) {
    return room(this.catalog.pool, id, includeArchived);
  }
  quote(owner: string, input: z.infer<typeof roomQuote>) {
    return this.catalog.quote(owner, input);
  }
  editProperty(input: z.infer<typeof updateProperty>, version: number) {
    return this.catalog.editProperty(input, version);
  }
  create(input: z.infer<typeof createRoom>, context: MutationContext) {
    return transaction(this.catalog.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'admin.createRoom',
        },
        input,
        async () => ({ status: 201, data: await this.catalog.addRoom(db, input) }),
      ),
    );
  }
  editRoom(id: string, input: z.infer<typeof updateRoom>, version: number) {
    return this.catalog.editRoom(id, input, version);
  }
  archive(id: string, version: number, context: MutationContext) {
    return transaction(this.catalog.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'admin.archiveRoom',
          resource: id,
        },
        { version },
        async () => ({ status: 200, data: await this.catalog.archiveRoom(db, id, version) }),
      ),
    );
  }
  prices(id: string, range: z.infer<typeof dateRange>) {
    validateRange(range);
    return transaction(this.catalog.pool, async (db) => {
      await room(db, id, true, 'FOR SHARE');
      return this.catalog.prices(db, id, range.fromDate, range.toDate);
    });
  }
  changePrices(id: string, input: z.infer<typeof updatePrices>, version: number) {
    validateRange(input);
    return this.catalog.changePrices(id, input.fromDate, input.toDate, version, input.amount);
  }
  clearPrices(id: string, range: z.infer<typeof dateRange>, version: number) {
    validateRange(range);
    return this.catalog.changePrices(id, range.fromDate, range.toDate, version);
  }
  calendar(id: string, range: z.infer<typeof dateRange>) {
    validateRange(range);
    return this.catalog.calendar(id, range.fromDate, range.toDate);
  }
  reservation(id: string) {
    return this.reservations.read(id);
  }
  getQuote(id: string, owner: string) {
    return this.catalog.getQuote(id, owner);
  }
}
