import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { Request, Response } from 'express';
import { configuredGatewayOriginList, profile, services, serviceUrl } from '../../platform/config';
import { ApiError } from '../../platform/http';
import { clientAddress, forwardingSecret } from '../../platform/client-address';
import { actor } from '../../platform/auth';
import { upstreamFor } from './routes';

const forwardHeaders = [
  'content-type',
  'idempotency-key',
  'if-match',
  'traceparent',
  'authorization',
];
const returnHeaders = [
  'content-type',
  'cache-control',
  'retry-after',
  'etag',
  'location',
  'x-correlation-id',
];
const originMethods = 'GET, POST, PATCH, PUT, DELETE, OPTIONS';
const originHeaders =
  'Authorization, Content-Type, Idempotency-Key, If-Match, X-Correlation-Id, traceparent';

@Injectable()
export class GatewayService implements OnModuleDestroy {
  private readonly urls = new Map(services.map((service) => [service, serviceUrl(service)]));
  private readonly origins = configuredGatewayOriginList();
  private readonly ipSecret = forwardingSecret();
  private readonly budget =
    profile() === 'test' && process.env.GATEWAY_STANDARD_RATE !== 'true'
      ? { auth: 500, session: 200, booking: 200, write: 6000, read: 30000, webhook: 600 }
      : { auth: 10, session: 120, booking: 30, write: 500, read: 1800, webhook: 600 };
  private readonly limits = new Map<string, { until: number; count: number }>();
  private readonly sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of this.limits) if (bucket.until <= now) this.limits.delete(key);
  }, 60000).unref();

  onModuleDestroy(): void {
    clearInterval(this.sweep);
  }
  async ready(): Promise<boolean> {
    const checks = await Promise.allSettled(
      [...this.urls.values()].map(async (url) => {
        const response = await fetch(new URL('/health/ready', url), {
          signal: AbortSignal.timeout(1600),
        });
        await response.body?.cancel();
        return response.ok;
      }),
    );
    return checks.every((check) => check.status === 'fulfilled' && check.value);
  }
  async forward(request: Request, response: Response): Promise<void> {
    const path = request.path;
    const webhook = path === '/webhooks/sepay';
    if (!webhook && !path.startsWith('/api/v1/'))
      throw new ApiError(404, 'NOT_FOUND', 'Route not found.');
    if (!webhook) {
      const origin = request.get('Origin');
      response.vary('Origin');
      if (origin && this.origins.includes(origin)) {
        response
          .set('Access-Control-Allow-Origin', origin)
          .set('Access-Control-Allow-Credentials', 'true');
        response.set(
          'Access-Control-Expose-Headers',
          'X-Correlation-Id, ETag, Retry-After, Location',
        );
      }
      if (request.method === 'OPTIONS') {
        const expected = request.get('Access-Control-Request-Method') ?? '';
        if (!origin || !this.origins.includes(origin) || !upstreamFor(expected, path)) {
          throw new ApiError(403, 'FORBIDDEN', 'CORS preflight is not allowed.');
        }
        response
          .set('Access-Control-Allow-Methods', originMethods)
          .set('Access-Control-Allow-Headers', originHeaders);
        response.status(204).end();
        return;
      }
    }

    const service = upstreamFor(request.method, path);
    if (!service) throw new ApiError(404, 'NOT_FOUND', 'Route not found.');
    const sessionAuth =
      service === 'identity' && /^\/api\/v1\/auth\/(login|refresh|logout|register|password)$/.test(path);
    const entryAuth = sessionAuth && /\/(login|register|password)$/.test(path);
    const bookingMutation =
      service === 'booking' && request.method === 'POST' && path.startsWith('/api/v1/bookings');
    const group = webhook
      ? 'webhook'
      : entryAuth
        ? 'auth'
        : sessionAuth
          ? 'session'
          : bookingMutation
            ? 'booking'
            : request.method === 'GET'
              ? 'read'
              : 'write';
    const address = clientAddress(request, this.ipSecret);
    const publicRoute = (sessionAuth && path !== '/api/v1/auth/password') || webhook ||
      (request.method === 'GET' && service === 'inventory' && !path.startsWith('/api/v1/admin/')) ||
      path === '/api/v1/auth/.well-known/jwks.json';
    const principal = publicRoute ? undefined : await actor(request);
    const key = (principal ? 'user:' + principal.id : 'ip:' + address.ip) + ':' + group;
    response.locals.clientIp = address.ip;
    response.locals.rateLimitGroup = group;
    const now = Date.now();
    let bucket = this.limits.get(key);
    if (!bucket || bucket.until <= now) {
      if (this.limits.size >= 20000)
        throw new ApiError(429, 'RATE_LIMITED', 'Request limit exceeded.');
      bucket = { count: 0, until: now + 60000 };
      this.limits.set(key, bucket);
    }
    if (++bucket.count > this.budget[group]) {
      response.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000)));
      throw new ApiError(429, 'RATE_LIMITED', 'Request limit exceeded.');
    }

    const headers = new Headers();
    headers.set('X-Correlation-Id', response.locals.correlationId);
    headers.set('X-Forwarded-For', address.ip);
    headers.set('X-Forwarded-Proto', address.protocol);
    for (const name of forwardHeaders) {
      if (webhook && !['content-type', 'authorization'].includes(name)) continue;
      const value = request.get(name);
      if (name === 'authorization' && !webhook && !value?.startsWith('Bearer ')) continue;
      if (
        value &&
        (name !== 'traceparent' || /^00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}$/.test(value))
      )
        headers.set(name, value);
    }
    if (sessionAuth) {
      for (const name of ['cookie', 'origin']) {
        const entry = request.get(name);
        if (entry) headers.set(name, entry);
      }
    }

    const body: Buffer | undefined = Buffer.isBuffer(request.body) ? request.body : undefined;
    const target = new URL(this.urls.get(service)!);
    target.pathname = path;
    const queryIndex = request.originalUrl.indexOf('?');
    if (queryIndex !== -1) target.search = request.originalUrl.slice(queryIndex);
    const signal = AbortSignal.timeout(5000);
    try {
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        signal,
        redirect: 'manual',
        ...(body?.length ? { body: new Uint8Array(body) } : {}),
      });
      const result = Buffer.from(await upstream.arrayBuffer());
      for (const name of returnHeaders) {
        const value = upstream.headers.get(name);
        if (value) response.set(name, value);
      }
      if (sessionAuth) {
        const cookies = upstream.headers.getSetCookie();
        if (cookies.length) response.set('Set-Cookie', cookies);
      }
      response.status(upstream.status).send(result);
    } catch {
      throw signal.aborted
        ? new ApiError(504, 'DEPENDENCY_TIMEOUT', 'The upstream did not respond in time.')
        : new ApiError(502, 'DEPENDENCY_UNAVAILABLE', 'The upstream could not be reached.');
    }
  }
}
