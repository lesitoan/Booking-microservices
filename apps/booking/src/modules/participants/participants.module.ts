import { Module } from '@nestjs/common';
import { Participants } from './participants.service';
@Module({
  controllers: [],
  providers: [Participants],
  exports: [Participants],
})
export class ParticipantsModule {}
