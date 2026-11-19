import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('booking_audit')
export class BookingAuditEntity {
  @PrimaryColumn({ name: 'id', type: 'bigint', generated: 'identity' })
  id!: string;
  @Column({ name: 'actor_id', type: 'uuid' })
  actor_id!: string;
  @Column({ name: 'saga_id', type: 'uuid' })
  saga_id!: string;
  @Column({ name: 'operation', type: 'text' })
  operation!: string;
  @Column({ name: 'reason', type: 'text' })
  reason!: string;
  @Column({ name: 'result', type: 'text' })
  result!: string;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  created_at!: Date;
}
