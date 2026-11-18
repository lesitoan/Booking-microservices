import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';
import { startMessaging } from '../../../../packages/technical/messaging';
import { closeInstructions, preparePayment } from '../data/attempts';
import { providerSetup } from '../data/provider';
import { mountPayment } from '../entrypoints/payment';

void run('payment', async server => {
  const pool = poolFor('payment');
  const provider = providerSetup();
  const broker = startMessaging('payment', pool, (db, message) => {
    if (message.type === 'PreparePayment.v1') return preparePayment(db, message, provider);
    if (message.type === 'ClosePaymentAttempt.v1') return closeInstructions(db, message);
    throw Error('Unexpected Payment command');
  });
  mountPayment(server, pool, provider);
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && broker.ready(),
    close: async () => {
      await broker.close();
      await pool.end();
    },
  };
}, 'webhook').catch(error => startupFailure('payment', error));
