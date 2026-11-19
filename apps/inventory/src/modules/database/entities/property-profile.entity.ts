import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity("property_profile")
export class PropertyProfileEntity {
  @PrimaryColumn({ name: "singleton", type: "boolean", default: true })
  singleton!: boolean;
  @Column({ name: "name", type: "text" })
  name!: string;
  @Column({ name: "city", type: "text" })
  city!: string;
  @Column({ name: "address", type: "text" })
  address!: string;
  @Column({ name: "description", type: "text" })
  description!: string;
  @Column({ name: "image_urls", type: "jsonb" })
  imageUrls!: string[];
  @Column({ name: "timezone", type: "text" })
  timezone!: string;
  @Column({ name: "accepting_bookings", type: "boolean", default: true })
  acceptingBookings!: boolean;
  @Column({ name: "version", type: "integer", default: 1 })
  version!: number;
}
