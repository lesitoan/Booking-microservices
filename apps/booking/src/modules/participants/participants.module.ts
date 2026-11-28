import { Module } from '@nestjs/common';
import { InventoryHttpAdapter } from '../../adapters/outbound/http/inventory-http.adapter';
import { INVENTORY_PORT } from '../../application/ports/inventory.port';
import { Participants } from './participants.service';

@Module({
  controllers: [],
  providers: [
    Participants,
    InventoryHttpAdapter,
    { provide: INVENTORY_PORT, useExisting: InventoryHttpAdapter },
  ],
  exports: [Participants, INVENTORY_PORT],
})
export class ParticipantsModule {}
