import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
