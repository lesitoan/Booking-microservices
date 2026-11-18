import type { Express } from 'express';
import type { Pool } from 'pg';
import { uuid } from '../../../../packages/contracts/http';
import { actor, requireBooking } from '../../../../packages/technical/auth';
import { transaction } from '../../../../packages/technical/db';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { attemptView } from '../data/attempts';
import { decodeWebhook, type ProviderSetup } from '../data/provider';
import { receive } from '../data/receipts';

export function mountPayment(server: Express, pool: Pool, provider: ProviderSetup) {
  server.get('/api/v1/payments/:id', async (request, response) => {
    const user = await actor(request);
    const id = parse(uuid, request.params.id);
    reply(response, 200, await attemptView(pool, id, provider, user.role === 'CUSTOMER' ? user.id : undefined));
  });
  server.get('/internal/v1/payment/attempts/:id', async (request, response) => {
    await requireBooking(request, 'payment', 'payment:read');
    reply(response, 200, await attemptView(pool, parse(uuid, request.params.id), provider, undefined, true));
  });
  server.post('/webhooks/sepay', async (request, response) => {
    if (!provider.authenticates(request.get('Authorization'))) {
      response.status(401).json({ success: false });
      return;
    }
    let transfer;
    try {
      transfer = decodeWebhook(request.body);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      response.status(error.status).json({ success: false });
      return;
    }
    try {
      const verdict = await transaction(pool, db => receive(db, transfer, provider, response.locals.correlationId));
      response.status(201).json({ success: verdict });
    } catch {
      process.stderr.write(JSON.stringify({ level: 'warn', service: 'payment', code: 'WEBHOOK_RETRY', correlationId: response.locals.correlationId }) + '\n');
      response.status(503).json({ success: false });
    }
  });
}
