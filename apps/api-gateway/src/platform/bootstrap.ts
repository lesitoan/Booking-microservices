import { hostname } from 'node:os';
import 'reflect-metadata';
import { Logger, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import express from 'express';
import { type AppName, port, profile } from './config';
import { correlation } from './http';

export async function run(
  name: AppName,
  rootModule: Type<unknown>,
  bodyMode: 'json' | 'raw' | 'webhook' = 'json',
): Promise<void> {
  profile();
  const app = await NestFactory.create(rootModule, {
    bodyParser: false,
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  const server = app.getHttpAdapter().getInstance();
  server.disable('x-powered-by');
  if (name === 'api-gateway') {
    const proxies = process.env.GATEWAY_TRUSTED_PROXIES?.split(',').map(value => value.trim()).filter(Boolean);
    server.set('trust proxy', proxies?.length ? proxies : false);
  }
  app.use(correlation);
  app.use((_request: express.Request, response: express.Response, next: express.NextFunction) => {
    response.set('X-Service-Instance', hostname());
    next();
  });
  app.use((request: express.Request, response: express.Response, next: express.NextFunction) => {
    const started = performance.now();
    response.once('finish', () => {
      if (request.path.startsWith('/health/')) return;
      process.stdout.write(
        JSON.stringify({
          service: name,
          event: 'HTTP',
          method: request.method,
          correlationId: response.get('X-Correlation-Id'),
          outcome: response.statusCode,
          clientIp: response.locals.clientIp,
          rateLimitGroup: response.locals.rateLimitGroup,
          durationMs: Number((performance.now() - started).toFixed(2)),
        }) + '\n',
      );
    });
    next();
  });
  const raw = express.raw({ type: () => true, limit: '64kb', inflate: false });
  const json = express.json({ limit: '64kb', strict: true });
  app.use((request: express.Request, response: express.Response, next: express.NextFunction) => {
    const parser =
      bodyMode === 'raw' || (bodyMode === 'webhook' && request.path === '/webhooks/sepay')
        ? raw
        : json;
    parser(request, response, next);
  });
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  await app.listen(port(name), process.env.HTTP_BIND_HOST ?? '0.0.0.0');
  Logger.log(name + ' listening on port ' + port(name), 'Bootstrap');
}

export function startupFailure(name: AppName, error: unknown): void {
  const message =
    error instanceof Error &&
    /^(Missing|Invalid) configuration [A-Z_][A-Z0-9_]*$/.test(error.message)
      ? error.message
      : 'Invalid configuration or startup dependency';
  process.stderr.write(JSON.stringify({ level: 'error', service: name, message }) + '\n');
  process.exit(1);
}
