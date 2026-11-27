import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { instant, stayDate, uuid } from '../../contracts/http';
import { env, serviceUrl } from '../../platform/config';
import { ApiError } from '../../platform/http';
import type { QuoteSnapshot } from '../../domain/booking';

const tokenReply = z.object({ data: z.object({ accessToken: z.string().min(1) }) });
const amount = z.string().regex(/^[1-9][0-9]{0,13}$/);
const quoteReply = z.object({
  data: z.object({
    quoteId: uuid,
    roomId: uuid,
    roomCode: z.string().min(1).optional(),
    ownerId: uuid,
    checkIn: stayDate,
    checkOut: stayDate,
    guestCount: z.number().int().min(1).max(10),
    nights: z.number().int().min(1).max(30),
    nightlyPrices: z
      .array(z.object({ date: stayDate, amount }))
      .min(1)
      .max(30),
    totalAmount: amount,
    currency: z.literal('VND'),
    expiresAt: instant,
    availabilityGuaranteed: z.literal(false),
  }),
});

const reservationReply = z.object({
  data: z.object({
    reservationId: uuid,
    bookingId: uuid,
    roomId: uuid,
    intentStatus: z.string(),
    version: z.number().int().positive(),
    observedAt: instant,
    reservation: z.object({ state: z.string(), confirmedAt: instant.nullable() }).nullable(),
  }),
});

const dependencyDown = () =>
  new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'A required service could not complete the read.');

@Injectable()
export class Participants {
  private readonly authentication =
    'Basic ' + Buffer.from('booking:' + env('BOOKING_SERVICE_SECRET')).toString('base64');
  private readonly tokens = new Map<string, { value: string; expires: number }>();

  private async call(
    path: string,
    service: 'identity' | 'inventory' | 'payment',
    options: RequestInit,
  ): Promise<Response> {
    try {
      return await fetch(new URL(path, serviceUrl(service)), {
        ...options,
        signal: AbortSignal.timeout(2200),
        redirect: 'manual',
      });
    } catch {
      throw dependencyDown();
    }
  }

  private async serviceToken(audience: 'inventory' | 'payment', scope: string): Promise<string> {
    const key = audience + ':' + scope;
    const cached = this.tokens.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const response = await this.call('/internal/v1/identity/service-tokens', 'identity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: this.authentication },
      body: JSON.stringify({ audience, scopes: [scope] }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw dependencyDown();
    }
    const token = tokenReply.safeParse(await response.json().catch(() => null));
    if (!token.success) throw dependencyDown();
    const value = token.data.data.accessToken;
    this.tokens.set(key, { value, expires: Date.now() + 90000 });
    return value;
  }

  async read<T>(
    service: 'inventory' | 'payment',
    scope: string,
    path: string,
    schema: z.ZodType<T>,
    correlationId: string,
    custom: Record<string, string> = {},
  ): Promise<T> {
    const token = await this.serviceToken(service, scope);
    const options = {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + token, 'X-Correlation-Id': correlationId, ...custom },
    };
    let response = await this.call(path, service, options).catch(() => undefined);
    if (
      !response ||
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504
    ) {
      await response?.body?.cancel();
      response = await this.call(path, service, options);
    }
    if (response.status === 404) {
      await response.body?.cancel();
      throw new ApiError(404, 'NOT_FOUND', 'Resource not found.');
    }
    if (response.status === 409 && scope === 'quote:read') {
      await response.body?.cancel();
      throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw dependencyDown();
    }
    const data = schema.safeParse(await response.json().catch(() => null));
    if (!data.success) throw dependencyDown();
    return data.data;
  }

  async reservation(id: string, correlationId: string) {
    return (
      await this.read(
        'inventory',
        'reservation:read',
        '/internal/v1/inventory/reservations/' + id,
        reservationReply,
        correlationId,
      )
    ).data;
  }

  async quote(id: string, ownerId: string, correlationId: string): Promise<QuoteSnapshot> {
    const { data } = await this.read(
      'inventory',
      'quote:read',
      '/internal/v1/inventory/quotes/' + id,
      quoteReply,
      correlationId,
      { 'X-Booking-Actor': ownerId },
    );
    if (data.quoteId !== id || data.ownerId !== ownerId) throw dependencyDown();
    return data;
  }
}
