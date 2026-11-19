import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity('reservation_intents')
export class ReservationIntentEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;
  @Column({ name: 'quote_id', type: 'uuid' })
  quoteId!: string;
  @Column({ name: 'room_id', type: 'uuid' })
  roomId!: string;
  @Column({ name: 'state', type: 'text' })
  state!: string;
  @Column({ name: 'version', type: 'integer', default: 1 })
  version!: number;
  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  updatedAt!: Date;
  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlationId!: string | null;
}
