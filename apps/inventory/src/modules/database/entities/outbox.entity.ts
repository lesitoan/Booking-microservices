import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity('outbox')
export class OutboxEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'envelope', type: 'jsonb' })
  envelope!: unknown;
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  createdAt!: Date;
  @Column({ name: 'lease_id', type: 'uuid', nullable: true })
  leaseId!: string | null;
  @Column({ name: 'lease_until', type: 'timestamptz', nullable: true })
  leaseUntil!: Date | null;
  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt!: Date | null;
}
