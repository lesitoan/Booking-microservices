import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('inbox_operations')
export class InboxOperationEntity {
  @PrimaryColumn({ name: 'operation', type: 'text' })
  operation!: string;
  @Column({ name: 'fingerprint', type: 'text' })
  fingerprint!: string;
  @Column({ name: 'results', type: 'uuid', array: true })
  results!: string[];
  @Column({ name: 'processed_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  processed_at!: Date;
}
