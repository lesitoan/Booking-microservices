import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';
import { transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { attemptView } from '../data/attempts';
import { decodeWebhook, type ProviderSetup } from '../data/provider';
import { receive } from '../data/receipts';
import { PAYMENT_PROVIDER } from '../payment.tokens';

@Injectable()
export class PaymentService {
  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool,
    @Inject(PAYMENT_PROVIDER) private readonly provider: ProviderSetup,
  ) {}
  attempt(id: string, owner?: string, internal = false) {
    return attemptView(this.pool, id, this.provider, owner, internal);
  }
  async webhook(body: unknown, authorization: string | undefined, correlationId: string) {
    if (!this.provider.authenticates(authorization)) return { status: 401, success: false };
    let transfer;
    try {
      transfer = decodeWebhook(body);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return { status: error.status, success: false };
    }
    try {
      const success = await transaction(this.pool, (db) =>
        receive(db, transfer, this.provider, correlationId),
      );
      return { status: 201, success };
    } catch {
      process.stderr.write(
        JSON.stringify({
          level: 'warn',
          service: 'payment',
          code: 'WEBHOOK_RETRY',
          correlationId,
        }) + '\n',
      );
      return { status: 503, success: false };
    }
  }
}
