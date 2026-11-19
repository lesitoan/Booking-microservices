import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import {
  ContractPipe,
  CurrentActor,
  PlainResponse,
  UserAccess,
} from '../../../../packages/technical/nest-http';
import type { Actor } from '../../../../packages/technical/auth';
import { profile } from '../../../../packages/technical/config';
import { ApiError } from '../../../../packages/technical/http';
import {
  credentials,
  emptyBody,
  registration,
  serviceTokenRequest,
} from '../../../../packages/contracts/identity';
import { AuthService } from '../application/auth.service';
import { SameOriginGuard, ServiceCredentialsGuard } from './auth.guards';

const cookieName = 'booking_refresh';
function refreshCookie(request: Request): string | undefined {
  const pair = request
    .get('Cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + '='));
  const token = pair?.slice(cookieName.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}
function cookieOptions(request: Request) {
  return {
    path: '/api/v1/auth',
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: profile() === 'demo' || request.secure || request.get('X-Forwarded-Proto') === 'https',
  };
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body(new ContractPipe(registration)) input: z.infer<typeof registration>) {
    return this.auth.register(input);
  }
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ContractPipe(credentials)) input: z.infer<typeof credentials>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(input);
    response
      .cookie(cookieName, result.refresh, { ...cookieOptions(request), maxAge: result.maxAge })
      .set('Cache-Control', 'no-store');
    return result.data;
  }
  @Post('refresh')
  @HttpCode(200)
  @UseGuards(SameOriginGuard)
  async refresh(
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.refresh(refreshCookie(request));
    if (!result) {
      response.clearCookie(cookieName, cookieOptions(request));
      throw new ApiError(401, 'SESSION_REVOKED', 'Refresh session is no longer valid.');
    }
    response
      .cookie(cookieName, result.refresh, { ...cookieOptions(request), maxAge: result.maxAge })
      .set('Cache-Control', 'no-store');
    return result.data;
  }
  @Post('logout')
  @HttpCode(200)
  @UseGuards(SameOriginGuard)
  async logout(
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(refreshCookie(request));
    response.clearCookie(cookieName, cookieOptions(request));
    return { loggedOut: true };
  }
  @Get('me')
  @UserAccess()
  me(@CurrentActor() user: Actor) {
    return this.auth.me(user.id);
  }

  @Get('.well-known/jwks.json')
  @PlainResponse()
  jwks(@Res({ passthrough: true }) response: Response) {
    response.set('Cache-Control', 'public, max-age=60');
    return { keys: [this.auth.jwk] };
  }
}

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
