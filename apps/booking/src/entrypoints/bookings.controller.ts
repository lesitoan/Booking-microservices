import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { bookingSearch, cancellation, createBooking } from '../../../../packages/contracts/booking';
import { uuid } from '../../../../packages/contracts/http';
import { emptyBody } from '../../../../packages/contracts/identity';
import type { Actor } from '../../../../packages/technical/auth';
import { sendIdempotent, type MutationContext } from '../../../../packages/technical/idempotency';
import {
  ContractPipe,
  CurrentActor,
  Mutation,
  Page,
  UserAccess,
} from '../../../../packages/technical/nest-http';
import { BookingsService } from '../application/bookings.service';

@Controller('api/v1/bookings')
@UserAccess('CUSTOMER')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  async create(
    @Body(new ContractPipe(createBooking)) input: z.infer<typeof createBooking>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.bookings.create(input, context));
  }

  @Post(':id/pay')
  async pay(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(emptyBody)) input: z.infer<typeof emptyBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.bookings.pay(id, input, context));
  }

  @Post(':id/cancel')
  async cancel(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(cancellation)) input: z.infer<typeof cancellation>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.bookings.cancel(id, input, context));
  }

  @Get()
  async list(
    @CurrentActor() user: Actor,
    @Query(new ContractPipe(bookingSearch)) query: z.infer<typeof bookingSearch>,
  ) {
    const { items, ...meta } = await this.bookings.list(user.id, query);
    return new Page(items, meta);
  }

  @Get(':id')
  @UserAccess()
  detail(@CurrentActor() user: Actor, @Param('id', new ContractPipe(uuid)) id: string) {
    return this.bookings.detail(id, user.role === 'ADMIN' ? undefined : user.id);
  }
}
