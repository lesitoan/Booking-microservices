import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import type { Actor } from '../../../../packages/technical/auth';
import {
  ContractPipe,
  CurrentActor,
  Page,
  UserAccess,
} from '../../../../packages/technical/nest-http';
import { uuid } from '../../../../packages/contracts/http';
import { roomQuote, roomSearch } from '../../../../packages/contracts/inventory';
import { CatalogService } from '../application/catalog.service';

@Controller('api/v1')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}
  @Get('property')
  async property() {
    const { version: _version, ...data } = await this.catalog.property();
    return data;
  }
  @Get('rooms')
  async rooms(@Query(new ContractPipe(roomSearch)) query: z.infer<typeof roomSearch>) {
    const { items, total, page, pageSize, availabilityCheckedAt } = await this.catalog.rooms(query);
    const rooms = items.map(({ version: _version, active: _active, ...entry }) => entry);
    return new Page(
      { rooms, ...(availabilityCheckedAt ? { availabilityCheckedAt } : {}) },
      { total, page, pageSize },
    );
  }
  @Get('rooms/:id')
  async room(@Param('id', new ContractPipe(uuid)) id: string) {
    const { version: _version, active: _active, ...data } = await this.catalog.room(id);
    return data;
  }
  @Post('quotes')
  @UserAccess('CUSTOMER')
  quote(
    @CurrentActor() user: Actor,
    @Body(new ContractPipe(roomQuote)) input: z.infer<typeof roomQuote>,
  ) {
    return this.catalog.quote(user.id, input);
  }
}
