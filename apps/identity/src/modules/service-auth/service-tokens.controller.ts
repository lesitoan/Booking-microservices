import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import {
  ContractPipe,
  CurrentActor,
  PlainResponse,
  UserAccess,
} from '../../platform/nest-http';
import type { Actor } from '../../platform/auth';
import { profile } from '../../platform/config';
import { ApiError } from '../../platform/http';
import {
  credentials,
  emptyBody,
  registration,
  serviceTokenRequest,
} from '../../contracts/identity';
import { AuthService } from '../auth/auth.service';
import { ServiceCredentialsGuard } from './service-credentials.guard';

@Controller('internal/v1/identity')
export class ServiceTokensController {
  constructor(private readonly auth: AuthService) {}
  @Post('service-tokens')
  @HttpCode(200)
  @UseGuards(ServiceCredentialsGuard)
  token(
    @Body(new ContractPipe(serviceTokenRequest)) input: z.infer<typeof serviceTokenRequest>,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.set('Cache-Control', 'no-store');
    return this.auth.serviceToken(input);
  }
}
