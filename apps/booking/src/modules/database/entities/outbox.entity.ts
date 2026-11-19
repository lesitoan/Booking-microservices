import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
