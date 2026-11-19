import 'reflect-metadata';
import { Module, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { type Express } from 'express';
import { type AppName, port, profile } from './config';
import { ApiError, correlation, errorResponse } from './http';

@Module({})
class BootstrapModule {}

export type AppRuntime = {
  ready: () => Promise<boolean>;
  close?: () => Promise<void>;
};

export async function run(
  name: AppName,
  setup: (server: Express) => Promise<AppRuntime>,
  bodyMode: 'json' | 'raw' | 'webhook' = 'json',
): Promise<void> {
  profile();
  const server = express();
  server.disable('x-powered-by');
  server.use(correlation);
  server.use((request, response, next) => {
    const started = performance.now();
    response.once('finish', () => {
      if (request.path.startsWith('/health/')) return;
      process.stdout.write(JSON.stringify({
        service: name, event: 'HTTP', method: request.method,
        correlationId: response.get('X-Correlation-Id'), outcome: response.statusCode,
        durationMs: Number((performance.now() - started).toFixed(2)),
      }) + '\n');
    });
    next();
  });
  const raw = express.raw({ type: () => true, limit: '64kb', inflate: false });
  const json = express.json({ limit: '64kb', strict: true });
  server.use((request, response, next) => {
    const parser = bodyMode === 'raw' || (bodyMode === 'webhook' && request.path === '/webhooks/sepay') ? raw : json;
    parser(request, response, next);
  });
  const runtime = await setup(server);
  server.get('/health/live', (_request, response) => response.json({ status: 'UP' }));
  server.get('/health/ready', async (_request, response) => {
    const ready = await runtime.ready().catch(() => false);
    response.status(ready ? 200 : 503).json({ status: ready ? 'UP' : 'DOWN' });
  });
  server.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'Route not found.')));
  server.use(errorResponse);
  const app = await NestFactory.create(BootstrapModule, new ExpressAdapter(server), {
    bodyParser: false, logger: ['error', 'warn'], abortOnError: false,
  });
  await app.listen(port(name), process.env.HTTP_BIND_HOST ?? '0.0.0.0');
  Logger.log(name + ' listening on port ' + port(name), 'Bootstrap');
  const stop = async () => {
    try {
      await app.close();
      await runtime.close?.();
    } finally {
      process.exit();
    }
  };
  process.once('SIGTERM', () => void stop());
  process.once('SIGINT', () => void stop());
}

export function startupFailure(name: AppName, error: unknown): void {
  const message = error instanceof Error && /^(Missing|Invalid) configuration [A-Z_][A-Z0-9_]*$/.test(error.message)
    ? error.message : 'Invalid configuration or startup dependency';
  process.stderr.write(JSON.stringify({ level: 'error', service: name, message }) + '\n');
  process.exit(1);
}
