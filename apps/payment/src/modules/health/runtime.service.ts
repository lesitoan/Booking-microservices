import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import type { Database } from '../../platform/database';
import { DATABASE } from '../../platform/database';
import { startMessaging } from '../../platform/messaging';
import { startMetrics } from '../../platform/metrics';
import { preparePayment, closeInstructions } from '../attempts/attempts.repository';
import type { ProviderSetup } from '../providers/sepay-provider';
import { Reconciler } from '../reconciliation/reconciliation.worker';
import { Refunds, cancelledBookingRefund, compensationRefund } from '../refunds/refunds.worker';
import { PAYMENT_PROVIDER } from '../providers/provider.tokens';

@Injectable()
export class PaymentRuntime implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private broker?: ReturnType<typeof startMessaging>;
  private stopMetrics?: () => Promise<void>;
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    @Inject(PAYMENT_PROVIDER) private readonly provider: ProviderSetup,
    @Inject(Reconciler) private readonly reconcile: Reconciler | null,
    @Inject(Refunds) private readonly refunds: Refunds | null,
  ) {}
  onApplicationBootstrap(): void {
    this.broker = startMessaging('payment', this.pool, (db, message) => {
      switch (message.type) {
        case 'PreparePayment.v1':
          return preparePayment(db, message, this.provider);
        case 'ClosePaymentAttempt.v1':
          return closeInstructions(db, message);
        case 'RefundReceipt.v1':
          return compensationRefund(db, message);
        case 'RefundCancelledBooking.v1':
          return cancelledBookingRefund(db, message);
        default:
          throw Error('Unexpected Payment command');
      }
    });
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
