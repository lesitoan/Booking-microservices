import 'reflect-metadata';
import {
  applyDecorators,
  Catch,
  Controller,
  createParamDecorator,
  Get,
  Global,
  HttpException,
  Inject,
  Injectable,
  Module,
  Res,
  SetMetadata,
  UseGuards,
  type ArgumentsHost,
  type CallHandler,
  type CanActivate,
  type ExecutionContext,
  type ExceptionFilter,
  type NestInterceptor,
  type PipeTransform,
} from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map } from 'rxjs';
import { idempotencyKey, type MutationContext } from './idempotency';
import type { z } from 'zod';
import { actor, requireBooking, type Actor, type Role } from './auth';
import { ApiError, errorResponse, parse } from './http';
import type { ListMeta } from '../contracts/http';
import { IdentityDatabase } from '../modules/database/identity-database';

const userRole = Symbol('userRole');
const serviceScope = Symbol('serviceScope');
const plainResponse = Symbol('plainResponse');
export const SERVICE_RUNTIME = Symbol('SERVICE_RUNTIME');
export interface ServiceRuntime {
  ready(): Promise<boolean>;
}

export class ContractPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}
  transform(value: unknown): T {
    return parse(this.schema, value);
  }
}

export class Page<T> {
  constructor(
    readonly data: T,
    readonly meta: ListMeta,
  ) {}
}

export const PlainResponse = () => SetMetadata(plainResponse, true);
export const CurrentActor = createParamDecorator(
  (_data, context: ExecutionContext): Actor =>
    context.switchToHttp().getResponse<Response>().locals.actor,
);

@Injectable()
export class UserGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly database: IdentityDatabase) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const role = this.reflector.getAllAndOverride<Role | null>(userRole, [
      context.getHandler(),
      context.getClass(),
    ]);
    const http = context.switchToHttp();
    const principal = await actor(http.getRequest(), role ?? undefined);
    const user = await this.database.client.user.findUnique({
      where: { id: principal.id },
      select: { role: true, accountState: true, sessionVersion: true },
    });
    if (!user || user.role !== principal.role || user.sessionVersion !== principal.sessionVersion ||
        !['ACTIVE', 'LOCKING'].includes(user.accountState))
      throw new ApiError(401, 'SESSION_REVOKED', 'The session is no longer valid.');
    http.getResponse<Response>().locals.actor = principal;
    return true;
  }
}

export const UserAccess = (role?: Role) =>
  applyDecorators(SetMetadata(userRole, role ?? null), UseGuards(UserGuard));

@Injectable()
export class BookingGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<{ audience: 'inventory' | 'payment'; scope: string }>(
      serviceScope,
      context.getHandler(),
    );
    await requireBooking(context.switchToHttp().getRequest(), rule.audience, rule.scope);
    return true;
  }
}

export const BookingScope = (audience: 'inventory' | 'payment', scope: string) =>
  applyDecorators(SetMetadata(serviceScope, { audience, scope }), UseGuards(BookingGuard));

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    if (response.headersSent) return;
    let error = exception;
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      error =
        status === 404
          ? new ApiError(404, 'NOT_FOUND', 'Route not found.')
          : new ApiError(
              status,
              status < 500 ? 'INVALID_REQUEST' : 'INTERNAL_ERROR',
              status < 500 ? exception.message : 'The request could not be completed.',
            );
    }
    errorResponse(error, http.getRequest(), response, () => undefined);
  }
}

@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    if (this.reflector.getAllAndOverride(plainResponse, [context.getHandler(), context.getClass()]))
      return next.handle();
    const response = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((value) => ({
        data: value instanceof Page ? value.data : value,
        meta: {
          correlationId: response.locals.correlationId,
          ...(value instanceof Page ? value.meta : {}),
        },
      })),
    );
  }
}

@Controller('health')
@PlainResponse()
export class HealthController {
  constructor(@Inject(SERVICE_RUNTIME) private readonly runtime: ServiceRuntime) {}
  @Get('live')
  live() {
    return { status: 'UP' };
  }
  @Get('ready')
  async ready(@Res() response: Response): Promise<void> {
    const ready = await this.runtime.ready().catch(() => false);
    response.status(ready ? 200 : 503).json({ status: ready ? 'UP' : 'DOWN' });
  }
}

@Global()
@Module({
  providers: [
    UserGuard,
    BookingGuard,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ApiResponseInterceptor },
  ],
  exports: [UserGuard, BookingGuard],
})
export class HttpModule {}

export const Mutation = createParamDecorator(
  (_data, context: ExecutionContext): MutationContext => {
    const http = context.switchToHttp();
    const response = http.getResponse<Response>();
    return {
      actorId: response.locals.actor.id,
      key: idempotencyKey(http.getRequest()),
      correlationId: response.locals.correlationId,
    };
  },
);
