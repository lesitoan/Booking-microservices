import { Entity, Column, PrimaryColumn } from 'typeorm';
import type { BookingState } from '../../../contracts/booking';
import type { QuoteSnapshot, SagaState } from '../../../domain/booking';
import type { Payload } from '../../../contracts/events/messages';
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
