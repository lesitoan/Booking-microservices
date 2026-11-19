import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity('test_runtime_faults')
export class TestRuntimeFaultEntity {
  @PrimaryColumn({ name: 'point', type: 'text' })
  point!: string;
  @PrimaryColumn({ name: 'message_type', type: 'text' })
  messageType!: string;
  @PrimaryColumn({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;
  @Column({ name: 'fired_at', type: 'timestamptz', nullable: true })
  firedAt!: Date | null;
  @Column({ name: 'remaining', type: 'integer', default: 1 })
  remaining!: number;
}
