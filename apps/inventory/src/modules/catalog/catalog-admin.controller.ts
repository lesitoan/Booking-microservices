import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { ifMatch, sendIdempotent, type MutationContext } from '../../platform/idempotency';
import { ContractPipe, Mutation, Page, UserAccess } from '../../platform/nest-http';
import { uuid } from '../../contracts/http';
import { emptyBody } from '../../contracts/identity';
import {
  adminRoomSearch,
  createRoom,
  dateRange,
  updatePrices,
  updateProperty,
  updateRoom,
} from '../../contracts/inventory';
import { CatalogService } from './catalog.service';
function etag(response: Response, data: { version: number }): void {
  response.set('ETag', '"' + data.version + '"');
}

@Controller('api/v1/admin')
@UserAccess('ADMIN')
export class CatalogAdminController {
  constructor(private readonly catalog: CatalogService) {}
  @Get('property')
  async property(@Res({ passthrough: true }) response: Response) {
    const data = await this.catalog.property();
    etag(response, data);
    return data;
  }
  @Patch('property')
  async editProperty(
    @Body(new ContractPipe(updateProperty)) input: z.infer<typeof updateProperty>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.editProperty(input, ifMatch(request));
    etag(response, data);
    return data;
  }
  @Get('rooms')
  async rooms(@Query(new ContractPipe(adminRoomSearch)) query: z.infer<typeof adminRoomSearch>) {
    const { items, total, page, pageSize } = await this.catalog.rooms(query);
    return new Page(items, { total, page, pageSize });
  }
  @Get('rooms/:id')
  async room(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.room(id, true);
    etag(response, data);
    return data;
  }
  @Post('rooms')
  async create(
    @Body(new ContractPipe(createRoom)) input: z.infer<typeof createRoom>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.catalog.create(input, context));
  }
  @Patch('rooms/:id')
  async edit(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(updateRoom)) input: z.infer<typeof updateRoom>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.editRoom(id, input, ifMatch(request));
    etag(response, data);
    return data;
  }
  @Post('rooms/:id/archive')
  async archive(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Req() request: Request,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.catalog.setRoomActive(id, ifMatch(request), false, context));
  }
  @Post('rooms/:id/restore')
  async restore(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Req() request: Request,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.catalog.setRoomActive(id, ifMatch(request), true, context));
  }
  @Get('rooms/:id/prices')
  async prices(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Query(new ContractPipe(dateRange)) range: z.infer<typeof dateRange>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.prices(id, range);
    etag(response, data);
    return data;
  }
  @Put('rooms/:id/prices')
  async changePrices(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(updatePrices)) input: z.infer<typeof updatePrices>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.changePrices(id, input, ifMatch(request));
    etag(response, data);
    return data;
  }
  @Delete('rooms/:id/prices')
  async clearPrices(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Query(new ContractPipe(dateRange)) range: z.infer<typeof dateRange>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.catalog.clearPrices(id, range, ifMatch(request));
    etag(response, data);
    return data;
  }
  @Get('rooms/:id/calendar')
  calendar(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Query(new ContractPipe(dateRange)) range: z.infer<typeof dateRange>,
  ) {
    return this.catalog.calendar(id, range);
  }
}
