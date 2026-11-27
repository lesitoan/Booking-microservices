import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import {
  adminCalendarStatusSearch,
  adminCancelConfirmed,
  adminCheckIn,
  adminDecideCancellation,
  stayAdminSearch,
} from '../../contracts/booking';
import { uuid } from '../../contracts/http';
import { emptyBody } from '../../contracts/identity';
import { sendIdempotent, type MutationContext } from '../../platform/idempotency';
import { ContractPipe, Mutation, Page, UserAccess } from '../../platform/nest-http';
import { StayOperationsService } from './stay-operations.service';

@Controller('api/v1/admin/bookings')
@UserAccess('ADMIN')
export class AdminStayController {
  constructor(private readonly stays: StayOperationsService) {}

  @Get()
  async list(@Query(new ContractPipe(stayAdminSearch)) query: z.infer<typeof stayAdminSearch>) {
    const { items, ...meta } = await this.stays.list(query);
    return new Page(items, meta);
  }

  @Get('calendar-status')
  calendarStatus(@Query(new ContractPipe(adminCalendarStatusSearch)) query: z.infer<typeof adminCalendarStatusSearch>) {
    return this.stays.calendarStatus(query.bookingIds.split(','));
  }

  @Post(':id/check-in')
  async checkIn(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminCheckIn)) input: z.infer<typeof adminCheckIn>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ) {
    sendIdempotent(response, await this.stays.record(id, 'CHECK_IN', context, input));
  }

  @Post(':id/check-out')
  async checkOut(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ) {
    sendIdempotent(response, await this.stays.record(id, 'CHECK_OUT', context));
  }

  @Post(':id/cancel')
  async cancel(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminCancelConfirmed)) input: z.infer<typeof adminCancelConfirmed>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ) {
    sendIdempotent(response, await this.stays.cancel(id, input, context));
  }

  @Post(':id/cancellations/:cancellationId/decision')
  async decide(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Param('cancellationId', new ContractPipe(uuid)) cancellationId: string,
    @Body(new ContractPipe(adminDecideCancellation)) input: z.infer<typeof adminDecideCancellation>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ) {
    sendIdempotent(response, await this.stays.decide(id, cancellationId, input, context));
  }
}
