import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity("daily_prices")
export class DailyPriceEntity {
  @PrimaryColumn({ name: "room_id", type: "uuid" })
  roomId!: string;
  @PrimaryColumn({ name: "stay_date", type: "date" })
  stayDate!: string;
  @Column({ name: "amount", type: "bigint" })
  amount!: string;
}
