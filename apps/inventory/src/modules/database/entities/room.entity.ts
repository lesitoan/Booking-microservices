import { Entity, Column, PrimaryColumn } from 'typeorm';
@Entity('rooms')
export class RoomEntity {
  @PrimaryColumn({ name: 'id', type: 'uuid' })
  id!: string;
  @Column({ name: 'code', type: 'text' })
  code!: string;
  @Column({ name: 'description', type: 'text' })
  description!: string;
  @Column({ name: 'capacity', type: 'integer' })
  capacity!: number;
  @Column({ name: 'base_price', type: 'bigint' })
  basePrice!: string;
  @Column({ name: 'amenities', type: 'jsonb' })
  amenities!: string[];
  @Column({ name: 'image_urls', type: 'jsonb' })
  imageUrls!: string[];
  @Column({ name: 'active', type: 'boolean', default: true })
  active!: boolean;
  @Column({ name: 'version', type: 'integer', default: 1 })
  version!: number;
}
