import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('inbox_deliveries')
export class InboxDeliveryEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'operation', type: 'text' })
  operation!: string;
  @Column({ name: 'received_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  received_at!: Date;
}
