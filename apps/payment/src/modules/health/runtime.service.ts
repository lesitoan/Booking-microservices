import {
  Inject,
  Injectable,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { wrapSqlSession } from '../../adapters/outbound/persistence/session-context';
import { HandlePaymentCommandUseCase } from '../../application/use-cases/handle-payment-command.use-case';
import { DATABASE, type Database } from '../../platform/database';
import { startMessaging } from '../../platform/messaging';
import { startMetrics } from '../../platform/metrics';
import { Reconciler } from '../reconciliation/reconciliation.worker';
import { Refunds } from '../refunds/refunds.worker';

@Injectable()
export class PaymentRuntime implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private broker?: ReturnType<typeof startMessaging>;
  private stopMetrics?: () => Promise<void>;

  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    private readonly commands: HandlePaymentCommandUseCase,
    @Inject(Reconciler) private readonly reconcile: Reconciler | null,
    @Inject(Refunds) private readonly refunds: Refunds | null,
  ) {}

  onApplicationBootstrap(): void {
    this.broker = startMessaging('payment', this.pool, (db, message) =>
      this.commands.handle(wrapSqlSession(db), message),
    );
    this.reconcile?.start();
    this.refunds?.start();
    this.stopMetrics = startMetrics('payment', this.pool);
  }

  async ready(): Promise<boolean> {
    return (await this.pool.query('SELECT 1')).rowCount === 1 && !!this.broker?.ready();
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.stopMetrics?.();
    await Promise.all([this.broker?.close(), this.reconcile?.close(), this.refunds?.close()]);
  }
}
