import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
@Entity("inbox_deliveries")
export class InboxDeliveryEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "operation", type: "text" })
  operation!: string;
  @Column({ name: "received_at", type: "timestamptz", default: () => 'clock_timestamp()' })
  received_at!: Date;
}
