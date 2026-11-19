import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity('quotes')
export class QuoteEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'room_id', type: 'uuid' })
  roomId!: string;
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;
  @Column({ name: 'check_in', type: 'date' })
  checkIn!: string;
  @Column({ name: 'check_out', type: 'date' })
  checkOut!: string;
  @Column({ name: 'guest_count', type: 'integer' })
  guestCount!: number;
  @Column({ name: 'snapshot', type: 'jsonb' })
  snapshot!: unknown;
  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
