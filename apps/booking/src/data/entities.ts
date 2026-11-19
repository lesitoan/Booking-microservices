import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../../packages/contracts/booking';
import type { QuoteSnapshot, SagaState } from '../core/booking';
import type { Payload } from '../../../../packages/contracts/events/messages';

@Entity("outbox")
export class OutboxEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "envelope", type: "jsonb" })
  envelope!: unknown;
  @Column({ name: "created_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  created_at!: Date;
  @Column({ name: "lease_id", type: "uuid", nullable: true })
  lease_id!: string | null;
  @Column({ name: "lease_until", type: "timestamptz", nullable: true })
  lease_until!: Date | null;
  @Column({ name: "sent_at", type: "timestamptz", nullable: true })
  sent_at!: Date | null;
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
  processed_at!: Date;
}

@Entity("inbox_deliveries")
export class InboxDeliveryEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "operation", type: "text" })
  operation!: string;
  @Column({ name: "received_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  received_at!: Date;
}

@Entity("bookings")
export class BookingEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "owner_id", type: "uuid" })
  owner_id!: string;
  @Column({ name: "quote_id", type: "uuid" })
  quote_id!: string;
  @Column({ name: "reservation_id", type: "uuid" })
  reservation_id!: string;
  @Column({ name: "room_id", type: "uuid" })
  room_id!: string;
  @Column({ name: "attempt_id", type: "uuid" })
  attempt_id!: string;
  @Column({ name: "snapshot", type: "jsonb" })
  snapshot!: QuoteSnapshot;
  @Column({ name: "state", type: "text" })
  state!: BookingState;
  @Column({ name: "reason_code", type: "text", nullable: true })
  reason_code!: string | null;
  @Column({ name: "hold_expires_at", type: "timestamptz", nullable: true })
  hold_expires_at!: Date | null;
  @Column({ name: "reservation_version", type: "integer", nullable: true })
  reservation_version!: number | null;
  @Column({ name: "attempt_requested", type: "boolean", default: false })
  attempt_requested!: boolean;
  @Column({ name: "allocation_id", type: "uuid", nullable: true })
  allocation_id!: string | null;
  @Column({ name: "receipt_id", type: "uuid", nullable: true })
  receipt_id!: string | null;
  @Column({ name: "financial_issues", type: "jsonb" })
  financial_issues!: { reviewId: string; reason: string }[];
  @Column({ name: "reservation_proof", type: "jsonb", nullable: true })
  reservation_proof!: Payload<'RefundReceipt'>['reservationClosedProof'] | null;
  @Column({ name: "instructions_closed", type: "boolean", default: false })
  instructions_closed!: boolean;
  @Column({ name: "confirmed_at", type: "timestamptz", nullable: true })
  confirmed_at!: Date | null;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
  @Column({ name: "created_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  created_at!: Date;
  @Column({ name: "updated_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  updated_at!: Date;
}

@Entity("booking_sagas")
export class BookingSagaEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "booking_id", type: "uuid" })
  booking_id!: string;
  @Column({ name: "state", type: "text" })
  state!: SagaState;
  @Column({ name: "step_deadline", type: "timestamptz", nullable: true })
  step_deadline!: Date | null;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
  @Column({ name: "updated_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  updated_at!: Date;
}

@Entity("saga_steps")
export class SagaStepEntity {
  @PrimaryColumn({ name: "id", type: "bigint", generated: "identity" })
  id!: string;
  @Column({ name: "saga_id", type: "uuid" })
  saga_id!: string;
  @Column({ name: "kind", type: "text" })
  kind!: string;
  @Column({ name: "message_id", type: "uuid", nullable: true })
  message_id!: string | null;
  @Column({ name: "detail", type: "jsonb" })
  detail!: unknown;
  @Column({ name: "recorded_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  recorded_at!: Date;
}

@Entity("booking_recovery")
export class BookingRecoveryEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "booking_id", type: "uuid" })
  booking_id!: string;
  @Column({ name: "receipt_id", type: "uuid" })
  receipt_id!: string;
  @Column({ name: "compensation_key", type: "text" })
  compensation_key!: string;
  @Column({ name: "amount", type: "bigint" })
  amount!: string;
  @Column({ name: "state", type: "text" })
  state!: BookingState;
  @Column({ name: "reservation_proof", type: "jsonb", nullable: true })
  reservation_proof!: Payload<'RefundReceipt'>['reservationClosedProof'] | null;
  @Column({ name: "refund_id", type: "uuid", nullable: true })
  refund_id!: string | null;
  @Column({ name: "updated_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  updated_at!: Date;
}

@Entity("http_idempotency")
export class HttpIdempotencyEntity {
  @PrimaryColumn({ name: "actor_id", type: "uuid" })
  actor_id!: string;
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
  created_at!: Date;
}

@Entity("booking_audit")
export class BookingAuditEntity {
  @PrimaryColumn({ name: "id", type: "bigint", generated: "identity" })
  id!: string;
  @Column({ name: "actor_id", type: "uuid" })
  actor_id!: string;
  @Column({ name: "saga_id", type: "uuid" })
  saga_id!: string;
  @Column({ name: "operation", type: "text" })
  operation!: string;
  @Column({ name: "reason", type: "text" })
  reason!: string;
  @Column({ name: "result", type: "text" })
  result!: string;
  @Column({ name: "created_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  created_at!: Date;
}

@Entity("test_runtime_faults")
export class TestRuntimeFaultEntity {
  @PrimaryColumn({ name: "point", type: "text" })
  point!: string;
  @PrimaryColumn({ name: "message_type", type: "text" })
  message_type!: string;
  @PrimaryColumn({ name: "booking_id", type: "uuid" })
  booking_id!: string;
  @Column({ name: "fired_at", type: "timestamptz", nullable: true })
  fired_at!: Date | null;
  @Column({ name: "remaining", type: "integer", default: 1 })
  remaining!: number;
}

export const bookingEntities = [OutboxEntity, InboxOperationEntity, InboxDeliveryEntity, BookingEntity, BookingSagaEntity, SagaStepEntity, BookingRecoveryEntity, HttpIdempotencyEntity, BookingAuditEntity, TestRuntimeFaultEntity];
