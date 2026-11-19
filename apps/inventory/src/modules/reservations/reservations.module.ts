import { Module } from '@nestjs/common';
import { ReservationsService } from './reservations.service';
@Module({
  controllers: [],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
