import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
