import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity("property_profile")
export class PropertyProfileEntity {
  @PrimaryColumn({ name: "singleton", type: "boolean", default: true })
  singleton!: boolean;
  @Column({ name: "name", type: "text" })
  name!: string;
  @Column({ name: "city", type: "text" })
  city!: string;
  @Column({ name: "address", type: "text" })
  address!: string;
  @Column({ name: "description", type: "text" })
  description!: string;
  @Column({ name: "image_urls", type: "jsonb" })
  imageUrls!: string[];
  @Column({ name: "timezone", type: "text" })
  timezone!: string;
  @Column({ name: "accepting_bookings", type: "boolean", default: true })
  acceptingBookings!: boolean;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
}

@Entity("rooms")
export class RoomEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "code", type: "text" })
  code!: string;
  @Column({ name: "description", type: "text" })
  description!: string;
  @Column({ name: "capacity", type: "integer" })
  capacity!: number;
  @Column({ name: "base_price", type: "bigint" })
  basePrice!: string;
  @Column({ name: "amenities", type: "jsonb" })
  amenities!: string[];
  @Column({ name: "image_urls", type: "jsonb" })
  imageUrls!: string[];
  @Column({ name: "active", type: "boolean", default: true })
  active!: boolean;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
}

@Entity("daily_prices")
export class DailyPriceEntity {
  @PrimaryColumn({ name: "room_id", type: "uuid" })
  roomId!: string;
  @PrimaryColumn({ name: "stay_date", type: "date" })
  stayDate!: string;
  @Column({ name: "amount", type: "bigint" })
  amount!: string;
}

@Entity("quotes")
export class QuoteEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "room_id", type: "uuid" })
  roomId!: string;
  @Column({ name: "owner_id", type: "uuid" })
  ownerId!: string;
  @Column({ name: "check_in", type: "date" })
  checkIn!: string;
  @Column({ name: "check_out", type: "date" })
  checkOut!: string;
  @Column({ name: "guest_count", type: "integer" })
  guestCount!: number;
  @Column({ name: "snapshot", type: "jsonb" })
  snapshot!: unknown;
  @Column({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt!: Date;
}

@Entity("reservation_intents")
export class ReservationIntentEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "booking_id", type: "uuid" })
  bookingId!: string;
  @Column({ name: "quote_id", type: "uuid" })
  quoteId!: string;
  @Column({ name: "room_id", type: "uuid" })
  roomId!: string;
  @Column({ name: "state", type: "text" })
  state!: string;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
  @Column({ name: "updated_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  updatedAt!: Date;
  @Column({ name: "correlation_id", type: "uuid", nullable: true })
  correlationId!: string | null;
}

@Entity("reservations")
export class ReservationEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "room_id", type: "uuid" })
  roomId!: string;
  @Column({ name: "check_in", type: "date" })
  checkIn!: string;
  @Column({ name: "check_out", type: "date" })
  checkOut!: string;
  @Column({ name: "stay", type: "daterange", nullable: true, insert: false, update: false })
  stay!: string | null;
  @Column({ name: "state", type: "text" })
  state!: string;
  @Column({ name: "held_at", type: "timestamptz" })
  heldAt!: Date;
  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt!: Date;
  @Column({ name: "confirmed_at", type: "timestamptz", nullable: true })
  confirmedAt!: Date | null;
  @Column({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}

@Entity("http_idempotency")
export class HttpIdempotencyEntity {
  @PrimaryColumn({ name: "actor_id", type: "uuid" })
  actorId!: string;
  @PrimaryColumn({ name: "operation", type: "text" })
  operation!: string;
  @PrimaryColumn({ name: "resource", type: "text" })
  resource!: string;
  @PrimaryColumn({ name: "key", type: "uuid" })
  key!: string;
  @Column({ name: "fingerprint", type: "text" })
  fingerprint!: string;
  @Column({ name: "status", type: "integer" })
  status!: number;
  @Column({ name: "body", type: "jsonb" })
  body!: unknown;
  @Column({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

@Entity("outbox")
export class OutboxEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "envelope", type: "jsonb" })
  envelope!: unknown;
  @Column({ name: "created_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  createdAt!: Date;
  @Column({ name: "lease_id", type: "uuid", nullable: true })
  leaseId!: string | null;
  @Column({ name: "lease_until", type: "timestamptz", nullable: true })
  leaseUntil!: Date | null;
  @Column({ name: "sent_at", type: "timestamptz", nullable: true })
  sentAt!: Date | null;
}

@Entity("inbox_operations")
export class InboxOperationEntity {
  @PrimaryColumn({ name: "operation", type: "text" })
  operation!: string;
  @Column({ name: "fingerprint", type: "text" })
  fingerprint!: string;
  @Column({ name: "results", type: "uuid", array: true })
  results!: string[];
  @Column({ name: "processed_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  processedAt!: Date;
}

@Entity("inbox_deliveries")
export class InboxDeliveryEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "operation", type: "text" })
  operation!: string;
  @Column({ name: "received_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  receivedAt!: Date;
}

@Entity("test_runtime_faults")
export class TestRuntimeFaultEntity {
  @PrimaryColumn({ name: "point", type: "text" })
  point!: string;
  @PrimaryColumn({ name: "message_type", type: "text" })
  messageType!: string;
  @PrimaryColumn({ name: "booking_id", type: "uuid" })
  bookingId!: string;
  @Column({ name: "fired_at", type: "timestamptz", nullable: true })
  firedAt!: Date | null;
  @Column({ name: "remaining", type: "integer", default: 1 })
  remaining!: number;
}

export const inventoryEntities = [PropertyProfileEntity, RoomEntity, DailyPriceEntity, QuoteEntity, ReservationIntentEntity, ReservationEntity, HttpIdempotencyEntity, OutboxEntity, InboxOperationEntity, InboxDeliveryEntity, TestRuntimeFaultEntity];
