import { PropertyProfileEntity } from './entities/property-profile.entity';
export { PropertyProfileEntity } from './entities/property-profile.entity';
import { RoomEntity } from './entities/room.entity';
export { RoomEntity } from './entities/room.entity';
import { DailyPriceEntity } from './entities/daily-price.entity';
export { DailyPriceEntity } from './entities/daily-price.entity';
import { QuoteEntity } from './entities/quote.entity';
export { QuoteEntity } from './entities/quote.entity';
import { ReservationIntentEntity } from './entities/reservation-intent.entity';
export { ReservationIntentEntity } from './entities/reservation-intent.entity';
import { ReservationEntity } from './entities/reservation.entity';
export { ReservationEntity } from './entities/reservation.entity';
import { HttpIdempotencyEntity } from './entities/http-idempotency.entity';
export { HttpIdempotencyEntity } from './entities/http-idempotency.entity';
import { OutboxEntity } from './entities/outbox.entity';
export { OutboxEntity } from './entities/outbox.entity';
import { InboxOperationEntity } from './entities/inbox-operation.entity';
export { InboxOperationEntity } from './entities/inbox-operation.entity';
import { InboxDeliveryEntity } from './entities/inbox-delivery.entity';
export { InboxDeliveryEntity } from './entities/inbox-delivery.entity';
import { TestRuntimeFaultEntity } from './entities/test-runtime-fault.entity';
export { TestRuntimeFaultEntity } from './entities/test-runtime-fault.entity';
export const inventoryEntities = [
  PropertyProfileEntity,
  RoomEntity,
  DailyPriceEntity,
  QuoteEntity,
  ReservationIntentEntity,
  ReservationEntity,
  HttpIdempotencyEntity,
  OutboxEntity,
  InboxOperationEntity,
  InboxDeliveryEntity,
  TestRuntimeFaultEntity,
];
