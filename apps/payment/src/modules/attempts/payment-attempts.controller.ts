import { Body, Controller, Get, Headers, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { uuid } from '../../contracts/http';
import type { Actor } from '../../platform/auth';
import {
  BookingScope,
  ContractPipe,
  CurrentActor,
  PlainResponse,
  UserAccess,
} from '../../platform/nest-http';
import { Inject } from '@nestjs/common';
import { PaymentReader } from './payment-reader.service';
import { PAYMENT_PROVIDER } from '../providers/provider.tokens';
import type { ProviderSetup } from '../providers/sepay-provider';

@Controller()
export class PaymentController {
  constructor(private readonly reader: PaymentReader, @Inject(PAYMENT_PROVIDER) private readonly provider: ProviderSetup) {}
  @Get('api/v1/payments/:id')
  @UserAccess()
  attempt(@CurrentActor() user: Actor, @Param('id', new ContractPipe(uuid)) id: string) {
    return this.reader.attempt(id, this.provider, user.role === 'CUSTOMER' ? user.id : undefined);
  }
  @Get('internal/v1/payment/attempts/:id')
  @BookingScope('payment', 'payment:read')
  internalAttempt(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.reader.attempt(id, this.provider, undefined, true);
  }
}
