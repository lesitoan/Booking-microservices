import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../platform/database';
import { DATABASE } from '../../platform/database';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { decodeWebhook, type ProviderSetup } from '../providers/sepay-provider';
import { receive } from '../receipts/receipts.repository';
import { PAYMENT_PROVIDER } from '../providers/provider.tokens';

@Injectable()
export class WebhookService {
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    @Inject(PAYMENT_PROVIDER) private readonly provider: ProviderSetup,
  ) {}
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
