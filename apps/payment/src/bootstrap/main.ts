import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';
import { startMessaging } from '../../../../packages/technical/messaging';
import { closeInstructions } from '../data/attempts';

void run('payment', async () => {
  const pool = poolFor('payment');
  const broker = startMessaging('payment', pool, (db, message) => {
    if (message.type !== 'ClosePaymentAttempt.v1') throw Error('Unexpected Payment command');
    return closeInstructions(db, message);
  });
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && broker.ready(),
    close: async () => {
      await broker.close();
      await pool.end();
    },
  };
}).catch(error => startupFailure('payment', error));
