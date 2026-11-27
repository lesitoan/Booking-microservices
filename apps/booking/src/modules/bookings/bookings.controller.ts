import { Body, Controller, Get, Header, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { bookingSearch, cancellation, createBooking, requestConfirmedCancellation } from '../../contracts/booking';
import { uuid } from '../../contracts/http';
import { emptyBody } from '../../contracts/identity';
import type { Actor } from '../../platform/auth';
import { sendIdempotent, type MutationContext } from '../../platform/idempotency';
import { ContractPipe, CurrentActor, Mutation, Page, UserAccess } from '../../platform/nest-http';
import { BookingsService } from './bookings.service';
import { StayOperationsService } from './stay-operations.service';

@Controller('api/v1/bookings')
@UserAccess('CUSTOMER')
export class BookingsController {
  constructor(private readonly bookings: BookingsService, private readonly stays: StayOperationsService) {}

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

  @Post(':id/cancellations')
  async requestCancellation(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(requestConfirmedCancellation)) input: z.infer<typeof requestConfirmedCancellation>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ) {
    sendIdempotent(response, await this.stays.request(id, input, context));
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
  @Header('Cache-Control', 'no-store')
  @UserAccess()
  detail(@CurrentActor() user: Actor, @Param('id', new ContractPipe(uuid)) id: string) {
    return this.bookings.detail(id, user.role === 'ADMIN' ? undefined : user.id);
  }
}
