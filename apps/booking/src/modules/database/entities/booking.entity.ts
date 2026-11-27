import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
@Entity('bookings')
export class BookingEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'owner_id', type: 'uuid' })
  owner_id!: string;
  @Column({ name: 'quote_id', type: 'uuid' })
  quote_id!: string;
  @Column({ name: 'reservation_id', type: 'uuid' })
  reservation_id!: string;
  @Column({ name: 'room_id', type: 'uuid' })
  room_id!: string;
  @Column({ name: 'attempt_id', type: 'uuid' })
  attempt_id!: string;
  @Column({ name: 'snapshot', type: 'jsonb' })
  snapshot!: QuoteSnapshot;
  @Column({ name: 'state', type: 'text' })
  state!: BookingState;
  @Column({ name: 'reason_code', type: 'text', nullable: true })
  reason_code!: string | null;
  @Column({ name: 'hold_expires_at', type: 'timestamptz', nullable: true })
  hold_expires_at!: Date | null;
  @Column({ name: 'reservation_version', type: 'integer', nullable: true })
  reservation_version!: number | null;
  @Column({ name: 'attempt_requested', type: 'boolean', default: false })
  attempt_requested!: boolean;
  @Column({ name: 'allocation_id', type: 'uuid', nullable: true })
  allocation_id!: string | null;
  @Column({ name: 'receipt_id', type: 'uuid', nullable: true })
  receipt_id!: string | null;
  @Column({ name: 'financial_issues', type: 'jsonb' })
  financial_issues!: { reviewId: string; reason: string }[];
  @Column({ name: 'reservation_proof', type: 'jsonb', nullable: true })
  reservation_proof!: Payload<'RefundReceipt'>['reservationClosedProof'] | null;
  @Column({ name: 'instructions_closed', type: 'boolean', default: false })
  instructions_closed!: boolean;
  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmed_at!: Date | null;
  @Column({ name: 'scheduled_check_in_at', type: 'timestamptz' })
  scheduled_check_in_at!: Date;
  @Column({ name: 'scheduled_check_out_at', type: 'timestamptz' })
  scheduled_check_out_at!: Date;
  @Column({ name: 'checked_in_at', type: 'timestamptz', nullable: true })
  checked_in_at!: Date | null;
  @Column({ name: 'checked_out_at', type: 'timestamptz', nullable: true })
  checked_out_at!: Date | null;
  @Column({ name: 'check_in_code', type: 'text', nullable: true })
  check_in_code!: string | null;
  @Column({ name: 'version', type: 'integer', default: 1 })
  version!: number;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  created_at!: Date;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  updated_at!: Date;
}
