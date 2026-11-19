import { Body, Controller, HttpCode, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { ContractPipe } from '../../platform/nest-http';

import { serviceTokenRequest } from '../../contracts/identity';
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
