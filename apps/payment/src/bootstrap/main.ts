import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';
import { startMessaging } from '../../../../packages/technical/messaging';
import { startMetrics } from '../../../../packages/technical/metrics';
import { closeInstructions, preparePayment } from '../data/attempts';
import { providerSetup } from '../data/provider';
import { Reconciler } from '../data/reconcile';
import { compensationRefund, Refunds } from '../data/refunds';
import { SePayApi } from '../data/sepay-api';
import { mountTestProvider, TestProvider } from '../data/test-provider';
import { mountPayment } from '../entrypoints/payment';
import { mountPaymentOperations } from '../entrypoints/admin';

void run('payment', async server => {
  const pool = poolFor('payment');
  const provider = providerSetup();
  const providerApi = provider.mode === 'sandbox' ? new SePayApi(provider) :
    provider.mode === 'test' ? new TestProvider(pool) : undefined;
  const broker = startMessaging('payment', pool, (db, message) => {
    switch (message.type) {
      case 'PreparePayment.v1': return preparePayment(db, message, provider);
      case 'ClosePaymentAttempt.v1': return closeInstructions(db, message);
      case 'RefundReceipt.v1': return compensationRefund(db, message);
      default: throw Error('Unexpected Payment command');
    }
  });
  const reconcile = providerApi && new Reconciler(pool, provider, providerApi);
  const refunds = providerApi && new Refunds(pool, providerApi);
  reconcile?.start();
  refunds?.start();
  mountPayment(server, pool, provider);
  mountPaymentOperations(server, pool, !!providerApi);
  mountTestProvider(server, pool, provider);
  const stopMetrics = startMetrics('payment', pool);
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && broker.ready(),
    close: async () => {
      await stopMetrics();
      await Promise.all([broker.close(), reconcile?.close(), refunds?.close()]);
      await pool.end();
    },
  };
}, 'webhook').catch(error => startupFailure('payment', error));
