import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity("reservations")
export class ReservationEntity {
  @PrimaryColumn({ name: "id", type: "uuid" })
  id!: string;
  @Column({ name: "room_id", type: "uuid" })
  roomId!: string;
  @Column({ name: "check_in", type: "date" })
  checkIn!: string;
  @Column({ name: "check_out", type: "date" })
  checkOut!: string;
  @Column({ name: "stay", type: "daterange", nullable: true, insert: false, update: false })
  stay!: string | null;
  @Column({ name: "state", type: "text" })
  state!: string;
  @Column({ name: "held_at", type: "timestamptz" })
  heldAt!: Date;
  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt!: Date;
  @Column({ name: "confirmed_at", type: "timestamptz", nullable: true })
  confirmedAt!: Date | null;
  @Column({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
