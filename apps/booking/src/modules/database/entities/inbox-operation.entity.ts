import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
