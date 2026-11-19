import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
