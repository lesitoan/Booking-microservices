import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
